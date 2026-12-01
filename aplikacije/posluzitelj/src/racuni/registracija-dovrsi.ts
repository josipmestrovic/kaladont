import { and, eq, sql } from 'drizzle-orm';
import { AKTUALNA_VERZIJA_UVJETA, ZADANI_AVATAR_CONFIG } from 'zajednicko';
import { baza } from '../baza/klijent.js';
import { igraci } from '../baza/shema.js';
import { preuzmiGostovskeRangDoprinose } from '../igra/univerzalni-rang.js';
import { ocistiMemorijuLjestvica } from '../ljestvice/servis.js';
import { stvoriDobrodoslicu, stvoriPorukuPotvrdeEmaila } from '../sanducic/okidaci.js';
import { zakljucajAuthEmail } from './auth-email-lock.js';
import { revalidirajInicijalnuSesiju } from './inicijalna-sesija.js';
import {
  jeUniqueViolacijaNadimka,
  zatraziLjudskiNadimak,
} from './nadimak-servis.js';
import {
  dohvatiAktivnuRegistracijuPoTokenu,
  potrosiZakljucanuRegistracijuNaCekanju,
  zakljucajAktivnuRegistracijuPoTokenu,
} from './registracije-na-cekanju.js';
import { izdajSesiju, type IzdanaSesija } from './sesije.js';

export type KodGreskeDovrsavanja =
  | 'PENDING_NEVALJAN'
  | 'PENDING_NIJE_POTVRDJEN'
  | 'SESIJA_NEVALJANA'
  | 'EMAIL_ZAUZET'
  | 'NEVALJAN_NADIMAK'
  | 'NADIMAK_ZAUZET'
  | 'UVJETI'
  | 'KONFLIKT';

export class GreskaDovrsavanjaRegistracije extends Error {
  constructor(
    readonly kod: KodGreskeDovrsavanja,
    poruka: string,
    readonly httpStatus: number = 400,
  ) {
    super(poruka);
    this.name = 'GreskaDovrsavanjaRegistracije';
  }
}

export interface UlazDovrsavanjaRegistracije {
  pendingToken: string;
  preglednikToken: string;
  nadimak: string;
  potvrdaDob16: true;
  prihvacamUvjete: true;
}

export interface RezultatDovrsavanjaRegistracije {
  igracId: string;
  sesija: IzdanaSesija;
  email: string;
}

/**
 * Atomski finish: čita tajne pendinga prije scrub-a, upgrade gosta + RS-20 + sesija u istoj TX.
 */
