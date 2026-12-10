import { hash as argonHash } from '@node-rs/argon2';
import { and, eq, sql } from 'drizzle-orm';
import { AKTUALNA_VERZIJA_UVJETA, ZADANI_AVATAR_CONFIG } from 'zajednicko';
import { baza } from '../baza/klijent.js';
import { igraci } from '../baza/shema.js';
import { preuzmiGostovskeRangDoprinose } from '../igra/univerzalni-rang.js';
import { ocistiMemorijuLjestvica } from '../ljestvice/servis.js';
import { stvoriDobrodoslicu, stvoriPorukuPotvrdeEmaila } from '../sanducic/okidaci.js';
import { zakljucajAuthEmail } from './auth-email-lock.js';
import { zakljucajAuthPreglednik } from './auth-tok-preglednika.js';
import { pronadiIgracaPoAuthEmailu } from './auth-email-provjera.js';
import { zakljucajInicijalnuSesiju } from './inicijalna-sesija.js';
import {
  jeUniqueViolacijaNadimka,
  zatraziLjudskiNadimak,
} from './nadimak-servis.js';
import {
  dohvatiAktivnuRegistracijuPoTokenu,
  potrosiZakljucanuRegistracijuNaCekanju,
  zakljucajAktivnuRegistracijuPoTokenu,
} from './registracije-na-cekanju.js';
import {
  jeUniqueViolacijaProviderIdentiteta,
  poveziProviderIdentitet,
  pronadiPoIgracuIProvideru,
  pronadiPoProviderSubject,
  zakljucajProviderSubject,
} from './provider-identiteti.js';
import {
  izdajSesiju,
  jeGostSesijskiToken,
  jeSesijskiToken,
  podudaraSeHashSesijskogTokena,
  type IzdanaSesija,
} from './sesije.js';

export type KodGreskeDovrsavanja =
  | 'PENDING_NEVALJAN'
  | 'PENDING_NIJE_POTVRDJEN'
  | 'SESIJA_NEVALJANA'
  | 'IDENTITET_NEODGOVARA'
  | 'EMAIL_ZAUZET'
  | 'NEVALJAN_NADIMAK'
  | 'NADIMAK_ZAUZET'
  | 'UVJETI'
  | 'PROVIDER_ZAUZET'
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
  /** Trenutačni Bearer / kaladont_sesija — mora odgovarati inicijalnom bindingu. */
  trenutniSesijskiToken: string | null;
  /** Svi prisutni kandidati; kad je zadano, Bearer ne smije sakriti drugi cookie token. */
  trenutniSesijskiTokeni?: readonly string[];
  nadimak: string;
  lozinka?: string;
  potvrdaDob16?: boolean;
  prihvacamUvjete?: boolean;
}

export interface RezultatDovrsavanjaRegistracije {
  igracId: string;
  sesija: IzdanaSesija;
  email: string;
  opozvanaSesijaId: string;
}

export interface KontrolneTockeDovrsavanjaRegistracije {
  prijeZakljucavanjaSesije?: () => void | Promise<void>;
  prijeCommit?: () => void | Promise<void>;
}

/**
 * Atomski finish: čita tajne pendinga prije scrub-a, upgrade gosta + RS-20 + sesija u istoj TX.
 * Lock: email → provider subject → nick → browser → igrač → sesija → pending.
 */
