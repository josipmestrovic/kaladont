/**
 * Temelji višestruke autentikacije (C02 / migracija 0081).
 * U CI (GITHUB_ACTIONS / CI) tablice 0081 su obvezne — bez tihog skipa.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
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
  KonfliktVerificiranogPendinga,
  potrosiRegistracijuNaCekanju,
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
  });
});

describe('auth temelj (DB)', () => {
  let tabliceDostupne = false;

  beforeAll(async () => {
    try {
      await baza.execute(sql`select 1 from autentikacijski_identiteti limit 0`);
      await baza.execute(sql`select inicijalna_sesija_vrsta from autentikacijski_handoff limit 0`);
      tabliceDostupne = true;
    } catch (greska) {
      tabliceDostupne = false;
      if (CI_OBAVEZNE_TABLICE) {
        throw new Error(
          `Auth tablice 0081 obvezne u CI, a nisu dostupne: ${greska instanceof Error ? greska.message : String(greska)}`,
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
      povratniPut: '/auth/povrat',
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
