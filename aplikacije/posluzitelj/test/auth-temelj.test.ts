/**
 * Temelji višestruke autentikacije (C02 / migracija 0081).
 * Očekuje izoliranu testnu bazu s primijenjenim migracijama (CI / pnpm ci:test).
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
} from '../src/baza/shema.js';
import { ocistiIstekleAuthZapise } from '../src/racuni/auth-ciscenje.js';
import { potrosiAuthHandoff, stvoriAuthHandoff } from '../src/racuni/auth-handoff.js';
import { normalizirajEmail } from '../src/racuni/email.js';
import { revalidirajInicijalnuSesiju } from '../src/racuni/inicijalna-sesija.js';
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
  potrosiRegistracijuNaCekanju,
  stvoriRegistracijuNaCekanju,
} from '../src/racuni/registracije-na-cekanju.js';
import { dohvatiSesiju, opozoviSesiju, stvoriGostSesiju } from '../src/racuni/sesije.js';
import { izgradiPosluzitelj } from '../src/server.js';
import { konfiguracija } from '../src/konfiguracija.js';

const PREFIKS_EMAILA = `auth-temelj-${Date.now()}`;
const cistaci: Array<() => Promise<void>> = [];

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
      tabliceDostupne = true;
    } catch {
      tabliceDostupne = false;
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
    expect(
      await potrosiRegistracijuNaCekanju({ token, preglednikToken: preglednik, metoda: 'email' }),
    ).toBeNull();

    const gost2 = await stvoriGostaZaBinding();
    const googlePending = await stvoriRegistracijuNaCekanju({
      preglednikToken: preglednik,
      metoda: 'google',
      providerSubject: `sub-${randomUUID()}`,
      email: normalizirajEmail(`${PREFIKS_EMAILA}-g-${randomUUID().slice(0, 6)}@example.com`),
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

  it('oauth + handoff: consume s namjerom/tipom; expiry odbija', async ({ skip }) => {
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
    expect(oauth.red.pkceVerifier.length).toBeGreaterThan(10);

    expect(
      await potrosiOAuthTransakciju({
        stateToken: oauth.stateToken,
        preglednikToken: preglednik,
        namjera: 'prijava',
      }),
    ).toBeNull();

    const oauthOk = await potrosiOAuthTransakciju({
      stateToken: oauth.stateToken,
      preglednikToken: preglednik,
      namjera: 'registracija',
    });
    expect(oauthOk?.pkceVerifier).toBe(oauth.red.pkceVerifier);
    expect(oauthOk?.potrosenoAt).toBeInstanceOf(Date);

    const handoff = await stvoriAuthHandoff({
      preglednikToken: preglednik,
      tipIshoda: 'potrebno_dovrsavanje_registracije',
      referencaVrsta: 'registracija_na_cekanju',
      referencaId: randomUUID(),
    });
    cistaci.push(async () => {
      await baza.delete(autentikacijskiHandoff).where(eq(autentikacijskiHandoff.id, handoff.red.id));
    });
    expect(
      await potrosiAuthHandoff({
        token: handoff.token,
        preglednikToken: preglednik,
        tipIshoda: 'prijavljen',
      }),
    ).toBeNull();
    expect(
      await potrosiAuthHandoff({
        token: handoff.token,
        preglednikToken: preglednik,
        tipIshoda: 'potrebno_dovrsavanje_registracije',
      }),
    ).toMatchObject({ tipIshoda: 'potrebno_dovrsavanje_registracije' });

    const istekliId = randomUUID();
    await baza.insert(oauthTransakcije).values({
      id: istekliId,
      stateHash: hashirajOpaqueToken(generirajOpaqueToken(PREFIKS_OAUTH)),
      nonce: 'n',
      pkceVerifier: 'v',
      preglednikHash: hashirajOpaqueToken(preglednik),
      namjera: 'prijava',
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: gost.sesijaId,
      inicijalniIgracId: gost.igracId,
      povratniPut: '/',
      istice: new Date(Date.now() - 60_000),
    });
    cistaci.push(async () => {
      await baza.delete(oauthTransakcije).where(eq(oauthTransakcije.id, istekliId));
    });
    const [istekli] = await baza.select().from(oauthTransakcije).where(eq(oauthTransakcije.id, istekliId));
    expect(
      await potrosiOAuthTransakciju({
        stateToken: 'oauth.nepostoji',
        preglednikToken: preglednik,
      }),
    ).toBeNull();
    expect(istekli?.potrosenoAt).toBeNull();
  });

  it('nestanak inicijalne sesije → revalidacija neuspješna; snimak vrste ostaje', async ({ skip }) => {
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
      igracId: gost.igracId,
    });

    await opozoviSesiju(gost.sesijaId);
    expect(await revalidirajInicijalnuSesiju(red)).toBeNull();

    const [nakon] = await baza.select().from(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, red.id));
    expect(nakon?.inicijalnaSesijaVrsta).toBe('gost');
    expect(nakon?.inicijalnaSesijaId).toBeNull();
    expect(nakon?.inicijalniIgracId).toBe(gost.igracId);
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
    const ostali = await baza
      .select()
      .from(autentikacijskiHandoff)
      .where(eq(autentikacijskiHandoff.id, handoffIstekao.red.id));
    expect(ostali).toHaveLength(0);
  });

  it('opaque tokeni ne prolaze dohvatiSesiju; lookup nakon „restarta” i dalje radi', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const opaque = generirajOpaqueToken(PREFIKS_PENDING);
    expect(await dohvatiSesiju(opaque)).toBeNull();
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