export async function dovrsiRegistracijuNaCekanju(
  ulaz: UlazDovrsavanjaRegistracije,
  kontrolneTocke: KontrolneTockeDovrsavanjaRegistracije = {},
): Promise<RezultatDovrsavanjaRegistracije> {
  let rezultat: RezultatDovrsavanjaRegistracije | undefined;
  // Argon je spor. Hash ide prije auth lokota da finish ne drži email, preglednik i igrača.
  const pripremljeniHash = ulaz.lozinka && ulaz.lozinka.length >= 8
    ? await argonHash(ulaz.lozinka)
    : null;

  try {
    await baza.transaction(async (tx) => {
      const pregled = await dohvatiAktivnuRegistracijuPoTokenu(
        ulaz.pendingToken,
        ulaz.preglednikToken,
        tx,
      );
      if (
        !pregled
        || !pregled.email
        || (pregled.metoda !== 'email' && pregled.metoda !== 'google')
      ) {
        throw new GreskaDovrsavanjaRegistracije('PENDING_NEVALJAN', 'Registracija na čekanju nije valjana.', 400);
      }
      await zakljucajAuthEmail(pregled.email, tx);
      if (pregled.metoda === 'google') {
        if (!pregled.providerSubject) {
          throw new GreskaDovrsavanjaRegistracije('PENDING_NEVALJAN', 'Registracija na čekanju nije valjana.', 400);
        }
        await zakljucajProviderSubject('google', pregled.providerSubject, tx);
      }

      const pregledNakonLocka = await dohvatiAktivnuRegistracijuPoTokenu(
        ulaz.pendingToken,
        ulaz.preglednikToken,
        tx,
      );
      if (
        !pregledNakonLocka
        || pregledNakonLocka.metoda !== pregled.metoda
        || pregledNakonLocka.email !== pregled.email
        || pregledNakonLocka.providerSubject !== pregled.providerSubject
      ) {
        throw new GreskaDovrsavanjaRegistracije('PENDING_NEVALJAN', 'Registracija na čekanju nije valjana.', 400);
      }
      const zauzet = await pronadiIgracaPoAuthEmailu(pregled.email, tx);
      if (zauzet) {
        throw new GreskaDovrsavanjaRegistracije('EMAIL_ZAUZET', 'Ta email adresa je već registrirana.', 409);
      }

      await zatraziNadimak(ulaz.nadimak, tx);
      await zakljucajAuthPreglednik(ulaz.preglednikToken, tx);

      const binding = await zakljucajInicijalnuSesiju(pregledNakonLocka, tx, {
        prijeZakljucavanjaSesije: kontrolneTocke.prijeZakljucavanjaSesije,
      });
      if (!binding || binding.vrsta !== 'gost') {
        throw new GreskaDovrsavanjaRegistracije(
          'SESIJA_NEVALJANA',
          'Inicijalna gostujuća sesija više nije valjana. Pokreni registraciju ponovno.',
          409,
        );
      }

      osmijeriTrenutniIdentitet(
        ulaz.trenutniSesijskiTokeni
          ?? (ulaz.trenutniSesijskiToken ? [ulaz.trenutniSesijskiToken] : []),
        binding,
      );

      const pending = await zakljucajAktivnuRegistracijuPoTokenu(
        ulaz.pendingToken,
        ulaz.preglednikToken,
        tx,
      );
      if (
        !pending
        || pending.metoda !== pregled.metoda
        || pending.id !== pregledNakonLocka.id
        || pending.email !== pregled.email
        || pending.providerSubject !== pregled.providerSubject
        || pending.inicijalnaSesijaId !== binding.sesijaId
        || pending.inicijalniIgracId !== binding.igracId
      ) {
        throw new GreskaDovrsavanjaRegistracije('PENDING_NEVALJAN', 'Registracija na čekanju nije valjana.', 400);
      }
      if (!pending.emailPotvrdjen) {
        throw new GreskaDovrsavanjaRegistracije('PENDING_NIJE_POTVRDJEN', 'Prvo potvrdi email adresu.', 400);
      }
      if (!pending.email) {
        throw new GreskaDovrsavanjaRegistracije('PENDING_NEVALJAN', 'Registracija na čekanju nije valjana.', 400);
      }

      const prihvatSpremljen = Boolean(
        pending.potvrdaDob16
        && pending.uvjetiVerzija
        && pending.uvjetiPrihvaceniAt,
      );
      let lozinkaHash = pending.lozinkaHash;
      if (pending.metoda === 'email') {
        if (pending.providerSubject) {
          throw new GreskaDovrsavanjaRegistracije('PENDING_NEVALJAN', 'Registracija na čekanju nije valjana.', 400);
        }
        if (lozinkaHash) {
          if (!prihvatSpremljen && (!ulaz.potvrdaDob16 || !ulaz.prihvacamUvjete)) {
            throw new GreskaDovrsavanjaRegistracije('UVJETI', 'Prihvati uvjete korištenja.', 400);
          }
        } else if (!prihvatSpremljen) {
          throw new GreskaDovrsavanjaRegistracije('PENDING_NEVALJAN', 'Registracija na čekanju nije valjana.', 400);
        } else if (!pripremljeniHash) {
          throw new GreskaDovrsavanjaRegistracije(
            'PENDING_NEVALJAN',
            'Lozinka mora imati najmanje 8 znakova.',
            400,
          );
        } else {
          lozinkaHash = pripremljeniHash;
        }
      } else if (
        pending.metoda !== 'google'
        || !pending.providerSubject
        || pending.lozinkaHash
      ) {
        throw new GreskaDovrsavanjaRegistracije('PENDING_NEVALJAN', 'Registracija na čekanju nije valjana.', 400);
      } else if (!prihvatSpremljen && (!ulaz.potvrdaDob16 || !ulaz.prihvacamUvjete)) {
        throw new GreskaDovrsavanjaRegistracije('UVJETI', 'Prihvati uvjete korištenja.', 400);
      }

      const email = pending.email;
      const providerSubject = pending.providerSubject;
      if (pending.metoda === 'google' && providerSubject) {
        const providerPostoji =
          await pronadiPoProviderSubject('google', providerSubject, tx);
        const igracVecPovezan =
          await pronadiPoIgracuIProvideru(binding.igracId, 'google', tx);
        if (providerPostoji || igracVecPovezan) {
          throw new GreskaDovrsavanjaRegistracije(
            'PROVIDER_ZAUZET',
            'Google račun nije moguće povezati s ovom registracijom.',
            409,
          );
        }
      }
      const prihvatUvjeta = prihvatSpremljen
        ? {
            potvrdaDob16: true as const,
            uvjetiVerzija: pending.uvjetiVerzija!,
            uvjetiPrihvaceniAt: pending.uvjetiPrihvaceniAt!,
          }
        : {
            potvrdaDob16: true as const,
            uvjetiVerzija: AKTUALNA_VERZIJA_UVJETA,
            uvjetiPrihvaceniAt: new Date(),
          };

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
        .where(and(eq(igraci.id, binding.igracId), eq(igraci.vrsta, 'gost')))
        .returning({ id: igraci.id });
      if (!azurirani) {
        throw new GreskaDovrsavanjaRegistracije(
          'KONFLIKT',
          'Registracija nije uspjela jer se stanje računa promijenilo.',
          409,
        );
      }

      await preuzmiGostovskeRangDoprinose(tx, binding.igracId);
      if (pending.metoda === 'google') {
        if (!providerSubject) {
          throw new GreskaDovrsavanjaRegistracije('PENDING_NEVALJAN', 'Registracija na čekanju nije valjana.', 400);
        }
        await poveziProviderIdentitet(
          binding.igracId,
          'google',
          providerSubject,
          tx,
        );
      }

      const potroseno = await potrosiZakljucanuRegistracijuNaCekanju(pending.id, tx);
      if (!potroseno) {
        throw new GreskaDovrsavanjaRegistracije('PENDING_NEVALJAN', 'Registracija na čekanju nije valjana.', 400);
      }

      const sesija = await izdajSesiju(azurirani.id, {
        tx,
        opozoviSesijuId: binding.sesijaId,
      });
      rezultat = {
        igracId: azurirani.id,
        sesija,
        email,
        opozvanaSesijaId: binding.sesijaId,
      };
      await kontrolneTocke.prijeCommit?.();
    });
  } catch (greska) {
    if (greska instanceof GreskaDovrsavanjaRegistracije) throw greska;
    if (jeUniqueViolacijaNadimka(greska)) {
      throw new GreskaDovrsavanjaRegistracije('NADIMAK_ZAUZET', 'Ovaj nadimak je već zauzet.', 409);
    }
    if (jeUniqueViolacijaProviderIdentiteta(greska)) {
      throw new GreskaDovrsavanjaRegistracije(
        'PROVIDER_ZAUZET',
        'Google račun nije moguće povezati s ovom registracijom.',
        409,
      );
    }
    throw greska;
  }

  if (!rezultat) {
    throw new GreskaDovrsavanjaRegistracije('KONFLIKT', 'Dovršavanje registracije nije uspjelo.', 500);
  }

  ocistiMemorijuLjestvica();
  // Račun je već commit-an — side-effect ne smije pretvoriti uspjeh u grešku odgovora.
  try {
    await stvoriDobrodoslicu(rezultat.igracId, rezultat.email);
    await stvoriPorukuPotvrdeEmaila(rezultat.igracId);
  } catch (greska) {
    console.error('Onboarding welcome/sandučić nije uspio nakon uspješnog finisha', {
      igracId: rezultat.igracId,
      greska,
    });
  }

  return rezultat;
}

