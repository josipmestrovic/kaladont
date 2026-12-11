import path from 'node:path';
import { isIP } from 'node:net';
import { fileURLToPath } from 'node:url';
import { config as ucitajDotenv } from 'dotenv';
import { z } from 'zod';

const korijenRepozitorija = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

// Lokalni CI postavlja KALADONT_PRESKOCI_DOTENV=1 da root .env ne vrati razvojne URL-ove/tajne.
if (process.env.KALADONT_PRESKOCI_DOTENV !== '1') {
  ucitajDotenv({ path: path.resolve(process.cwd(), '../../.env') });
}

const shemaKonfiguracije = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  BAZA_URL: z.string().min(1, 'BAZA_URL nije postavljen'),
  SESIJA_TAJNA: z.string().min(1, 'SESIJA_TAJNA nije postavljen'),
  EMAIL_API_KLJUC: z.string().default(''),
  EMAIL_POSILJATELJ: z.string().email().default('info@kaladont.hr'),
  JAVNA_ADRESA: z.string().url().default('http://localhost:3000'),
  DEV_MAIL: z.string().email().default('dev@example.com'),
  NADZOR_EMAIL_OMOGUCEN: z.enum(['true', 'false']).default('false'),
  NADZOR_CPU_PRAG: z.coerce.number().positive().default(90),
  NADZOR_RSS_MIB_PRAG: z.coerce.number().positive().default(1024),
  NADZOR_EVENT_LOOP_MS_PRAG: z.coerce.number().positive().default(100),
  NADZOR_HTTP_MS_PRAG: z.coerce.number().positive().default(1000),
  UMAMI_URL: z.string().default(''),
  /** Website ID za klijentski tracker; prazno = analitika isključena. */
  UMAMI_WEBSITE_ID: z.string().default(''),
  PUBLIC_UMAMI_URL: z.string().default(''),
  PUBLIC_UMAMI_WEBSITE_ID: z.string().default(''),
  ONEMOGUCI_TIMER_POTEZA: z.enum(['true', 'false']).default('false'),
  /** Staging/dev structured logovi odbrojavanja (#177). Produkcija mora biti false. */
  DIJAGNOSTIKA_ODBROJAVANJA: z.enum(['true', 'false']).default('false'),
  TRAJANJE_POTEZA_MS: z.coerce.number().int().positive().default(() => process.env.NODE_ENV === 'staging' || process.env.NODE_ENV === 'production' ? 30_000 : 5_000),
  // Test/CI postavlja 0 preko env-a. Lokalno/staging/produkcija: shared ODGODA_POCETKA_PARTIJE_MS (3 s).
  ODGODA_POCETKA_PARTIJE_MS: z.coerce.number().int().nonnegative().default(() => process.env.NODE_ENV === 'test' ? 0 : 3_000),
  TOLERANCIJA_PREKIDA_MS: z.coerce.number().int().nonnegative().default(() => process.env.NODE_ENV === 'staging' || process.env.NODE_ENV === 'production' ? 10_000 : 1_000),
  HTTP_DOKUMENTI_PO_IP_MINUTI: z.coerce.number().int().positive().default(30),
  SOCKET_HANDSHAKE_PO_IP_MINUTI: z.coerce.number().int().positive().default(30),
  SOCKET_MAKSIMALNO_AKTIVNIH_VEZA: z.coerce.number().int().positive().default(1_000),
  SOCKET_MAKSIMALNO_PRIVATNIH_SOBA: z.coerce.number().int().positive().default(100),
  SOCKET_MAKSIMALNO_AKTIVNIH_PARTIJA: z.coerce.number().int().positive().default(500),
  SOCKET_PROZOR_DOGADAJA_MS: z.coerce.number().int().positive().default(60_000),
  SOCKET_DOGADAJI_PO_PROZORU: z.coerce.number().int().positive().default(30),
  STAGING_TEST_IP: z.string().default(''),
  /** Shared šifra za cookie gate na stagingu; obavezna kad je NODE_ENV=staging. */
  STAGING_PRISTUP_SIFRA: z.string().default(''),
  ADMIN_TAJNI_KLJUC: z.string().default(''),
  SIMULACIJA_ADRESA: z.string().url().default('http://localhost:3000'),
  VERZIJA: z.string().default('lokalno'),
  DIGEST: z.string().default('lokalno'),
  POSLUZUJ_WEB: z.enum(['true', 'false']).default('false'),
  LJESTVICE_POCETAK: z.string().datetime({ offset: true }).default('2026-01-01T00:00:00+01:00'),
  // ADR-017: zasebne zastavice; javni botovi su isključeni dok operater ne odluči drukčije.
  TRENING_OMOGUCEN: z.enum(['true', 'false']).default('true'),
  /** Kampanjski Izazov; lokalno/staging preko .env ili Compose; produkcija default off. */
  IZAZOV_OMOGUCEN: z.enum(['true', 'false']).default('false'),
  BOTOVI_DVOBOJ: z.enum(['true', 'false']).default('false'),
  BOTOVI_TROBOJ: z.enum(['true', 'false']).default('false'),
  BOTOVI_CETVEROBOJ: z.enum(['true', 'false']).default('false'),
  /** Google OIDC; default off. Credentials smiju biti prazni dok je flag false. */
  GOOGLE_AUTH_OMOGUCEN: z.enum(['true', 'false']).default('false'),
  /** Novi Google identiteti mogu se stvoriti samo kad su dostupni OIDC prijava i ova zastavica. */
  GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA: z.enum(['true', 'false']).default('false'),
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  /** Novi email onboarding (pending → potvrda → finish); default off. Legacy registracija ostaje. */
  EMAIL_ONBOARDING_OMOGUCEN: z.enum(['true', 'false']).default('false'),
  /** Masovna obavijest o novom izdanju. Zadano ugašeno dok se ne potvrdi privola. */
  EMAIL_OBAVIJEST_IZDANJA_OMOGUCENA: z.enum(['true', 'false']).default('false'),
  MAKSIMALNO_AKTIVNIH_TRENINGA: z.coerce.number().int().positive().default(100),
  /** Čista vlastita imena/nazivi kao igrive riječi. Zadano isključeno na staging/produkciji. */
  DOPUSTI_VLASTITA_IMENA: z.enum(['true', 'false']).default(() =>
    process.env.NODE_ENV === 'staging' || process.env.NODE_ENV === 'production' ? 'false' : 'true',
  ),
  /** SVG dijelovi avatara. U Dockeru: /app/avatar-dijelovi. */
  AVATAR_DIJELOVI_DIR: z.string().default(() => path.join(korijenRepozitorija, 'aplikacije/web/static/avatari/dijelovi')),
  /** Trajno spremište generiranih WebP slika. U Dockeru: volume na /app/podaci/avatari-generirani. */
  AVATARI_GENERIRANI_DIR: z.string().default(() => path.join(korijenRepozitorija, '.podaci/avatari-generirani')),
});

