/**
 * Temelji višestruke autentikacije (C02 / migracija 0081).
 * U CI (GITHUB_ACTIONS / CI) tablice 0081 su obvezne — bez tihog skipa.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { hash as argonHash } from '@node-rs/argon2';
import type { FastifyInstance } from 'fastify';
import { baza } from '../src/baza/klijent.js';
import {
  autentikacijskiHandoff,
  autentikacijskiIdentiteti,
  igraci,
  oauthTransakcije,
  registracijeNaCekanju,
  sesije,
} from '../src/baza/shema.js';
import { ocistiIstekleAuthZapise } from '../src/racuni/auth-ciscenje.js';
import {
  potrosiAuthHandoff,
  revalidirajBindingHandoffa,
  stvoriAuthHandoff,
} from '../src/racuni/auth-handoff.js';
import { normalizirajEmail } from '../src/racuni/email.js';
import { MAKS_PENDING_RESEND_BROJ } from '../src/racuni/auth-ishodi.js';
import { razrijesiInicijalnuSesiju, revalidirajInicijalnuSesiju } from '../src/racuni/inicijalna-sesija.js';
import {
  generirajOpaqueToken,
  hashirajOpaqueToken,
  PREFIKS_HANDOFF,
  PREFIKS_OAUTH,
  PREFIKS_PENDING,
  PREFIKS_PREGLEDNIK,
} from '../src/racuni/opaque-tokeni.js';
import { potrosiOAuthTransakciju, stvoriOAuthTransakciju } from '../src/racuni/oauth-transakcije.js';
import {
  jeUniqueViolacijaProviderIdentiteta,
  poveziProviderIdentitet,
  pronadiPoProviderSubject,
} from '../src/racuni/provider-identiteti.js';
import {
  EmailZauzetError,
  KonfliktVerificiranogPendinga,
  opozoviRegistracijuNaCekanju,
  potrosiRegistracijuNaCekanju,
  ResendCooldownError,
  ResendLimitError,
  potvrdiEmailRegistracijeNaCekanju,
  pripremiPonovnoSlanjeEmailPotvrde,
  rotirajPotvrduEmaila,
  stvoriRegistracijuNaCekanju,
} from '../src/racuni/registracije-na-cekanju.js';
import { dohvatiSesiju, opozoviSesiju, stvoriGostSesiju } from '../src/racuni/sesije.js';
import { izgradiPosluzitelj } from '../src/server.js';
import { konfiguracija } from '../src/konfiguracija.js';

const PREFIKS_EMAILA = `auth-temelj-${Date.now()}`;
const cistaci: Array<() => Promise<void>> = [];
const CI_OBAVEZNE_TABLICE = process.env.CI === 'true' || process.env.GITHUB_ACTIONS === 'true';

function barijera(broj: number) {
  let stigli = 0;
  let pusti!: () => void;
  const vrata = new Promise<void>((resolve) => {
    pusti = resolve;
  });
  return async () => {
    stigli += 1;
    if (stigli >= broj) pusti();
    await vrata;
  };
}

function stvoriKontrolnaVrata() {
  let otvori!: () => void;
  const spremnost = new Promise<void>((resolve) => {
    otvori = resolve;
  });
  return { spremnost, otvori };
}

async function stvoriGostaZaBinding() {
  const gost = await stvoriGostSesiju();
  cistaci.push(async () => {
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
  });
  return gost;
}

async function stvoriRegistriranogZaProvider(nadimak: string) {
  const email = `${PREFIKS_EMAILA}-${nadimak.toLowerCase()}@example.com`;
  const [igrac] = await baza
    .insert(igraci)
    .values({
      vrsta: 'registriran',
      upravljac: 'covjek',
      nadimak,
      email,
      lozinkaHash: await argonHash('lozinka123'),
      emailPotvrdjen: true,
    })
    .returning({ id: igraci.id });
  cistaci.push(async () => {
    await baza.delete(autentikacijskiIdentiteti).where(eq(autentikacijskiIdentiteti.igracId, igrac!.id));
    await baza.delete(igraci).where(eq(igraci.id, igrac!.id));
  });
  return igrac!.id;
}

describe('opaque tokeni i email', () => {
  it('generira prefikse izvan sesija./gost. i hashira SHA-256 hex', () => {
    for (const prefiks of [PREFIKS_PENDING, PREFIKS_OAUTH, PREFIKS_HANDOFF, PREFIKS_PREGLEDNIK]) {
      const token = generirajOpaqueToken(prefiks);
      expect(token.startsWith(`${prefiks}.`)).toBe(true);
      expect(token.startsWith('sesija.')).toBe(false);
      expect(token.startsWith('gost.')).toBe(false);
      expect(hashirajOpaqueToken(token)).toMatch(/^[a-f0-9]{64}$/);
    }
  });

  it('normalizira email trim + lowercase', () => {
    expect(normalizirajEmail('  Ana.Test@Example.COM ')).toBe('ana.test@example.com');
  });

  it('Google auth flag je default off', () => {
    expect(konfiguracija.GOOGLE_AUTH_OMOGUCEN).toBe('false');
    expect(konfiguracija.GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA).toBe('false');
  });
});

describe('auth temelj (DB)', () => {
  let tabliceDostupne = false;

  beforeAll(async () => {
    try {
      await baza.execute(sql`select 1 from autentikacijski_identiteti limit 0`);
      await baza.execute(sql`select inicijalna_sesija_vrsta from autentikacijski_handoff limit 0`);
      await baza.execute(sql`select email_limit_hash from registracije_na_cekanju limit 0`);
      tabliceDostupne = true;
    } catch (greska) {
      tabliceDostupne = false;
      if (CI_OBAVEZNE_TABLICE) {
        throw new Error(
          `Auth tablice 0081/0082 obvezne u CI, a nisu dostupne: ${greska instanceof Error ? greska.message : String(greska)}`,
        );
      }
    }
  });

  afterAll(async () => {
    for (const ocisti of cistaci.reverse()) {
      await ocisti().catch(() => undefined);
    }
  });

  it('provider unique + konkurentni upisi: jedan pobjednik', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const a = await stvoriRegistriranogZaProvider(`ProvA${randomUUID().slice(0, 6)}`);
    const b = await stvoriRegistriranogZaProvider(`ProvB${randomUUID().slice(0, 6)}`);
    const subject = `google-sub-${randomUUID()}`;

    const ishodi = await Promise.allSettled([
      poveziProviderIdentitet(a, 'google', subject),
      poveziProviderIdentitet(b, 'google', subject),
    ]);
    const uspjesi = ishodi.filter((i) => i.status === 'fulfilled');
    const padovi = ishodi.filter((i) => i.status === 'rejected');
    expect(uspjesi).toHaveLength(1);
    expect(padovi).toHaveLength(1);
    expect(jeUniqueViolacijaProviderIdentiteta((padovi[0] as PromiseRejectedResult).reason)).toBe(true);

    const nadjen = await pronadiPoProviderSubject('google', subject);
    expect(nadjen?.providerSubject).toBe(subject);
    expect([a, b]).toContain(nadjen?.igracId);
  });

  it('pending: atomic consume, browser mismatch, single-use, google bez lozinke', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await stvoriGostaZaBinding();
    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const email = `${PREFIKS_EMAILA}-pending-${randomUUID().slice(0, 8)}@example.com`;

    const { red, token } = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'email',
      email: normalizirajEmail(email),
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, red.id));
    });

    expect(
      await potrosiRegistracijuNaCekanju({
        token,
        preglednikToken: generirajOpaqueToken(PREFIKS_PREGLEDNIK),
        metoda: 'email',
      }),
    ).toBeNull();

    const potroseno = await potrosiRegistracijuNaCekanju({
      token,
      preglednikToken: preglednik,
      metoda: 'email',
    });
    expect(potroseno?.status).toBe('potrosena');
    expect(potroseno?.potrosenoAt).toBeInstanceOf(Date);
    expect(potroseno?.lozinkaHash).toBeNull();
    expect(potroseno?.email).toBeNull();
    expect(
      await potrosiRegistracijuNaCekanju({ token, preglednikToken: preglednik, metoda: 'email' }),
    ).toBeNull();

    const gost2 = await stvoriGostaZaBinding();
    const googlePending = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'google',
      providerSubject: `sub-${randomUUID()}`,
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost2.sesijaId,
      inicijalniIgracId: gost2.igracId,
      emailPotvrdjen: true,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, googlePending.red.id));
    });
    expect(googlePending.red.lozinkaHash).toBeNull();
    expect(googlePending.red.providerSubject).toBeTruthy();

    await expect(
      baza.insert(registracijeNaCekanju).values({
        tokenHash: hashirajOpaqueToken(generirajOpaqueToken(PREFIKS_PENDING)),
        preglednikHash: hashirajOpaqueToken(preglednik),
        metoda: 'email',
        email: null,
        lozinkaHash: null,
        providerSubject: 'x',
        inicijalnaSesijaVrsta: 'gost',
        status: 'aktivna',
        istice: new Date(Date.now() + 60_000),
      }),
    ).rejects.toThrow();
  });

  it('konkurentni consume: samo jedan pobjednik', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await stvoriGostaZaBinding();
    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const { red, token } = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'email',
      email: normalizirajEmail(`${PREFIKS_EMAILA}-conc-${randomUUID().slice(0, 6)}@example.com`),
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, red.id));
    });

    const spremni = barijera(2);
    const ishodi = await Promise.all([
      baza.transaction(async (tx) => {
        await spremni();
        return potrosiRegistracijuNaCekanju({ token, preglednikToken: preglednik, izvrsitelj: tx });
      }),
      baza.transaction(async (tx) => {
        await spremni();
        return potrosiRegistracijuNaCekanju({ token, preglednikToken: preglednik, izvrsitelj: tx });
      }),
    ]);
    expect(ishodi.filter((r) => r != null)).toHaveLength(1);
    expect(ishodi.filter((r) => r == null)).toHaveLength(1);
  });

  it('konkurentni create istog emaila: jedan aktivni; rollback pri padu INSERT-a', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const email = normalizirajEmail(`${PREFIKS_EMAILA}-race-${randomUUID().slice(0, 6)}@example.com`);
    const lozinkaHash = await argonHash('lozinka123');
    const gostA = await stvoriGostaZaBinding();
    const gostB = await stvoriGostaZaBinding();
    const preglednikA = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const preglednikB = generirajOpaqueToken(PREFIKS_PREGLEDNIK);

    const spremni = barijera(2);
    const ishodi = await Promise.allSettled([
      baza.transaction(async (tx) => {
        await spremni();
        return stvoriRegistracijuNaCekanju(
          {
            preglednikToken: preglednikA,
            metoda: 'email',
            email,
            lozinkaHash,
            inicijalnaSesijaVrsta: 'gost',
            inicijalnaSesijaId: gostA.sesijaId,
            inicijalniIgracId: gostA.igracId,
          },
          tx,
        );
      }),
      baza.transaction(async (tx) => {
        await spremni();
        return stvoriRegistracijuNaCekanju(
          {
            preglednikToken: preglednikB,
            metoda: 'email',
            email,
            lozinkaHash,
            inicijalnaSesijaVrsta: 'gost',
            inicijalnaSesijaId: gostB.sesijaId,
            inicijalniIgracId: gostB.igracId,
          },
          tx,
        );
      }),
    ]);
    // Drugi TX čeka advisory lock, zatim vidi cooldown prvog maila → odbijen.
    expect(ishodi.filter((i) => i.status === 'fulfilled')).toHaveLength(1);
    expect(ishodi.filter((i) => i.status === 'rejected')).toHaveLength(1);
    const aktivni = await baza
      .select()
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.email, email));
    const aktivne = aktivni.filter((r) => r.status === 'aktivna');
    expect(aktivne).toHaveLength(1);
    for (const red of aktivni) {
      cistaci.push(async () => {
        await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, red.id));
      });
    }

    const emailRollback = normalizirajEmail(`${PREFIKS_EMAILA}-rb-${randomUUID().slice(0, 6)}@example.com`);
    const gostRb = await stvoriGostaZaBinding();
    await expect(
      baza.transaction(async (tx) => {
        await stvoriRegistracijuNaCekanju(
          {
            preglednikToken: generirajOpaqueToken(PREFIKS_PREGLEDNIK),
            metoda: 'email',
            email: emailRollback,
            lozinkaHash,
            inicijalnaSesijaVrsta: 'gost',
            inicijalnaSesijaId: gostRb.sesijaId,
            inicijalniIgracId: gostRb.igracId,
          },
          tx,
        );
        await tx.execute(sql.raw(`DO $$ BEGIN RAISE EXCEPTION 'rollback insert pending'; END $$`));
      }),
    ).rejects.toThrow(/rollback insert pending/);
    const ostali = await baza.select().from(registracijeNaCekanju).where(eq(registracijeNaCekanju.email, emailRollback));
    expect(ostali).toHaveLength(0);
  });

  it('ne opoziva verificirani pending drugog preglednika', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const email = normalizirajEmail(`${PREFIKS_EMAILA}-ver-${randomUUID().slice(0, 6)}@example.com`);
    const gost = await stvoriGostaZaBinding();
    const preglednikA = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const prvi = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednikA,
      metoda: 'email',
      email,
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
      emailPotvrdjen: true,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, prvi.red.id));
    });

    const gost2 = await stvoriGostaZaBinding();
    await expect(
      stvoriRegistracijuNaCekanju({
        preglednikToken: generirajOpaqueToken(PREFIKS_PREGLEDNIK),
        metoda: 'email',
        email,
        lozinkaHash: await argonHash('lozinka123'),
        inicijalnaSesijaVrsta: 'gost',
        inicijalnaSesijaId: gost2.sesijaId,
        inicijalniIgracId: gost2.igracId,
      }),
    ).rejects.toBeInstanceOf(KonfliktVerificiranogPendinga);

    const [josAktivan] = await baza
      .select()
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.id, prvi.red.id));
    expect(josAktivan?.status).toBe('aktivna');
    expect(josAktivan?.email).toBe(email);
    expect(josAktivan?.lozinkaHash).toBeTruthy();
  });

  it('Google pending koristi istu email konflikt zaštitu kao email pending', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const email = normalizirajEmail(`${PREFIKS_EMAILA}-google-conflict-${randomUUID().slice(0, 6)}@example.com`);
    const gostA = await stvoriGostaZaBinding();
    const preglednikA = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const verificirani = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednikA,
      metoda: 'email',
      email,
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gostA.sesijaId,
      inicijalniIgracId: gostA.igracId,
      emailPotvrdjen: true,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, verificirani.red.id));
    });

    const gostB = await stvoriGostaZaBinding();
    await expect(stvoriRegistracijuNaCekanju({
      preglednikToken: generirajOpaqueToken(PREFIKS_PREGLEDNIK),
      metoda: 'google',
      email,
      providerSubject: `sub-conflict-${randomUUID()}`,
      emailPotvrdjen: true,
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gostB.sesijaId,
      inicijalniIgracId: gostB.igracId,
    })).rejects.toBeInstanceOf(KonfliktVerificiranogPendinga);

    const [postojeciRacun] = await baza
      .insert(igraci)
      .values({
        vrsta: 'registriran',
        upravljac: 'covjek',
        nadimak: `Gc${randomUUID().slice(0, 8)}`,
        email: `${PREFIKS_EMAILA}-existing-${randomUUID().slice(0, 6)}@example.com`,
        lozinkaHash: await argonHash('lozinka123'),
        emailPotvrdjen: true,
      })
      .returning({ id: igraci.id, email: igraci.email });
    if (!postojeciRacun?.email) throw new Error('Testni račun nije stvoren.');
    cistaci.push(async () => {
      await baza.delete(igraci).where(eq(igraci.id, postojeciRacun.id));
    });

    const gostC = await stvoriGostaZaBinding();
    await expect(stvoriRegistracijuNaCekanju({
      preglednikToken: generirajOpaqueToken(PREFIKS_PREGLEDNIK),
      metoda: 'google',
      email: postojeciRacun.email,
      providerSubject: `sub-zauzet-${randomUUID()}`,
      emailPotvrdjen: true,
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gostC.sesijaId,
      inicijalniIgracId: gostC.igracId,
    })).rejects.toBeInstanceOf(EmailZauzetError);
  });

  it('email → Google → isti email zadržava cooldown bez sirovog emaila na opozvanom redu', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await stvoriGostaZaBinding();
    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const email = normalizirajEmail(
      `${PREFIKS_EMAILA}-cross-method-${randomUUID().slice(0, 6)}@example.com`,
    );
    const prvi = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'email',
      email,
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, prvi.red.id));
    });
    const google = await stvoriOAuthTransakciju({
      preglednikToken: preglednik,
      namjera: 'prijava',
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
      povratniPut: '/',
    });
    cistaci.push(async () => {
      await baza.delete(oauthTransakcije).where(eq(oauthTransakcije.id, google.red.id));
    });

    const [opozvan] = await baza
      .select({
        status: registracijeNaCekanju.status,
        email: registracijeNaCekanju.email,
        emailLimitHash: registracijeNaCekanju.emailLimitHash,
        lozinkaHash: registracijeNaCekanju.lozinkaHash,
        potvrdaEmailTokenHash: registracijeNaCekanju.potvrdaEmailTokenHash,
      })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.id, prvi.red.id));
    expect(opozvan).toMatchObject({
      status: 'opozvana',
      email: null,
      lozinkaHash: null,
      potvrdaEmailTokenHash: null,
    });
    expect(opozvan?.emailLimitHash).toMatch(/^[a-f0-9]{64}$/);

    await expect(stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'email',
      email,
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    })).rejects.toBeInstanceOf(ResendCooldownError);

    await baza
      .update(registracijeNaCekanju)
      .set({
        ponovnoSlanjeAt: new Date(Date.now() - 61_000),
        ponovnoSlanjeBroj: MAKS_PENDING_RESEND_BROJ,
      })
      .where(eq(registracijeNaCekanju.id, prvi.red.id));
    await expect(stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'email',
      email,
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    })).rejects.toBeInstanceOf(ResendLimitError);
  });

  it('trusted Google pending ne provjerava cooldown niti troši budget kada ne šalje email', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await stvoriGostaZaBinding();
    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const email = normalizirajEmail(
      `${PREFIKS_EMAILA}-google-trusted-${randomUUID().slice(0, 6)}@example.com`,
    );
    const emailPending = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'email',
      email,
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, emailPending.red.id));
    });

    const googlePending = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'google',
      email,
      providerSubject: `sub-trusted-${randomUUID()}`,
      emailPotvrdjen: true,
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, googlePending.red.id));
    });
    expect(googlePending.potvrdaEmailToken).toBeNull();
    expect(googlePending.red.ponovnoSlanjeAt).toBeNull();
    expect(googlePending.red.ponovnoSlanjeBroj).toBe(0);

    await expect(stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'email',
      email,
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    })).rejects.toBeInstanceOf(ResendCooldownError);

    const [opozvaniEmail] = await baza
      .select({
        status: registracijeNaCekanju.status,
        email: registracijeNaCekanju.email,
        emailLimitHash: registracijeNaCekanju.emailLimitHash,
      })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.id, emailPending.red.id));
    expect(opozvaniEmail).toMatchObject({
      status: 'opozvana',
      email: null,
    });
    expect(opozvaniEmail?.emailLimitHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('email A → email B → email A ne može zaobići globalni cooldown', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await stvoriGostaZaBinding();
    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const emailA = normalizirajEmail(
      `${PREFIKS_EMAILA}-restart-a-${randomUUID().slice(0, 6)}@example.com`,
    );
    const emailB = normalizirajEmail(
      `${PREFIKS_EMAILA}-restart-b-${randomUUID().slice(0, 6)}@example.com`,
    );
    const prvi = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'email',
      email: emailA,
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, prvi.red.id));
    });
    const drugi = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'email',
      email: emailB,
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, drugi.red.id));
    });

    await expect(stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'email',
      email: emailA,
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    })).rejects.toBeInstanceOf(ResendCooldownError);
  });

  it('cleanup briše HMAC email metapodatak opozvanog toka na apsolutnom isteku', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await stvoriGostaZaBinding();
    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const pending = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'email',
      email: normalizirajEmail(
        `${PREFIKS_EMAILA}-cleanup-limit-${randomUUID().slice(0, 6)}@example.com`,
      ),
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, pending.red.id));
    });
    const oauth = await stvoriOAuthTransakciju({
      preglednikToken: preglednik,
      namjera: 'prijava',
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
      povratniPut: '/',
    });
    cistaci.push(async () => {
      await baza.delete(oauthTransakcije).where(eq(oauthTransakcije.id, oauth.red.id));
    });
    await baza
      .update(registracijeNaCekanju)
      .set({ istice: new Date(Date.now() - 1000) })
      .where(eq(registracijeNaCekanju.id, pending.red.id));

    const ocisceno = await ocistiIstekleAuthZapise();
    expect(ocisceno.pendingOznaceno).toBeGreaterThanOrEqual(1);
    const [red] = await baza
      .select({ emailLimitHash: registracijeNaCekanju.emailLimitHash })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.id, pending.red.id));
    expect(red?.emailLimitHash).toBeNull();
  });

  it('rotirajPotvrduEmaila je atomski i ne produžuje expiry', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await stvoriGostaZaBinding();
    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const { red } = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'email',
      email: normalizirajEmail(`${PREFIKS_EMAILA}-resend-${randomUUID().slice(0, 6)}@example.com`),
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, red.id));
    });
    const isticePrije = red.istice.getTime();

    expect(await rotirajPotvrduEmaila(red.id, generirajOpaqueToken(PREFIKS_PREGLEDNIK))).toBeNull();

    // Prvo slanje pali cooldown — testno pomakni ispod praga.
    await baza
      .update(registracijeNaCekanju)
      .set({ ponovnoSlanjeAt: new Date(Date.now() - 61_000) })
      .where(eq(registracijeNaCekanju.id, red.id));

    const ok = await rotirajPotvrduEmaila(red.id, preglednik);
    expect(ok?.red.ponovnoSlanjeBroj).toBe(2);
    expect(ok?.red.istice.getTime()).toBe(isticePrije);
    expect(ok?.potvrdaEmailToken).toMatch(/^pending\./);
  });

  it('Google pending s vanjskim emailom koristi isti confirm/resend lifecycle', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await stvoriGostaZaBinding();
    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const stvoreno = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'google',
      email: normalizirajEmail(`${PREFIKS_EMAILA}-google-external-${randomUUID().slice(0, 6)}@example.net`),
      providerSubject: `sub-external-${randomUUID()}`,
      emailPotvrdjen: false,
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, stvoreno.red.id));
    });
    expect(stvoreno.potvrdaEmailToken).toMatch(/^pending\./);

    await baza
      .update(registracijeNaCekanju)
      .set({ ponovnoSlanjeAt: new Date(Date.now() - 61_000) })
      .where(eq(registracijeNaCekanju.id, stvoreno.red.id));
    const resend = await pripremiPonovnoSlanjeEmailPotvrde({
      pendingToken: stvoreno.token,
      preglednikToken: preglednik,
      ocekivanaRegistracijaId: stvoreno.red.id,
    });
    expect(resend.stanje).toBe('spremno');
    if (resend.stanje !== 'spremno') throw new Error('Google resend nije pripremljen.');

    const potvrda = await potvrdiEmailRegistracijeNaCekanju({
      pendingToken: stvoreno.token,
      preglednikToken: preglednik,
      potvrdaEmailToken: resend.potvrdaEmailToken,
    });
    expect(potvrda?.novoPotvrden).toBe(true);
    expect(potvrda?.red.emailPotvrdjen).toBe(true);
  });

  it('oauth + handoff: consume; binding nije_trazeno vs opozvano', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await stvoriGostaZaBinding();
    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);

    const oauth = await stvoriOAuthTransakciju({
      preglednikToken: preglednik,
      namjera: 'registracija',
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
      povratniPut: '/postavke',
    });
    cistaci.push(async () => {
      await baza.delete(oauthTransakcije).where(eq(oauthTransakcije.id, oauth.red.id));
    });

    const spremniOauth = barijera(2);
    const oauthIshodi = await Promise.all([
      baza.transaction(async (tx) => {
        await spremniOauth();
        return potrosiOAuthTransakciju({
          stateToken: oauth.stateToken,
          preglednikToken: preglednik,
          namjera: 'registracija',
          izvrsitelj: tx,
        });
      }),
      baza.transaction(async (tx) => {
        await spremniOauth();
        return potrosiOAuthTransakciju({
          stateToken: oauth.stateToken,
          preglednikToken: preglednik,
          namjera: 'registracija',
          izvrsitelj: tx,
        });
      }),
    ]);
    expect(oauthIshodi.filter((r) => r != null)).toHaveLength(1);

    const bezSesije = await stvoriAuthHandoff({
      preglednikToken: preglednik,
      tipIshoda: 'istekao_ili_neuspjesan',
      referencaVrsta: 'igrac',
      referencaId: gost.igracId,
    });
    cistaci.push(async () => {
      await baza.delete(autentikacijskiHandoff).where(eq(autentikacijskiHandoff.id, bezSesije.red.id));
    });
    expect(await revalidirajBindingHandoffa(bezSesije.red)).toEqual({ stanje: 'nije_trazeno' });

    const sBindingom = await stvoriAuthHandoff({
      preglednikToken: preglednik,
      tipIshoda: 'potrebno_dovrsavanje_registracije',
      referencaVrsta: 'registracija_na_cekanju',
      referencaId: randomUUID(),
      inicijalnaSesija: {
        vrsta: 'gost',
        sesijaId: gost.sesijaId,
        igracId: gost.igracId,
      },
    });
    cistaci.push(async () => {
      await baza.delete(autentikacijskiHandoff).where(eq(autentikacijskiHandoff.id, sBindingom.red.id));
    });
    expect(await revalidirajBindingHandoffa(sBindingom.red)).toMatchObject({
      stanje: 'valjan',
      sesijaId: gost.sesijaId,
    });

    await opozoviSesiju(gost.sesijaId);
    const [nakonOpoziva] = await baza
      .select()
      .from(autentikacijskiHandoff)
      .where(eq(autentikacijskiHandoff.id, sBindingom.red.id));
    expect(nakonOpoziva?.inicijalnaSesijaVrsta).toBe('gost');
    expect(nakonOpoziva?.inicijalnaSesijaId).toBe(gost.sesijaId);
    expect(await revalidirajBindingHandoffa(nakonOpoziva!)).toEqual({ stanje: 'nedostaje_ili_opozvano' });
    expect(await potrosiAuthHandoff({ token: sBindingom.token, preglednikToken: preglednik })).toBeTruthy();
  });

  it('novi start ostavlja samo jedan aktivni auth tok po pregledniku', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await stvoriGostaZaBinding();
    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const pending = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'email',
      email: normalizirajEmail(`${PREFIKS_EMAILA}-active-${randomUUID().slice(0, 6)}@example.com`),
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, pending.red.id));
    });

    const prviOauth = await stvoriOAuthTransakciju({
      preglednikToken: preglednik,
      namjera: 'prijava',
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
      povratniPut: '/',
    });
    cistaci.push(async () => {
      await baza.delete(oauthTransakcije).where(eq(oauthTransakcije.id, prviOauth.red.id));
    });
    const [pendingOpozvan] = await baza
      .select({ status: registracijeNaCekanju.status, email: registracijeNaCekanju.email })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.id, pending.red.id));
    expect(pendingOpozvan).toMatchObject({ status: 'opozvana', email: null });

    const drugiOauth = await stvoriOAuthTransakciju({
      preglednikToken: preglednik,
      namjera: 'registracija',
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
      povratniPut: '/',
    });
    cistaci.push(async () => {
      await baza.delete(oauthTransakcije).where(eq(oauthTransakcije.id, drugiOauth.red.id));
    });
    const [prviOpozvan] = await baza
      .select({ potrosenoAt: oauthTransakcije.potrosenoAt })
      .from(oauthTransakcije)
      .where(eq(oauthTransakcije.id, prviOauth.red.id));
    expect(prviOpozvan?.potrosenoAt).toBeInstanceOf(Date);

    const handoff = await stvoriAuthHandoff({
      preglednikToken: preglednik,
      tipIshoda: 'potrebno_povezivanje',
      referencaVrsta: 'igrac',
      referencaId: gost.igracId,
      googleLink: {
        providerSubject: `sub-active-${randomUUID()}`,
        email: 'active@example.com',
        authTimeAt: new Date(),
      },
      inicijalnaSesija: {
        vrsta: 'gost',
        sesijaId: gost.sesijaId,
        igracId: gost.igracId,
      },
    });
    cistaci.push(async () => {
      await baza.delete(autentikacijskiHandoff).where(eq(autentikacijskiHandoff.id, handoff.red.id));
    });

    const treciOauth = await stvoriOAuthTransakciju({
      preglednikToken: preglednik,
      namjera: 'prijava',
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
      povratniPut: '/',
    });
    cistaci.push(async () => {
      await baza.delete(oauthTransakcije).where(eq(oauthTransakcije.id, treciOauth.red.id));
    });
    const [handoffOpozvan] = await baza
      .select({
        potrosenoAt: autentikacijskiHandoff.potrosenoAt,
        googleProviderSubject: autentikacijskiHandoff.googleProviderSubject,
      })
      .from(autentikacijskiHandoff)
      .where(eq(autentikacijskiHandoff.id, handoff.red.id));
    expect(handoffOpozvan?.potrosenoAt).toBeInstanceOf(Date);
    expect(handoffOpozvan?.googleProviderSubject).toBeNull();
  });

  it('dva preglednika mogu zamijeniti aktivne emailove A↔B bez deadlocka', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gostA = await stvoriGostaZaBinding();
    const gostB = await stvoriGostaZaBinding();
    const preglednikA = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const preglednikB = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const emailA = normalizirajEmail(
      `${PREFIKS_EMAILA}-swap-a-${randomUUID().slice(0, 6)}@example.com`,
    );
    const emailB = normalizirajEmail(
      `${PREFIKS_EMAILA}-swap-b-${randomUUID().slice(0, 6)}@example.com`,
    );
    const prviA = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednikA,
      metoda: 'email',
      email: emailA,
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gostA.sesijaId,
      inicijalniIgracId: gostA.igracId,
    });
    const prviB = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednikB,
      metoda: 'email',
      email: emailB,
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gostB.sesijaId,
      inicijalniIgracId: gostB.igracId,
    });
    cistaci.push(async () => {
      await baza
        .delete(registracijeNaCekanju)
        .where(inArray(registracijeNaCekanju.id, [prviA.red.id, prviB.red.id]));
    });
    await baza
      .update(registracijeNaCekanju)
      .set({ ponovnoSlanjeAt: new Date(Date.now() - 61_000) })
      .where(inArray(registracijeNaCekanju.id, [prviA.red.id, prviB.red.id]));

    const kreni = barijera(2);
    const ishodi = await Promise.allSettled([
      stvoriRegistracijuNaCekanju({
        preglednikToken: preglednikA,
        metoda: 'email',
        email: emailB,
        lozinkaHash: await argonHash('lozinka456'),
        inicijalnaSesijaVrsta: 'gost',
        inicijalnaSesijaId: gostA.sesijaId,
        inicijalniIgracId: gostA.igracId,
      }, undefined, {
        prijeZakljucavanjaEmailova: kreni,
      }),
      stvoriRegistracijuNaCekanju({
        preglednikToken: preglednikB,
        metoda: 'email',
        email: emailA,
        lozinkaHash: await argonHash('lozinka789'),
        inicijalnaSesijaVrsta: 'gost',
        inicijalnaSesijaId: gostB.sesijaId,
        inicijalniIgracId: gostB.igracId,
      }, undefined, {
        prijeZakljucavanjaEmailova: kreni,
      }),
    ]);
    expect(ishodi.every((ishod) => ishod.status === 'fulfilled')).toBe(true);
    const noviA = ishodi[0].status === 'fulfilled' ? ishodi[0].value.red.id : null;
    const noviB = ishodi[1].status === 'fulfilled' ? ishodi[1].value.red.id : null;
    if (!noviA || !noviB) throw new Error('Zamjena pending emailova nije završila.');
    cistaci.push(async () => {
      await baza
        .delete(registracijeNaCekanju)
        .where(inArray(registracijeNaCekanju.id, [noviA, noviB]));
    });

    const aktivni = await baza
      .select({
        preglednikHash: registracijeNaCekanju.preglednikHash,
        email: registracijeNaCekanju.email,
      })
      .from(registracijeNaCekanju)
      .where(
        and(
          eq(registracijeNaCekanju.status, 'aktivna'),
          inArray(registracijeNaCekanju.email, [emailA, emailB]),
        ),
      );
    expect(aktivni).toHaveLength(2);
    expect(new Set(aktivni.map((red) => red.email))).toEqual(new Set([emailA, emailB]));
    expect(new Set(aktivni.map((red) => red.preglednikHash))).toEqual(
      new Set([
        hashirajOpaqueToken(preglednikA),
        hashirajOpaqueToken(preglednikB),
      ]),
    );
  });

  it('zastarjeli SELECT opoziva ne reaktivira pending koji je istodobno potrošen', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await stvoriGostaZaBinding();
    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const pending = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'email',
      email: normalizirajEmail(
        `${PREFIKS_EMAILA}-stale-revoke-${randomUUID().slice(0, 6)}@example.com`,
      ),
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
      emailPotvrdjen: true,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, pending.red.id));
    });
    const procitao = stvoriKontrolnaVrata();
    const nastavi = stvoriKontrolnaVrata();
    const opoziv = opozoviRegistracijuNaCekanju(
      pending.red.id,
      undefined,
      {
        nakonPregleda: async () => {
          procitao.otvori();
          await nastavi.spremnost;
        },
      },
    );
    await procitao.spremnost;
    const potroseno = await potrosiRegistracijuNaCekanju({
      token: pending.token,
      preglednikToken: preglednik,
    });
    expect(potroseno?.status).toBe('potrosena');
    nastavi.otvori();
    expect(await opoziv).toBeNull();

    const [konacni] = await baza
      .select({
        status: registracijeNaCekanju.status,
        email: registracijeNaCekanju.email,
        providerSubject: registracijeNaCekanju.providerSubject,
      })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.id, pending.red.id));
    expect(konacni).toEqual({
      status: 'potrosena',
      email: null,
      providerSubject: null,
    });
  });

  it('pending timestamp se računa nakon stjecanja svih lockova', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await stvoriGostaZaBinding();
    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    let oznaciLock!: () => void;
    let otpustiLock!: () => void;
    const lockZauzet = new Promise<void>((resolve) => {
      oznaciLock = resolve;
    });
    const mozeNastaviti = new Promise<void>((resolve) => {
      otpustiLock = resolve;
    });

    const pendingPromise = stvoriRegistracijuNaCekanju(
      {
        preglednikToken: preglednik,
        metoda: 'google',
        email: normalizirajEmail(`${PREFIKS_EMAILA}-vrijeme-${randomUUID().slice(0, 6)}@example.com`),
        providerSubject: `sub-vrijeme-${randomUUID()}`,
        emailPotvrdjen: true,
        inicijalnaSesijaVrsta: 'gost',
        inicijalnaSesijaId: gost.sesijaId,
        inicijalniIgracId: gost.igracId,
      },
      undefined,
      {
        nakonZakljucavanja: async () => {
          oznaciLock();
          await mozeNastaviti;
        },
      },
    );

    await lockZauzet;
    const najranijeStvoren = Date.now();
    otpustiLock();
    const pending = await pendingPromise;
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, pending.red.id));
    });
    expect(pending.red.stvoren.getTime()).toBeGreaterThanOrEqual(najranijeStvoren);
    expect(pending.red.istice.getTime() - pending.red.stvoren.getTime()).toBe(24 * 60 * 60 * 1000);
  });

  it('revalidacija odbija soft-delete; nestanak sesije na pendingu', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await stvoriGostaZaBinding();
    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const { red, token } = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'google',
      providerSubject: `sub-rev-${randomUUID()}`,
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, red.id));
    });

    expect(await revalidirajInicijalnuSesiju(red)).toMatchObject({
      vrsta: 'gost',
      sesijaId: gost.sesijaId,
    });
    expect(await razrijesiInicijalnuSesiju(red)).toMatchObject({ stanje: 'valjan' });

    await baza.update(igraci).set({ obrisanAt: new Date() }).where(eq(igraci.id, gost.igracId));
    expect(await revalidirajInicijalnuSesiju(red)).toBeNull();
    await baza.update(igraci).set({ obrisanAt: null }).where(eq(igraci.id, gost.igracId));

    await opozoviSesiju(gost.sesijaId);
    expect(await revalidirajInicijalnuSesiju(red)).toBeNull();
    expect(await razrijesiInicijalnuSesiju({ ...red, inicijalnaSesijaVrsta: 'gost' })).toEqual({
      stanje: 'nedostaje_ili_opozvano',
    });

    const [nakon] = await baza.select().from(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, red.id));
    expect(nakon?.inicijalnaSesijaVrsta).toBe('gost');
    expect(token.startsWith('pending.')).toBe(true);
  });

  it('TX rollback ostavlja nepotrošen zapis; cleanup briše istekle oauth/handoff', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await stvoriGostaZaBinding();
    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const { red, token } = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'email',
      email: normalizirajEmail(`${PREFIKS_EMAILA}-tx-${randomUUID().slice(0, 6)}@example.com`),
      lozinkaHash: await argonHash('lozinka123'),
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, red.id));
    });

    try {
      await baza.transaction(async (tx) => {
        const potroseno = await potrosiRegistracijuNaCekanju({
          token,
          preglednikToken: preglednik,
          izvrsitelj: tx,
        });
        expect(potroseno?.potrosenoAt).toBeInstanceOf(Date);
        await tx.execute(sql.raw(`DO $$ BEGIN RAISE EXCEPTION 'rollback auth temelj'; END $$`));
      });
    } catch (greska) {
      expect(String(greska)).toMatch(/rollback auth temelj/);
    }

    const [nakon] = await baza.select().from(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, red.id));
    expect(nakon?.potrosenoAt).toBeNull();
    expect(nakon?.status).toBe('aktivna');
    expect(nakon?.lozinkaHash).toBeTruthy();

    const handoffIstekao = await stvoriAuthHandoff({
      preglednikToken: preglednik,
      tipIshoda: 'istekao_ili_neuspjesan',
      referencaVrsta: 'igrac',
      referencaId: gost.igracId,
    });
    await baza
      .update(autentikacijskiHandoff)
      .set({ istice: new Date(Date.now() - 1000) })
      .where(eq(autentikacijskiHandoff.id, handoffIstekao.red.id));

    const ciscenje = await ocistiIstekleAuthZapise();
    expect(ciscenje.handoffObrisano).toBeGreaterThanOrEqual(1);
  });

  it('globalni cleanup briše istekle sesije izvan izdavanja', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await stvoriGostaZaBinding();
    await baza
      .update(sesije)
      .set({ istek: new Date(Date.now() - 1000) })
      .where(eq(sesije.id, gost.sesijaId));

    const ciscenje = await ocistiIstekleAuthZapise();
    expect(ciscenje.sesijeObrisano).toBeGreaterThanOrEqual(1);
    expect(await dohvatiSesiju(gost.token)).toBeNull();
    const [obrisanaSesija] = await baza
      .select({ id: sesije.id })
      .from(sesije)
      .where(eq(sesije.id, gost.sesijaId));
    expect(obrisanaSesija).toBeUndefined();

    const aktivniGost = await stvoriGostaZaBinding();
    const [aktivnaSesija] = await baza
      .select({ id: sesije.id })
      .from(sesije)
      .where(eq(sesije.id, aktivniGost.sesijaId));
    expect(aktivnaSesija?.id).toBe(aktivniGost.sesijaId);
  });

  it('opaque tokeni ne prolaze dohvatiSesiju; lookup nakon „restarta” i dalje radi', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    expect(await dohvatiSesiju(generirajOpaqueToken(PREFIKS_PENDING))).toBeNull();
    expect(await dohvatiSesiju(generirajOpaqueToken(PREFIKS_OAUTH))).toBeNull();
    expect(await dohvatiSesiju(generirajOpaqueToken(PREFIKS_HANDOFF))).toBeNull();

    const gost = await stvoriGostaZaBinding();
    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const subject = `persist-${randomUUID()}`;
    const stvoreno = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'google',
      providerSubject: subject,
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, stvoreno.red.id));
    });

    const [ponovo] = await baza
      .select()
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.id, stvoreno.red.id));
    expect(ponovo?.providerSubject).toBe(subject);
    expect(ponovo?.tokenHash).toBe(hashirajOpaqueToken(stvoreno.token));
  });
});

describe('legacy registracija/prijava smoke', () => {
  let app: FastifyInstance;
  let adresa: string;
  const email = `${PREFIKS_EMAILA}-legacy@example.com`;
  const lozinka = 'lozinka123';
  const nadimak = `Leg${randomUUID().slice(0, 8)}`;

  beforeAll(async () => {
    ({ app } = await izgradiPosluzitelj());
    await app.listen({ port: 0, host: '127.0.0.1' });
    const podaci = app.server.address();
    const port = typeof podaci === 'object' && podaci ? podaci.port : 0;
    adresa = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await baza.delete(igraci).where(eq(igraci.email, email));
    await app.close();
  });

  it('registracija i prijava i dalje rade s kolačićem sesije', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email,
        lozinka,
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak,
      }),
    });
    expect(registracija.status).toBe(200);
    const regTijelo = (await registracija.json()) as { ok: boolean; sesijskiToken: string };
    expect(regTijelo.ok).toBe(true);
    expect(regTijelo.sesijskiToken).toMatch(/^sesija\./);

    const prijava = await fetch(`${adresa}/api/racuni/prijava`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: email.toUpperCase(), lozinka }),
    });
    expect(prijava.status).toBe(200);
    const prijavaTijelo = (await prijava.json()) as { ok: boolean; sesijskiToken: string };
    expect(prijavaTijelo.ok).toBe(true);
    expect(await dohvatiSesiju(prijavaTijelo.sesijskiToken)).toBeTruthy();
  });
});