export async function dovrsiEmailRegistraciju(
  ulaz: UlazDovrsavanjaRegistracije,
  kontrolneTocke: KontrolneTockeDovrsavanjaRegistracije = {},
): Promise<RezultatDovrsavanjaRegistracije> {
  return dovrsiRegistracijuNaCekanju(ulaz, kontrolneTocke);
}

function osmijeriTrenutniIdentitet(
  trenutniSesijskiTokeni: readonly string[],
  binding: { sesijaId: string; igracId: string; tokenHash: string },
): void {
  if (trenutniSesijskiTokeni.length === 0) {
    throw new GreskaDovrsavanjaRegistracije(
      'IDENTITET_NEODGOVARA',
      'Dovršavanje zahtijeva istu gostujuću sesiju kojom je registracija započeta.',
      409,
    );
  }
  for (const token of trenutniSesijskiTokeni) {
    if (!jeSesijskiToken(token)) {
      throw new GreskaDovrsavanjaRegistracije(
        'IDENTITET_NEODGOVARA',
        'Dovršavanje zahtijeva istu gostujuću sesiju kojom je registracija započeta.',
        409,
      );
    }
    if (!jeGostSesijskiToken(token)) {
      throw new GreskaDovrsavanjaRegistracije(
        'IDENTITET_NEODGOVARA',
        'Odjavi se s drugog računa prije dovršetka registracije.',
        409,
      );
    }
    if (!podudaraSeHashSesijskogTokena(token, binding.tokenHash)) {
      throw new GreskaDovrsavanjaRegistracije(
        'IDENTITET_NEODGOVARA',
        'Trenutačna sesija ne odgovara registraciji na čekanju.',
        409,
      );
    }
  }
}

async function zatraziNadimak(
  nadimak: string,
  tx: Parameters<Parameters<typeof baza.transaction>[0]>[0],
): Promise<void> {
  const claim = await zatraziLjudskiNadimak(tx, nadimak);
  if (claim.ok) return;
  throw new GreskaDovrsavanjaRegistracije(
    claim.status === 'NADIMAK_ZAUZET' ? 'NADIMAK_ZAUZET' : 'NEVALJAN_NADIMAK',
    claim.greska,
    claim.status === 'NADIMAK_ZAUZET' ? 409 : 400,
  );
}