export const konfiguracija = shemaKonfiguracije.parse(process.env);

if (konfiguracija.STAGING_TEST_IP && (konfiguracija.NODE_ENV !== 'staging' || konfiguracija.STAGING_TEST_IP.split(',').some((adresa) => !isIP(adresa.trim())))) {
  throw new Error('STAGING_TEST_IP smije sadržavati samo valjane IP adrese odvojene zarezom i samo u staging okruženju.');
}

if (konfiguracija.NODE_ENV === 'staging' && !konfiguracija.STAGING_PRISTUP_SIFRA) {
  throw new Error('STAGING_PRISTUP_SIFRA mora biti postavljena u staging okruženju.');
}

if (konfiguracija.NODE_ENV === 'staging' || konfiguracija.NODE_ENV === 'production') {
  if (konfiguracija.SESIJA_TAJNA === 'promijeni-me') {
    throw new Error('SESIJA_TAJNA mora biti promijenjena izvan razvoja i testiranja.');
  }
  if (konfiguracija.TOLERANCIJA_PREKIDA_MS !== 10_000) {
    throw new Error('TOLERANCIJA_PREKIDA_MS mora biti 10000 izvan razvoja i testiranja.');
  }
  if (!konfiguracija.EMAIL_API_KLJUC) {
    throw new Error('EMAIL_API_KLJUC mora biti postavljen izvan razvoja i testiranja.');
  }
  if (konfiguracija.JAVNA_ADRESA.startsWith('http://')) {
    throw new Error('JAVNA_ADRESA mora koristiti HTTPS izvan razvoja i testiranja.');
  }
}

// Staging smije isključiti timer poteza za QA (#100); produkcija nikad.
if (konfiguracija.NODE_ENV === 'production' && konfiguracija.ONEMOGUCI_TIMER_POTEZA === 'true') {
  throw new Error('ONEMOGUCI_TIMER_POTEZA ne smije biti true u produkciji.');
}

if (konfiguracija.NODE_ENV === 'production' && konfiguracija.DIJAGNOSTIKA_ODBROJAVANJA === 'true') {
  throw new Error('DIJAGNOSTIKA_ODBROJAVANJA ne smije biti true u produkciji.');
}

if (konfiguracija.NODE_ENV === 'production' && !process.env.LJESTVICE_POCETAK) {
  throw new Error('LJESTVICE_POCETAK mora biti izričito postavljen u produkciji (početak javnog praćenja).');
}

if (
  konfiguracija.GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA === 'true'
  && konfiguracija.GOOGLE_AUTH_OMOGUCEN !== 'true'
) {
  throw new Error('GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA zahtijeva GOOGLE_AUTH_OMOGUCEN=true.');
}

if (konfiguracija.GOOGLE_AUTH_OMOGUCEN === 'true') {
  if (!konfiguracija.GOOGLE_CLIENT_ID || !konfiguracija.GOOGLE_CLIENT_SECRET) {
    throw new Error('Google autentikacija zahtijeva GOOGLE_CLIENT_ID i GOOGLE_CLIENT_SECRET.');
  }
  const javnaAdresa = new URL(konfiguracija.JAVNA_ADRESA);
  if (
    (konfiguracija.NODE_ENV === 'staging' || konfiguracija.NODE_ENV === 'production')
    && javnaAdresa.protocol !== 'https:'
  ) {
    throw new Error('Google autentikacija izvan development/test okruženja zahtijeva HTTPS JAVNA_ADRESA.');
  }
}
