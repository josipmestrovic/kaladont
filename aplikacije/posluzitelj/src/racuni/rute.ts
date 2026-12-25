/**
 * Fastify rute za račune (registracija, prijava, odjava, potvrda emaila, reset lozinke).
 * Sve poruke o postojanju računa su namjerno generičke (sigurnost-i-privatnost.md).
 */
import type { FastifyInstance } from 'fastify';
import { hash as argonHash, verify as argonVerify } from '@node-rs/argon2';
import { and, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { baza } from '../baza/klijent.js';
import { igraci, sesije } from '../baza/shema.js';
import {
  porukaPotvrdeEmaila,
  porukaResetaLozinke,
  pokusajPoslatiEmail,
  pokusajPoslatiEmailDetaljno,
  type IshodSlanjaEmaila,
} from '../email.js';
import { konfiguracija } from '../konfiguracija.js';
import { BROJ_AVATARA } from '../identitet/identitet.js';
import {
  dohvatiBearerSesijskiToken,
  dohvatiSesijuZahtjeva,
  dohvatiSiroviSesijskiToken,
  zahtijevajPrijavu,
  type ZahtjevSIgracem,
} from './autentikacija.js';
import { zabiljeziAktivniDan } from './aktivnost-dana.js';
import { zabiljeziRacunNakonTutorialaAnalitike } from '../analitika/tutorial.js';
import {
  izdajSesiju,
  jeSesijskiToken,
  opozoviSesiju,
  stvoriGostSesiju,
} from './sesije.js';
import {
  AKTUALNA_VERZIJA_UVJETA,
  MAKSIMALNA_DULJINA_NADIMKA,
  MINIMALNA_DULJINA_NADIMKA,
  PORUKA_NEVALJANOG_NADIMKA,
  PORUKA_ZAUZETOG_NADIMKA,
  UZORAK_NADIMKA,
  validirajAvatarConfig,
  ZADANI_AVATAR_CONFIG,
  type AvatarConfigV1,
} from 'zajednicko';
import {
  izdajTokenPotvrdeEmaila,
  emailHashPotvrde,
  izdajTokenResetaLozinke,
  provjeriTokenPotvrdeEmaila,
  provjeriTokenOdjaveIzdanja,
  provjeriTokenResetaLozinke,
} from './tokeni.js';
import {
  jeUniqueViolacijaNadimka,
  provjeriDostupnostNadimka,
  zatraziLjudskiNadimak,
} from './nadimak-servis.js';
import { stvoriDobrodoslicu, stvoriPorukuPotvrdeEmaila } from '../sanducic/okidaci.js';
import { preuzmiGostovskeRangDoprinose } from '../igra/univerzalni-rang.js';
import { ocistiMemorijuLjestvica } from '../ljestvice/servis.js';
import { zakljucajAuthEmail } from './auth-email-lock.js';
import { pronadiIgracaPoAuthEmailu } from './auth-email-provjera.js';
import { normalizirajEmail } from './email.js';
import { obrisiSesijskiKolacic, postaviSesijskiKolacic } from './kolacici.js';
import { trebaObrisatiKolacicOdjave } from './primarna-sesija.js';
import { objaviOpozivSesije, objaviOpozivSesijaIgraca } from './sesija-opozivi.js';
import { zakljucajInicijalnuSesiju } from './inicijalna-sesija.js';
import { pronadiAktivnuRegistracijuPoEmailu } from './registracije-na-cekanju.js';

export interface OpcijeAuthRateLimita {
  omogucen: boolean;
  maxPokusaja?: number;
  vremenskiProzor?: string;
}

export interface OpcijeRacuna {
  naSesijaOpozvana?: (sesijaId: string) => void | Promise<void>;
  /** Nakon brisanja svih sesija igrača (npr. uspješan reset lozinke). */
  naSesijeIgracaOpozvane?: (igracId: string) => void | Promise<void>;
  kontrolneTockeRegistracije?: {
    prijeZakljucavanjaInicijalneSesije?: () => void | Promise<void>;
  };
  kontrolneTockePrijave?: {
    nakonProvjereLozinke?: () => void | Promise<void>;
  };
  dohvatiAuthKonfiguraciju?: () => {
    emailOnboardingOmogucen: boolean;
    googleAuthOmogucen: boolean;
    googleNovaRegistracijaOmogucena: boolean;
  };
}

export function registrirajStariLinkPotvrdeEmaila(app: FastifyInstance): void {
  app.get<{ Querystring: { token?: string } }>(
    '/racuni/potvrdi-email',
    async (zahtjev, odgovor) => odgovor.redirect(`/potvrda-emaila?token=${encodeURIComponent(zahtjev.query.token ?? '')}`),
  );
}

export const COOLDOWN_PONOVNOG_SLanja_EMAILA_MS = 5 * 60 * 1000;

const ShemaRegistracije = z.object({
  email: z.string().email(),
  lozinka: z.string().min(8),
  nadimak: z.string().min(MINIMALNA_DULJINA_NADIMKA, PORUKA_NEVALJANOG_NADIMKA).max(MAKSIMALNA_DULJINA_NADIMKA, PORUKA_NEVALJANOG_NADIMKA).regex(UZORAK_NADIMKA, PORUKA_NEVALJANOG_NADIMKA),
  avatarId: z
    .number()
    .int()
    .min(0)
    .max(BROJ_AVATARA - 1)
    .optional(),
  avatarConfig: z.unknown().optional(),
  potvrdaDob16: z.literal(true, { message: 'Potvrdi da imaš najmanje 16 godina.' }),
  prihvacamUvjete: z.literal(true, { message: 'Prihvati Uvjete korištenja.' }),
});

const ShemaPrijave = z.object({
  email: z.string().email(),
  lozinka: z.string().min(1),
});

const ShemaZaboravljenaLozinka = z.object({ email: z.string().email() });
const ShemaResetLozinke = z.object({ token: z.string(), novaLozinka: z.string().min(8) });
const ShemaTokena = z.object({ token: z.string() });

/** Kanonska usporedba dijelova i boja; zanemaruje redoslijed ključeva u JSON-u. */
function avatarKonfiguracijeJednake(a: AvatarConfigV1 | null | undefined, b: AvatarConfigV1): boolean {
  if (!a || !validirajAvatarConfig(a)) return false;
  const dijeloviA = a.parts;
  const dijeloviB = b.parts;
  for (const kljuc of Object.keys(dijeloviB) as (keyof AvatarConfigV1['parts'])[]) {
    if (dijeloviA[kljuc] !== dijeloviB[kljuc]) return false;
  }
  const bojeA = a.colors;
  const bojeB = b.colors;
  const uloge = new Set([...Object.keys(bojeA), ...Object.keys(bojeB)] as (keyof AvatarConfigV1['colors'])[]);
  for (const uloga of uloge) {
    if ((bojeA[uloga] ?? undefined) !== (bojeB[uloga] ?? undefined)) return false;
  }
  return a.schemaVersion === b.schemaVersion && a.assetVersion === b.assetVersion;
}

function javnaPoveznica(putanja: string): string {
  return new URL(putanja, konfiguracija.JAVNA_ADRESA).toString();
}

async function posaljiPotvrduEmailaSigurno(
  app: FastifyInstance,
  igracId: string,
  email: string,
  noviEmail = false,
  azurirajPoslanoAt = true,
  izdanU?: number,
): Promise<IshodSlanjaEmaila> {
  let rezervacija: {
    potvrdaZatrazenAt: Date;
    prethodnoZatrazenAt: Date | null;
    prethodnoPoslanoAt: Date | null;
  } | null = null;
  if (azurirajPoslanoAt) {
    const potvrdaZatrazenAt = new Date();
    const prethodno = await baza.transaction(async (tx) => {
      const [trenutno] = await tx
        .select({
          emailPotvrdaZatrazenAt: igraci.emailPotvrdaZatrazenAt,
          emailPotvrdaPoslanaAt: igraci.emailPotvrdaPoslanaAt,
        })
        .from(igraci)
        .where(eq(igraci.id, igracId))
        .for('update')
        .limit(1);
      if (!trenutno) return null;
      await tx
        .update(igraci)
        .set({
          emailPotvrdaZatrazenAt: potvrdaZatrazenAt,
          emailPotvrdaPoslanaAt: potvrdaZatrazenAt,
        })
        .where(eq(igraci.id, igracId));
      return trenutno;
    });
    if (!prethodno) throw new Error('Račun više nije dostupan za potvrdu emaila.');
    rezervacija = {
      potvrdaZatrazenAt,
      prethodnoZatrazenAt: prethodno.emailPotvrdaZatrazenAt,
      prethodnoPoslanoAt: prethodno.emailPotvrdaPoslanaAt,
    };
  }
  const tokenIzdanU = rezervacija?.potvrdaZatrazenAt.getTime() ?? izdanU;
  const tokenPotvrde = izdajTokenPotvrdeEmaila(
    igracId,
    email,
    tokenIzdanU,
  );
  const ishodSlanja = await pokusajPoslatiEmailDetaljno(
    app.log,
    email,
    porukaPotvrdeEmaila(javnaPoveznica(`/potvrda-emaila?token=${tokenPotvrde}`), noviEmail),
    `potvrda-emaila:${igracId}`,
  );
  if (ishodSlanja === 'odbijeno' && rezervacija) {
    await baza.transaction(async (tx) => {
      const [trenutno] = await tx
        .select({
          emailPotvrdaZatrazenAt: igraci.emailPotvrdaZatrazenAt,
          emailPotvrdaPoslanaAt: igraci.emailPotvrdaPoslanaAt,
        })
        .from(igraci)
        .where(eq(igraci.id, igracId))
        .for('update')
        .limit(1);
      if (
        !trenutno
        || trenutno.emailPotvrdaZatrazenAt?.getTime()
          !== rezervacija.potvrdaZatrazenAt.getTime()
        || trenutno.emailPotvrdaPoslanaAt?.getTime()
          !== rezervacija.potvrdaZatrazenAt.getTime()
      ) return;
      await tx
        .update(igraci)
        .set({
          emailPotvrdaZatrazenAt: rezervacija.prethodnoZatrazenAt,
          emailPotvrdaPoslanaAt: rezervacija.prethodnoPoslanoAt,
        })
        .where(eq(igraci.id, igracId));
    });
  }
  return ishodSlanja;
}

export async function registrirajRacuneRute(
  app: FastifyInstance,
  opcijeRateLimita: OpcijeAuthRateLimita,
  opcijeRacuna: OpcijeRacuna = {},
): Promise<void> {
  const limitPokusaja = {
    max: opcijeRateLimita.maxPokusaja ?? 10,
    timeWindow: opcijeRateLimita.vremenskiProzor ?? '15 minutes',
  };
  const limitResetEmaila = {
    max: limitPokusaja.max,
    timeWindow: opcijeRateLimita.vremenskiProzor ?? '15 minutes',
  };
  const limitPotvrde = {
    max: limitPokusaja.max,
    timeWindow: opcijeRateLimita.vremenskiProzor ?? '15 minutes',
  };
  const ogranicenje = (postavke: typeof limitPokusaja) =>
    opcijeRateLimita.omogucen ? { config: { rateLimit: postavke } } : {};

  const dohvatiAktivnuAuthKonfiguraciju = () =>
    opcijeRacuna.dohvatiAuthKonfiguraciju?.() ?? {
      emailOnboardingOmogucen:
        (process.env.EMAIL_ONBOARDING_OMOGUCEN
          ?? konfiguracija.EMAIL_ONBOARDING_OMOGUCEN) === 'true',
      googleAuthOmogucen: konfiguracija.GOOGLE_AUTH_OMOGUCEN === 'true',
      googleNovaRegistracijaOmogucena:
        konfiguracija.GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA === 'true',
    };

  app.get('/racuni/auth-konfiguracija', async (_zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    return { ok: true, ...dohvatiAktivnuAuthKonfiguraciju() };
  });

  app.get<{ Querystring: { nadimak?: string } }>(
    '/racuni/nadimak-dostupnost',
    {
      ...ogranicenje({ max: 30, timeWindow: '1 minute' }),
    },
    async (zahtjev, odgovor) => {
      odgovor.header('Cache-Control', 'no-store');
      const sirovi = typeof zahtjev.query.nadimak === 'string' ? zahtjev.query.nadimak : '';
      const sesija = await dohvatiSesijuZahtjeva(zahtjev);
      let iskljuciIgracId: string | undefined;
      if (sesija) {
        const [igrac] = await baza
          .select({ id: igraci.id, vrsta: igraci.vrsta, upravljac: igraci.upravljac, obrisanAt: igraci.obrisanAt })
          .from(igraci)
          .where(eq(igraci.id, sesija.igracId))
          .limit(1);
        if (
          igrac
          && !igrac.obrisanAt
          && igrac.upravljac === 'covjek'
          && (igrac.vrsta === 'registriran' || igrac.vrsta === 'admin')
        ) {
          iskljuciIgracId = igrac.id;
        }
      }

      const rezultat = await provjeriDostupnostNadimka(sirovi, { iskljuciIgracId });
      if (!rezultat.ok) {
        const status = rezultat.status === 'NEVALJAN_NADIMAK' ? 400 : 409;
        return odgovor.code(status).send({ ok: false, kod: rezultat.status, greska: rezultat.greska });
      }
      return { ok: true, dostupno: true };
    },
  );

  app.post('/racuni/registracija', ogranicenje(limitPokusaja), async (zahtjev, odgovor) => {
    if (dohvatiAktivnuAuthKonfiguraciju().emailOnboardingOmogucen) {
      return odgovor.code(409).send({
        ok: false,
        kod: 'NOVI_TOK_REGISTRACIJE_POTREBAN',
        greska:
          'Registraciju završi putem potvrde emaila u aktualnom obrascu.',
      });
    }
    const rezultat = ShemaRegistracije.safeParse(zahtjev.body);
    if (!rezultat.success) {
      return odgovor.code(400).send({ ok: false, greska: rezultat.error.issues[0]?.message ?? 'Neispravni podaci.' });
    }
    const { email, lozinka, nadimak, avatarId, avatarConfig } = rezultat.data;
    const normaliziraniEmail = normalizirajEmail(email);
    // Stari klijenti mogu slati avatar polja; validiramo oblik, ali izgled novog računa je uvijek ZADANI.
    if (avatarConfig !== undefined && !validirajAvatarConfig(avatarConfig)) {
      return odgovor.code(400).send({ ok: false, greska: 'Neispravna konfiguracija avatara.' });
    }
    const prihvatUvjeta = {
      potvrdaDob16: true as const,
      uvjetiVerzija: AKTUALNA_VERZIJA_UVJETA,
      uvjetiPrihvaceniAt: new Date(),
    };

    const lozinkaHash = await argonHash(lozinka);
    const gostSesija = await dohvatiSesijuZahtjeva(zahtjev);
    const siroviSesijskiToken = dohvatiSiroviSesijskiToken(zahtjev);
    if (
      siroviSesijskiToken
      && jeSesijskiToken(siroviSesijskiToken)
      && !gostSesija
    ) {
      return odgovor.code(409).send({
        ok: false,
        greska: 'Registracija nije uspjela jer je početna sesija isteka ili je opozvana.',
      });
    }
    const [postojeciGost] = gostSesija
      ? await baza.select().from(igraci).where(and(eq(igraci.id, gostSesija.igracId), eq(igraci.vrsta, 'gost'))).limit(1)
      : [undefined];
    if (gostSesija && !postojeciGost) {
      return odgovor.code(409).send({ ok: false, greska: 'Registracija nije uspjela jer se stanje računa promijenilo.' });
    }

    let igracId: string;
    let konacniNadimak: string;
    let izdanSesija: Awaited<ReturnType<typeof izdajSesiju>> | undefined;
    let opozvanaGostSesijaId: string | undefined;

    if (postojeciGost) {
      // RS-20: gost → registriran + PR09 preuzimanje doprinosa u istoj transakciji.
      // Lock: email → nick → gost FOR UPDATE → update (usklađeno s onboarding finishom).
      const gostovAvatarConfig = postojeciGost.avatarConfig as AvatarConfigV1 | null;
      const avatarSeMijenja = !avatarKonfiguracijeJednake(gostovAvatarConfig, ZADANI_AVATAR_CONFIG);
      const gostSesijaId = gostSesija?.id;
      if (!gostSesijaId) {
        return odgovor.code(409).send({ ok: false, greska: 'Inicijalna gostujuća sesija više nije valjana.' });
      }
      try {
        izdanSesija = await baza.transaction(async (tx) => {
          await zakljucajAuthEmail(normaliziraniEmail, tx);
          if (
            await pronadiIgracaPoAuthEmailu(normaliziraniEmail, tx)
            || await pronadiAktivnuRegistracijuPoEmailu(normaliziraniEmail, tx)
          ) {
            throw new Error('EMAIL_ZAUZET');
          }
          const claim = await zatraziLjudskiNadimak(tx, nadimak);
          if (!claim.ok) {
            throw Object.assign(new Error(claim.status), { claim });
          }
          const binding = await zakljucajInicijalnuSesiju(
            {
              inicijalnaSesijaVrsta: 'gost',
              inicijalnaSesijaId: gostSesijaId,
              inicijalniIgracId: postojeciGost.id,
            },
            tx,
            {
              prijeZakljucavanjaSesije:
                opcijeRacuna.kontrolneTockeRegistracije?.prijeZakljucavanjaInicijalneSesije,
            },
          );
          if (!binding || binding.vrsta !== 'gost') {
            throw new Error('SESIJA_NEVALJANA');
          }
          const [azuriraniGost] = await tx
            .update(igraci)
            .set({
              vrsta: 'registriran',
              registriranAt: sql`now()`,
              email: normaliziraniEmail,
              lozinkaHash,
              emailPotvrdjen: false,
              emailPotvrdaZatrazenAt: new Date(),
              ...prihvatUvjeta,
              nadimak,
              avatarConfig: ZADANI_AVATAR_CONFIG,
              ...(avatarSeMijenja ? { avatarRevision: sql`${igraci.avatarRevision} + 1` } : {}),
            })
            .where(and(eq(igraci.id, binding.igracId), eq(igraci.vrsta, 'gost')))
            .returning({ id: igraci.id });
          if (!azuriraniGost) {
            throw new Error('RS20_KONFLIKT');
          }
          await preuzmiGostovskeRangDoprinose(tx, binding.igracId);
          return await izdajSesiju(binding.igracId, {
            tx,
            opozoviSesijuId: binding.sesijaId,
          });
        });
      } catch (greska) {
        if (greska instanceof Error && greska.message === 'EMAIL_ZAUZET') {
          return odgovor.code(409).send({ ok: false, greska: 'Ta email adresa je već registrirana.' });
        }
        if (greska instanceof Error && greska.message === 'RS20_KONFLIKT') {
          return odgovor.code(409).send({ ok: false, greska: 'Registracija nije uspjela jer se stanje računa promijenilo.' });
        }
        if (greska instanceof Error && greska.message === 'SESIJA_NEVALJANA') {
          return odgovor.code(409).send({
            ok: false,
            kod: 'SESIJA_NEVALJANA',
            greska: 'Registracija nije uspjela jer je početna sesija istekla ili je opozvana.',
          });
        }
        const claim = (greska as { claim?: { status: string; greska: string } }).claim;
        if (claim?.status === 'NEVALJAN_NADIMAK') {
          return odgovor.code(400).send({ ok: false, kod: claim.status, greska: claim.greska });
        }
        if (claim?.status === 'NADIMAK_ZAUZET' || jeUniqueViolacijaNadimka(greska)) {
          return odgovor.code(409).send({
            ok: false,
            kod: 'NADIMAK_ZAUZET',
            greska: claim?.greska ?? PORUKA_ZAUZETOG_NADIMKA,
          });
        }
        console.error('PR09: registracija gosta / preuzimanje rang doprinosa nije uspjelo', greska);
        return odgovor.code(500).send({ ok: false, greska: 'Registracija nije uspjela. Pokušaj ponovno.' });
      }
      igracId = postojeciGost.id;
      zabiljeziRacunNakonTutorialaAnalitike(postojeciGost.id);
      konacniNadimak = nadimak;
      opozvanaGostSesijaId = gostSesijaId;
      // Nadimak/vrsta/avatar u poretku moraju biti svježi odmah, ne tek nakon 30 s TTL-a.
      ocistiMemorijuLjestvica();
    } else {
      try {
        const novi = await baza.transaction(async (tx) => {
          await zakljucajAuthEmail(normaliziraniEmail, tx);
          if (
            await pronadiIgracaPoAuthEmailu(normaliziraniEmail, tx)
            || await pronadiAktivnuRegistracijuPoEmailu(normaliziraniEmail, tx)
          ) {
            throw new Error('EMAIL_ZAUZET');
          }
          const claim = await zatraziLjudskiNadimak(tx, nadimak);
          if (!claim.ok) {
            throw Object.assign(new Error(claim.status), { claim });
          }
          const [umetnuti] = await tx
            .insert(igraci)
            .values({
              vrsta: 'registriran',
              email: normaliziraniEmail,
              lozinkaHash,
              emailPotvrdjen: false,
              emailPotvrdaZatrazenAt: new Date(),
              registriranAt: sql`now()`,
              stvoren: sql`now()`,
              nadimak,
              avatarId: avatarId ?? Math.floor(Math.random() * BROJ_AVATARA),
              avatarConfig: ZADANI_AVATAR_CONFIG,
              ...prihvatUvjeta,
            })
            .returning();
          if (!umetnuti) {
            throw new Error('REGISTRACIJA_UPSERT');
          }
          return umetnuti;
        });
        igracId = novi.id;
        konacniNadimak = novi.nadimak;
      } catch (greska) {
        if (greska instanceof Error && greska.message === 'EMAIL_ZAUZET') {
          return odgovor.code(409).send({ ok: false, greska: 'Ta email adresa je već registrirana.' });
        }
        const claim = (greska as { claim?: { status: string; greska: string } }).claim;
        if (claim?.status === 'NEVALJAN_NADIMAK') {
          return odgovor.code(400).send({ ok: false, kod: claim.status, greska: claim.greska });
        }
        if (claim?.status === 'NADIMAK_ZAUZET' || jeUniqueViolacijaNadimka(greska)) {
          return odgovor.code(409).send({
            ok: false,
            kod: 'NADIMAK_ZAUZET',
            greska: claim?.greska ?? PORUKA_ZAUZETOG_NADIMKA,
          });
        }
        console.error('Registracija novog računa nije uspjela', greska);
        return odgovor.code(500).send({ ok: false, greska: 'Registracija nije uspjela.' });
      }
    }

    const sesija = izdanSesija ?? await izdajSesiju(igracId);
    if (opozvanaGostSesijaId) {
      objaviOpozivSesije(opozvanaGostSesijaId);
      try {
        await opcijeRacuna.naSesijaOpozvana?.(opozvanaGostSesijaId);
      } catch {
        app.log.error(
          {
            kod: 'LEGACY_REGISTRACIJA_SOCKET_SESIJA_OPPOZIV',
            sesijaId: opozvanaGostSesijaId,
          },
          'Legacy registracija je uspjela, ali opoziv stare Socket.IO sesije nije uspio',
        );
      }
    }
    postaviSesijskiKolacic(odgovor, sesija.token);

    await stvoriDobrodoslicu(igracId, normaliziraniEmail);
    const emailPoslan = await posaljiPotvrduEmailaSigurno(
      app,
      igracId,
      normaliziraniEmail,
    );
    if (emailPoslan !== 'poslano') {
      zahtjev.log.warn(
        { igracId, ishod: emailPoslan },
        'Slanje potvrde legacy registracije nije potvrđeno',
      );
    }

    return {
      ok: true,
      igracId,
      nadimak: konacniNadimak,
      sesijskiToken: sesija.token,
      slanjeEmaila: emailPoslan,
    };
  });

  app.post('/racuni/gost-sesija', async (_zahtjev, odgovor) => {
    return odgovor.send({ ok: true, ...(await stvoriGostSesiju()) });
  });

  app.post('/racuni/prijava', ogranicenje(limitPokusaja), async (zahtjev, odgovor) => {
    const rezultat = ShemaPrijave.safeParse(zahtjev.body);
    if (!rezultat.success) {
      return odgovor.code(400).send({ ok: false, greska: 'Neispravni podaci.' });
    }
    const { email, lozinka } = rezultat.data;
    const normaliziraniEmail = normalizirajEmail(email);

    const PORUKA_NEUSPJEHA = 'Pogrešan email ili lozinka.'; // namjerno isto za oba slucaja

    const [korisnik] = await baza.select().from(igraci).where(sql`lower(${igraci.email}) = ${normaliziraniEmail}`).limit(1);
    if (!korisnik || !korisnik.lozinkaHash) {
      return odgovor.code(401).send({ ok: false, greska: PORUKA_NEUSPJEHA });
    }

    const ispravno = await argonVerify(korisnik.lozinkaHash, lozinka);
    if (!ispravno) {
      return odgovor.code(401).send({ ok: false, greska: PORUKA_NEUSPJEHA });
    }

    await opcijeRacuna.kontrolneTockePrijave?.nakonProvjereLozinke?.();
    const sesija = await baza.transaction(async (tx) => {
      const [svjez] = await tx
        .select({
          id: igraci.id,
          lozinkaHash: igraci.lozinkaHash,
          resetLozinkeVerzija: igraci.resetLozinkeVerzija,
          vrsta: igraci.vrsta,
          upravljac: igraci.upravljac,
          obrisanAt: igraci.obrisanAt,
        })
        .from(igraci)
        .where(eq(igraci.id, korisnik.id))
        .limit(1)
        .for('update');
      if (
        !svjez
        || svjez.obrisanAt
        || svjez.upravljac !== 'covjek'
        || (svjez.vrsta !== 'registriran' && svjez.vrsta !== 'admin')
        || svjez.lozinkaHash !== korisnik.lozinkaHash
        || svjez.resetLozinkeVerzija !== korisnik.resetLozinkeVerzija
      ) {
        return null;
      }
      return izdajSesiju(svjez.id, { tx });
    });
    if (!sesija) {
      return odgovor.code(401).send({ ok: false, greska: PORUKA_NEUSPJEHA });
    }
    postaviSesijskiKolacic(odgovor, sesija.token);

    return { ok: true, igracId: korisnik.id, nadimak: korisnik.nadimak, emailPotvrdjen: korisnik.emailPotvrdjen, sesijskiToken: sesija.token };
  });

  async function odjaviObavijestiIzdanja(token: string): Promise<boolean> {
    const provjera = provjeriTokenOdjaveIzdanja(token);
    if (!provjera) return false;
    await baza.update(igraci).set({
      obavijestiIzdanja: false,
      obavijestiIzdanjaPrivolaAt: null,
    }).where(eq(igraci.id, provjera.igracId));
    return true;
  }

  function tokenOdjaveIzZahtjeva(zahtjev: {
    query: unknown;
    body: unknown;
  }): string {
    const upit = zahtjev.query as { token?: unknown };
    const tijelo = zahtjev.body as { token?: unknown; 'List-Unsubscribe'?: unknown } | null;
    return (typeof upit.token === 'string' ? upit.token : '')
      || (tijelo && typeof tijelo.token === 'string' ? tijelo.token : '');
  }

  async function odgovoriNaOdjavuIzdanja(
    zahtjev: { query: unknown; body: unknown },
    odgovor: { code: (status: number) => { send: (tijelo: unknown) => unknown } },
  ) {
    if (!await odjaviObavijestiIzdanja(tokenOdjaveIzZahtjeva(zahtjev))) {
      return odgovor.code(400).send({ ok: false, greska: 'Odjava nije valjana.' });
    }
    return { ok: true };
  }

  if (!app.hasContentTypeParser('application/x-www-form-urlencoded')) {
    app.addContentTypeParser(
      'application/x-www-form-urlencoded',
      { parseAs: 'string' },
      (_zahtjev, tijelo, gotovo) => {
        try {
          const parametri = new URLSearchParams(String(tijelo));
          const zapis: Record<string, string> = {};
          for (const [kljuc, vrijednost] of parametri) zapis[kljuc] = vrijednost;
          gotovo(null, zapis);
        } catch (greska) {
          gotovo(greska as Error, undefined);
        }
      },
    );
  }

  // One-click (POST, RFC 8058) i GET kad klijent otvori List-Unsubscribe URL.
  app.post('/racuni/odjava-izdanja', async (zahtjev, odgovor) => odgovoriNaOdjavuIzdanja(zahtjev, odgovor));
  app.get('/racuni/odjava-izdanja', async (zahtjev, odgovor) => {
    const token = tokenOdjaveIzZahtjeva(zahtjev);
    return odgovor.redirect(`/odjava-izdanja?token=${encodeURIComponent(token)}`, 302);
  });

  app.get('/profil/obavijesti-izdanja', { preHandler: zahtijevajPrijavu }, async (zahtjev) => {
    const igrac = (zahtjev as ZahtjevSIgracem).igrac!;
    return { ok: true, ukljuceno: igrac.obavijestiIzdanja };
  });

  app.post('/profil/obavijesti-izdanja', { preHandler: zahtijevajPrijavu }, async (zahtjev, odgovor) => {
    const ukljuceno = (zahtjev.body as { ukljuceno?: unknown } | null)?.ukljuceno;
    if (typeof ukljuceno !== 'boolean') {
      return odgovor.code(400).send({ ok: false, greska: 'Nedostaje odabir obavijesti.' });
    }
    const igrac = (zahtjev as ZahtjevSIgracem).igrac!;
    await baza.update(igraci).set({
      obavijestiIzdanja: ukljuceno,
      obavijestiIzdanjaPrivolaAt: ukljuceno ? new Date() : null,
    }).where(eq(igraci.id, igrac.id));
    return { ok: true, ukljuceno };
  });

  app.post('/racuni/odjava', async (zahtjev, odgovor) => {
    const token = dohvatiSiroviSesijskiToken(zahtjev);
    const kolacic = zahtjev.cookies?.kaladont_sesija ?? null;
    const sesija = await dohvatiSesijuZahtjeva(zahtjev);
    if (sesija) {
      await opozoviSesiju(sesija.id);
      await opcijeRacuna.naSesijaOpozvana?.(sesija.id);
    }
    if (sesija && trebaObrisatiKolacicOdjave(token, kolacic)) {
      obrisiSesijskiKolacic(odgovor);
    }
    return { ok: true };
  });

  app.post('/racuni/sesija/opozovi-zastarjelu', async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const bearer = dohvatiBearerSesijskiToken(zahtjev);
    if (!bearer || !jeSesijskiToken(bearer)) {
      return odgovor
        .code(400)
        .send({ ok: false, greska: 'Nedostaje točna zastarjela sesija.' });
    }

    const sesija = await dohvatiSesijuZahtjeva(zahtjev);
    if (sesija) {
      await opozoviSesiju(sesija.id);
      await opcijeRacuna.naSesijaOpozvana?.(sesija.id);
    }

    return { ok: true };
  });

  app.get<{ Querystring: { token?: string } }>(
    '/racuni/potvrdi-email',
    ogranicenje(limitPotvrde),
    async (zahtjev, odgovor) => odgovor.redirect(`/potvrda-emaila?token=${encodeURIComponent(zahtjev.query.token ?? '')}`),
  );

  app.post('/racuni/potvrdi-email', ogranicenje(limitPotvrde), async (zahtjev, odgovor) => {
    const rezultat = ShemaTokena.safeParse(zahtjev.body);
    if (!rezultat.success) {
      return odgovor.code(400).send({ ok: false, greska: 'Nevaljan ili istekao link.' });
    }
    const potvrda = provjeriTokenPotvrdeEmaila(rezultat.data.token);
    if (!potvrda) {
      return odgovor.code(400).send({ ok: false, greska: 'Nevaljan ili istekao link.' });
    }

    let igracId: string | undefined;
    try {
      await baza.transaction(async (tx) => {
        const [igrac] = await tx.select().from(igraci).where(eq(igraci.id, potvrda.igracId)).limit(1);
        const emailZaPotvrdu = igrac?.emailNaCekanju ?? igrac?.email;
        if (!igrac || !emailZaPotvrdu || emailHashPotvrde(emailZaPotvrdu) !== potvrda.emailHash) {
          throw new Error('TOKEN_NEVALJAN');
        }
        await zakljucajAuthEmail(emailZaPotvrdu, tx);

        const [svjez] = await tx.select().from(igraci).where(eq(igraci.id, igrac.id)).for('update').limit(1);
        const aktualniEmail = svjez?.emailNaCekanju ?? svjez?.email;
        if (
          !svjez
          || svjez.obrisanAt
          || svjez.upravljac !== 'covjek'
          || !['registriran', 'admin'].includes(svjez.vrsta)
          || !aktualniEmail
          || emailHashPotvrde(aktualniEmail) !== potvrda.emailHash
        ) {
          throw new Error('TOKEN_NEVALJAN');
        }
        if (svjez.emailPotvrdjen && !svjez.emailNaCekanju) {
          igracId = svjez.id;
          return;
        }
        if (!svjez.emailPotvrdaZatrazenAt) {
          throw new Error('TOKEN_NEVALJAN');
        }
        if (svjez.emailPotvrdaZatrazenAt.getTime() > potvrda.izdanU) {
          throw new Error('TOKEN_NEVALJAN');
        }
        const [sukob] = await tx
          .select({ id: igraci.id })
          .from(igraci)
          .where(
            and(
              or(
                sql`lower(${igraci.email}) = ${aktualniEmail}`,
                sql`lower(${igraci.emailNaCekanju}) = ${aktualniEmail}`,
              ),
              ne(igraci.id, svjez.id),
            ),
          )
          .limit(1);
        if (sukob) throw new Error('TOKEN_NEVALJAN');

        const [azurirani] = await tx
          .update(igraci)
          .set({
            email: aktualniEmail,
            emailNaCekanju: null,
            emailPotvrdjen: true,
            emailPotvrdaZatrazenAt: null,
            emailPotvrdaPoslanaAt: null,
            resetLozinkeVerzija: svjez.resetLozinkeVerzija + 1,
          })
          .where(
            and(
              eq(igraci.id, svjez.id),
              isNull(igraci.obrisanAt),
              eq(igraci.upravljac, 'covjek'),
              inArray(igraci.vrsta, ['registriran', 'admin']),
              sql`coalesce(${igraci.emailNaCekanju}, ${igraci.email}) = ${aktualniEmail}`,
            ),
          )
          .returning({ id: igraci.id });
        if (!azurirani) throw new Error('TOKEN_NEVALJAN');
        igracId = azurirani.id;
      });
    } catch (greska) {
      if (greska instanceof Error && greska.message === 'TOKEN_NEVALJAN') {
        return odgovor.code(400).send({ ok: false, greska: 'Nevaljan ili istekao link.' });
      }
      throw greska;
    }

    if (igracId) {
      try {
        await stvoriPorukuPotvrdeEmaila(igracId);
      } catch (greska) {
        console.error('Legacy potvrda emaila: sandučić nije uspio', { igracId, greska });
      }
    }
    return { ok: true };
  });

  app.post('/racuni/ponovno-poslati-potvrdu', { preHandler: zahtijevajPrijavu }, async (zahtjev, odgovor) => {
    const igrac = (zahtjev as import('./autentikacija.js').ZahtjevSIgracem).igrac!;
    const rezervirano = await baza.transaction(async (tx) => {
      const [svjez] = await tx
        .select({
          id: igraci.id,
          email: igraci.email,
          emailNaCekanju: igraci.emailNaCekanju,
          emailPotvrdjen: igraci.emailPotvrdjen,
          emailPotvrdaZatrazenAt: igraci.emailPotvrdaZatrazenAt,
          emailPotvrdaPoslanaAt: igraci.emailPotvrdaPoslanaAt,
        })
        .from(igraci)
        .where(
          and(
            eq(igraci.id, igrac.id),
            eq(igraci.upravljac, 'covjek'),
            inArray(igraci.vrsta, ['registriran', 'admin']),
            isNull(igraci.obrisanAt),
          ),
        )
        .for('update')
        .limit(1);
      if (!svjez) {
        return { stanje: 'nedostupan' as const };
      }
      if (svjez.emailPotvrdjen && !svjez.emailNaCekanju) {
        return { stanje: 'vec-potvrden' as const };
      }
      const email = svjez.emailNaCekanju ?? svjez.email;
      if (!email) return { stanje: 'bez-emaila' as const };
      const sada = new Date();
      const posljednjeSlanje =
        svjez.emailPotvrdaPoslanaAt?.getTime() ?? 0;
      const preostaloMs =
        COOLDOWN_PONOVNOG_SLanja_EMAILA_MS
        - (sada.getTime() - posljednjeSlanje);
      if (preostaloMs > 0) {
        return { stanje: 'cooldown' as const, preostaloMs };
      }
      await tx
        .update(igraci)
        .set({
          emailPotvrdaZatrazenAt: sada,
          emailPotvrdaPoslanaAt: sada,
        })
        .where(eq(igraci.id, svjez.id));
      return {
        stanje: 'spremno' as const,
        email,
        noviEmail: Boolean(svjez.emailNaCekanju),
        prethodnoZatrazenAt: svjez.emailPotvrdaZatrazenAt,
        prethodnoPoslanoAt: svjez.emailPotvrdaPoslanaAt,
        rezerviranoPoslanoAt: sada,
      };
    });
    if (rezervirano.stanje === 'nedostupan') {
      return odgovor.code(409).send({ ok: false, greska: 'Račun više nije dostupan.' });
    }
    if (rezervirano.stanje === 'vec-potvrden') {
      return { ok: true, poruka: 'Email adresa je već potvrđena.' };
    }
    if (rezervirano.stanje === 'bez-emaila') {
      return odgovor.code(400).send({ ok: false, greska: 'Email adresa nije dostupna.' });
    }
    if (rezervirano.stanje === 'cooldown') {
      return odgovor.code(429).send({
        ok: false,
        greska: `Ponovno slanje bit će dostupno za ${Math.ceil(rezervirano.preostaloMs / 60_000)} min.`,
        preostaloMs: rezervirano.preostaloMs,
      });
    }
    const slanje = await posaljiPotvrduEmailaSigurno(
      app,
      igrac.id,
      rezervirano.email,
      rezervirano.noviEmail,
      false,
      rezervirano.rezerviranoPoslanoAt.getTime(),
    );
    if (slanje === 'odbijeno') {
      const ponisteno = await baza.transaction(async (tx) => {
        const [trenutno] = await tx
          .select({
            emailPotvrdaZatrazenAt: igraci.emailPotvrdaZatrazenAt,
            emailPotvrdaPoslanaAt: igraci.emailPotvrdaPoslanaAt,
          })
          .from(igraci)
          .where(eq(igraci.id, igrac.id))
          .for('update')
          .limit(1);
        if (
          !trenutno
          || trenutno.emailPotvrdaPoslanaAt?.getTime()
            !== rezervirano.rezerviranoPoslanoAt.getTime()
          || trenutno.emailPotvrdaZatrazenAt?.getTime()
            !== rezervirano.rezerviranoPoslanoAt.getTime()
        ) return false;
        const [azuriran] = await tx
          .update(igraci)
          .set({
            emailPotvrdaZatrazenAt: rezervirano.prethodnoZatrazenAt,
            emailPotvrdaPoslanaAt: rezervirano.prethodnoPoslanoAt,
          })
          .where(eq(igraci.id, igrac.id))
          .returning({ id: igraci.id });
        return Boolean(azuriran);
      });
      if (!ponisteno) {
        return odgovor.code(409).send({
          ok: false,
          kod: 'PENDING_PROMIJENJEN',
          greska: 'Stanje potvrde promijenilo se. Osvježi stranicu.',
        });
      }
      return odgovor.code(503).send({
        ok: false,
        kod: 'EMAIL_NIJE_POSLAN',
        greska: 'Potvrda nije poslana. Pokušaj ponovno.',
      });
    }
    if (slanje === 'nepotvrdeno') {
      zahtjev.log.warn(
        { igracId: igrac.id },
        'Ishod ponovnog slanja potvrde nije potvrđen',
      );
    }
    return {
      ok: true,
      slanjeEmaila: slanje,
      poruka: slanje === 'poslano'
        ? 'Zahtjev za potvrdu je prihvaćen. Provjeri i Neželjenu poštu.'
        : 'Slanje potvrde nije potvrđeno. Provjeri inbox; ako poruka ne stigne, pokušaj ponovno nakon završetka ograničenja.',
    };
  });

  app.post(
    '/racuni/zaboravljena-lozinka',
    ogranicenje(limitResetEmaila),
    async (zahtjev, odgovor) => {
      const rezultat = ShemaZaboravljenaLozinka.safeParse(zahtjev.body);
      if (!rezultat.success) {
        return odgovor.code(400).send({ ok: false, greska: 'Neispravni podaci.' });
      }

      const PORUKA = 'Ako račun postoji, poslali smo upute na email.'; // ne otkriva postoji li racun

      const normaliziraniEmail = normalizirajEmail(rezultat.data.email);
      const [korisnik] = await baza
        .select({
          id: igraci.id,
          resetLozinkeVerzija: igraci.resetLozinkeVerzija,
          lozinkaHash: igraci.lozinkaHash,
          emailPotvrdjen: igraci.emailPotvrdjen,
        })
        .from(igraci)
        .where(
          and(
            sql`lower(${igraci.email}) = ${normaliziraniEmail}`,
            eq(igraci.upravljac, 'covjek'),
            inArray(igraci.vrsta, ['registriran', 'admin']),
            isNull(igraci.obrisanAt),
          ),
        )
        .limit(1);
      if (
        korisnik
        && (korisnik.lozinkaHash || korisnik.emailPotvrdjen)
      ) {
        const token = izdajTokenResetaLozinke(korisnik.id, korisnik.resetLozinkeVerzija);
        await pokusajPoslatiEmail(
          app.log,
          normaliziraniEmail,
          porukaResetaLozinke(javnaPoveznica(`/racuni/resetiraj-lozinku?token=${token}`)),
          `reset-lozinke:${korisnik.id}`,
        );
      }

      return { ok: true, poruka: PORUKA };
    },
  );

  app.post('/racuni/resetiraj-lozinku', ogranicenje(limitPokusaja), async (zahtjev, odgovor) => {
    const rezultat = ShemaResetLozinke.safeParse(zahtjev.body);
    if (!rezultat.success) {
      return odgovor.code(400).send({ ok: false, greska: 'Neispravni podaci.' });
    }
    const potvrda = provjeriTokenResetaLozinke(rezultat.data.token);
    if (!potvrda) {
      return odgovor.code(400).send({ ok: false, greska: 'Nevaljan ili istekao link.' });
    }

    const lozinkaHash = await argonHash(rezultat.data.novaLozinka);
    const uspjeh = await baza.transaction(async (tx) => {
      const [azuriran] = await tx
        .update(igraci)
        .set({
          lozinkaHash,
          resetLozinkeVerzija: potvrda.verzija + 1,
          emailNaCekanju: null,
          emailPotvrdaZatrazenAt: new Date(Date.now() + 1),
          emailPotvrdaPoslanaAt: null,
        })
        .where(and(
          eq(igraci.id, potvrda.igracId),
          eq(igraci.resetLozinkeVerzija, potvrda.verzija),
          eq(igraci.upravljac, 'covjek'),
          inArray(igraci.vrsta, ['registriran', 'admin']),
          isNull(igraci.obrisanAt),
        ))
        .returning({ id: igraci.id });
      if (!azuriran) return false;
      await tx.delete(sesije).where(eq(sesije.igracId, potvrda.igracId));
      return true;
    });

    if (!uspjeh) {
      return odgovor.code(400).send({ ok: false, greska: 'Nevaljan ili istekao link.' });
    }

    objaviOpozivSesijaIgraca(potvrda.igracId);
    await opcijeRacuna.naSesijeIgracaOpozvane?.(potvrda.igracId);
    return { ok: true };
  });

  app.post('/racuni/aktivnost-dana', { preHandler: zahtijevajPrijavu }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'private, no-store');
    const igrac = (zahtjev as ZahtjevSIgracem).igrac!;
    if (igrac.upravljac !== 'covjek') {
      return odgovor.code(403).send({ ok: false, greska: 'Aktivni dan nije dostupan za ovaj račun.' });
    }
    if (igrac.obrisanAt) {
      return odgovor.code(403).send({ ok: false, greska: 'Račun nije dostupan.' });
    }
    try {
      return await zabiljeziAktivniDan(igrac.id);
    } catch (greska) {
      if (greska instanceof Error && greska.message === 'RACUN_NEAKTIVAN') {
        return odgovor.code(409).send({
          ok: false,
          greska: 'Račun je u međuvremenu postao nedostupan.',
        });
      }
      throw greska;
    }
  });
}