export async function dovrsiEmailRegistraciju(
  ulaz: UlazDovrsavanjaRegistracije,
): Promise<RezultatDovrsavanjaRegistracije> {
  const prihvatUvjeta = {
    potvrdaDob16: true as const,
    uvjetiVerzija: AKTUALNA_VERZIJA_UVJETA,
    uvjetiPrihvaceniAt: new Date(),
  };

  let rezultat: RezultatDovrsavanjaRegistracije | undefined;

  try {
    await baza.transaction(async (tx) => {
      // Email iz DB reda (ne bodyja) → advisory lock → tek onda pending FOR UPDATE.
      const pregled = await dohvatiAktivnuRegistracijuPoTokenu(
        ulaz.pendingToken,
        ulaz.preglednikToken,
        tx,
      );
      if (!pregled || pregled.metoda !== 'email' || !pregled.email) {
        throw new GreskaDovrsavanjaRegistracije('PENDING_NEVALJAN', 'Registracija na čekanju nije valjana.', 400);
      }
      await zakljucajAuthEmail(pregled.email, tx);

      const pending = await zakljucajAktivnuRegistracijuPoTokenu(
        ulaz.pendingToken,
        ulaz.preglednikToken,
        tx,
      );
      if (!pending || pending.metoda !== 'email') {
        throw new GreskaDovrsavanjaRegistracije('PENDING_NEVALJAN', 'Registracija na čekanju nije valjana.', 400);
      }
      if (!pending.emailPotvrdjen) {
        throw new GreskaDovrsavanjaRegistracije('PENDING_NIJE_POTVRDJEN', 'Prvo potvrdi email adresu.', 400);
      }
      if (!pending.email || !pending.lozinkaHash || pending.email !== pregled.email) {
        throw new GreskaDovrsavanjaRegistracije('PENDING_NEVALJAN', 'Registracija na čekanju nije valjana.', 400);
      }

      // Tajne u memoriji TX-a prije scrub-a.
      const email = pending.email;
      const lozinkaHash = pending.lozinkaHash;

      const [postojeciEmail] = await tx
        .select({ id: igraci.id })
        .from(igraci)
        .where(sql`lower(${igraci.email}) = ${email}`)
        .limit(1);
      if (postojeciEmail) {
        throw new GreskaDovrsavanjaRegistracije('EMAIL_ZAUZET', 'Ta email adresa je već registrirana.', 409);
      }

      const binding = await revalidirajInicijalnuSesiju(pending, tx);
      if (!binding || binding.vrsta !== 'gost') {
        throw new GreskaDovrsavanjaRegistracije(
          'SESIJA_NEVALJANA',
          'Inicijalna gostujuća sesija više nije valjana. Pokreni registraciju ponovno.',
          409,
        );
      }

      const [gost] = await tx
        .select()
        .from(igraci)
        .where(and(eq(igraci.id, binding.igracId), eq(igraci.vrsta, 'gost')))
        .for('update')
        .limit(1);
      if (!gost || gost.obrisanAt || gost.upravljac !== 'covjek') {
        throw new GreskaDovrsavanjaRegistracije(
          'SESIJA_NEVALJANA',
          'Inicijalna gostujuća sesija više nije valjana. Pokreni registraciju ponovno.',
          409,
        );
      }

      const claim = await zatraziLjudskiNadimak(tx, ulaz.nadimak);
      if (!claim.ok) {
        throw new GreskaDovrsavanjaRegistracije(
          claim.status === 'NADIMAK_ZAUZET' ? 'NADIMAK_ZAUZET' : 'NEVALJAN_NADIMAK',
          claim.greska,
          claim.status === 'NADIMAK_ZAUZET' ? 409 : 400,
        );
      }

      const [azurirani] = await tx
        .update(igraci)
        .set({
          vrsta: 'registriran',
          registriranAt: sql`now()`,
          email,
          lozinkaHash,
          emailPotvrdjen: true,
          emailPotvrdaZatrazenAt: null,
          emailPotvrdaPoslanaAt: null,
          emailNaCekanju: null,
          ...prihvatUvjeta,
          nadimak: ulaz.nadimak,
          avatarConfig: ZADANI_AVATAR_CONFIG,
          avatarRevision: sql`${igraci.avatarRevision} + 1`,
        })
        .where(and(eq(igraci.id, gost.id), eq(igraci.vrsta, 'gost')))
        .returning({ id: igraci.id });
      if (!azurirani) {
        throw new GreskaDovrsavanjaRegistracije(
          'KONFLIKT',
          'Registracija nije uspjela jer se stanje računa promijenilo.',
          409,
        );
      }

      await preuzmiGostovskeRangDoprinose(tx, gost.id);

      const potroseno = await potrosiZakljucanuRegistracijuNaCekanju(pending.id, tx);
      if (!potroseno) {
        throw new GreskaDovrsavanjaRegistracije('PENDING_NEVALJAN', 'Registracija na čekanju nije valjana.', 400);
      }

      const sesija = await izdajSesiju(azurirani.id, { tx });
      rezultat = { igracId: azurirani.id, sesija, email };
    });
  } catch (greska) {
    if (greska instanceof GreskaDovrsavanjaRegistracije) throw greska;
    if (jeUniqueViolacijaNadimka(greska)) {
      throw new GreskaDovrsavanjaRegistracije('NADIMAK_ZAUZET', 'Ovaj nadimak je već zauzet.', 409);
    }
    throw greska;
  }

  if (!rezultat) {
    throw new GreskaDovrsavanjaRegistracije('KONFLIKT', 'Dovršavanje registracije nije uspjelo.', 500);
  }

  ocistiMemorijuLjestvica();
  await stvoriDobrodoslicu(rezultat.igracId, rezultat.email);
  // Email je već potvrđen u pending toku — uskladi sandučić bez drugog confirmation maila.
  await stvoriPorukuPotvrdeEmaila(rezultat.igracId);

  return rezultat;
}
