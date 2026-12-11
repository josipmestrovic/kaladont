/**
 * C03 email onboarding — feature-gated rute + konkurentnost / sigurnost.
 * U CI tablice 0081 moraju postojati (bez tihog skipa DB asercija).
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hash as argonHash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import { io as ioClient } from 'socket.io-client';
import { eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { baza } from '../src/baza/klijent.js';
import { igraci, registracijeNaCekanju, sesije } from '../src/baza/shema.js';
import {
  dohvatiTestneEmaile,
  izvuciTokenIzEmailPoveznice,
  ocistiTestniEmailUmasnik,
  postaviTestniEmailUmasnik,
} from '../src/email.js';
import { izdajTokenPotvrdeEmaila } from '../src/racuni/tokeni.js';
import { izdajSesiju, opozoviSesiju } from '../src/racuni/sesije.js';
import {
  generirajOpaqueToken,
  hashirajOpaqueToken,
  PREFIKS_PENDING,
  PREFIKS_PREGLEDNIK,
} from '../src/racuni/opaque-tokeni.js';
import { dovrsiEmailRegistraciju } from '../src/racuni/registracija-dovrsi.js';
import { maskirajEmailZaPrikaz } from '../src/racuni/registracija-onboarding-rute.js';
import { izgradiPosluzitelj } from '../src/server.js';

const CI = process.env.CI === 'true' || process.env.GITHUB_ACTIONS === 'true';
const PREFIKS = `onb-${Date.now()}`;

function cookieMapa(odgovor: Response): Map<string, string> {
  const mapa = new Map<string, string>();
  const setCookie = odgovor.headers.getSetCookie?.() ?? [];
  for (const red of setCookie) {
    const [par] = red.split(';');
    const i = par.indexOf('=');
    if (i > 0) mapa.set(par.slice(0, i), par.slice(i + 1));
  }
  return mapa;
}

function cookieHeader(mapa: Map<string, string>, ...imena: string[]): string {
  return imena
    .map((ime) => {
      const v = mapa.get(ime);
      return v ? `${ime}=${v}` : null;
    })
    .filter(Boolean)
    .join('; ');
}

function stvoriKontrolnaVrata() {
  let otvori!: () => void;
  const spremnost = new Promise<void>((resolve) => {
    otvori = resolve;
  });
  return { spremnost, otvori };
}

function zadnjiPotvrdaToken(): string {
  const poruke = dohvatiTestneEmaile();
  for (let i = poruke.length - 1; i >= 0; i -= 1) {
    const token = izvuciTokenIzEmailPoveznice(poruke[i]!.tekst);
    if (token) return token;
  }
  throw new Error('Nema confirmation tokena u testnom email umasniku');
}

async function stvoriLegacyRacunZaRollback(
  adresa: string,
  podaci: Record<string, unknown>,
): Promise<Response> {
  const prethodniFlag = process.env.EMAIL_ONBOARDING_OMOGUCEN;
  process.env.EMAIL_ONBOARDING_OMOGUCEN = 'false';
  try {
    return await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(podaci),
    });
  } finally {
    if (prethodniFlag === undefined) {
      delete process.env.EMAIL_ONBOARDING_OMOGUCEN;
    } else {
      process.env.EMAIL_ONBOARDING_OMOGUCEN = prethodniFlag;
    }
  }
}

describe('email onboarding C03', () => {
  let app: FastifyInstance;
  let adresa: string;
  let tabliceOk = false;
  const stariFlag = process.env.EMAIL_ONBOARDING_OMOGUCEN;

  beforeAll(async () => {
    try {
      await baza.execute(sql`select 1 from registracije_na_cekanju limit 0`);
      tabliceOk = true;
    } catch (greska) {
      if (CI) {
        throw new Error(
          `0081 tablice obvezne u CI: ${greska instanceof Error ? greska.message : String(greska)}`,
        );
      }
    }

    process.env.EMAIL_ONBOARDING_OMOGUCEN = 'true';
    ({ app } = await izgradiPosluzitelj());
    await app.listen({ port: 0, host: '127.0.0.1' });
    const podaci = app.server.address();
    const port = typeof podaci === 'object' && podaci ? podaci.port : 0;
    adresa = `http://127.0.0.1:${port}`;
  });

  beforeEach(() => {
    postaviTestniEmailUmasnik();
  });

  afterEach(() => {
    ocistiTestniEmailUmasnik();
  });

  afterAll(async () => {
    if (stariFlag === undefined) delete process.env.EMAIL_ONBOARDING_OMOGUCEN;
    else process.env.EMAIL_ONBOARDING_OMOGUCEN = stariFlag;
    await app.close();
  });

  it('flag off → 404', async () => {
    process.env.EMAIL_ONBOARDING_OMOGUCEN = 'false';
    const odg = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'x@example.com', potvrdaDob16: true, prihvacamUvjete: true }),
    });
    expect(odg.status).toBe(404);
    process.env.EMAIL_ONBOARDING_OMOGUCEN = 'true';
  });

  it('aktivni onboarding blokira legacy endpoint bez parsiranja podataka', async () => {
    const odgovor = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ legacy: true }),
    });
    expect(odgovor.status).toBe(409);
    expect(await odgovor.json()).toMatchObject({
      ok: false,
      kod: 'NOVI_TOK_REGISTRACIJE_POTREBAN',
    });
  });

  it('javno vraća samo capability flage i no-store zaglavlje', async () => {
    const odgovor = await fetch(`${adresa}/api/racuni/auth-konfiguracija`);
    expect(odgovor.status).toBe(200);
    expect(odgovor.headers.get('cache-control')).toBe('no-store');
    expect(await odgovor.json()).toEqual({
      ok: true,
      emailOnboardingOmogucen: true,
      googleAuthOmogucen: false,
      googleNovaRegistracijaOmogucena: false,
    });
  });

  it('maskira email za pending prikaz bez vraćanja pune adrese', () => {
    expect(maskirajEmailZaPrikaz('ime.prezime@example.com')).toBe('i***@e***.com');
    expect(maskirajEmailZaPrikaz('a@sub.example.hr')).toBe('a***@s***.hr');
  });

  it('potvrda oporavlja aktivni pending kad je pending cookie zastario', async ({ skip }) => {
    if (!tabliceOk) skip();
    const gostOdg = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdg.json()) as { token: string; igracId: string };
    const email = `${PREFIKS}-confirm-recovery-${randomUUID().slice(0, 6)}@example.com`;
    const pocetak = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    const kolacici = cookieMapa(pocetak);
    const potvrda = await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik'),
      },
      body: JSON.stringify({ token: zadnjiPotvrdaToken() }),
    });
    expect(potvrda.status).toBe(200);
    expect(cookieMapa(potvrda).has('kaladont_auth_pending')).toBe(true);

    await baza
      .delete(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    await baza.delete(sesije).where(eq(sesije.igracId, gost.igracId));
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
  });

  it('neuspjeli početni email briše pending start i vraća 503', async ({ skip }) => {
    if (!tabliceOk) skip();
    const gostOdg = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdg.json()) as { token: string; igracId: string };
    const email = `${PREFIKS}-start-fail-${randomUUID().slice(0, 6)}@example.com`;
    postaviTestniEmailUmasnik({
      prijeZapisa: async () => {
        throw new Error('Namjerni pad početnog slanja.');
      },
    });
    const pocetak = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    expect(pocetak.status).toBe(503);
    expect(await pocetak.json()).toMatchObject({ kod: 'EMAIL_NIJE_POSLAN' });
    expect(cookieMapa(pocetak).has('kaladont_auth_pending')).toBe(false);
    const retci = await baza
      .select({ id: registracijeNaCekanju.id })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    expect(retci).toHaveLength(0);

    await baza.delete(sesije).where(eq(sesije.igracId, gost.igracId));
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
  });

  it('gašenje novih registracija ne uništava već započeti pending', async ({ skip }) => {
    if (!tabliceOk) skip();
    const gostOdg = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdg.json()) as { token: string; igracId: string };
    const email = `${PREFIKS}-flag-pending-${randomUUID().slice(0, 6)}@example.com`;
    const pocetak = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    expect(pocetak.status).toBe(200);
    const pocetakTijelo = (await pocetak.json()) as { registracijaId: string };
    expect(pocetakTijelo.registracijaId).toMatch(
      /^[0-9a-f-]{36}$/,
    );
    const kolacici = cookieMapa(pocetak);
    process.env.EMAIL_ONBOARDING_OMOGUCEN = 'false';
    try {
      const status = await fetch(`${adresa}/api/racuni/registracija/status`, {
        headers: {
          cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
        },
      });
      expect(status.status).toBe(200);
      expect((await status.json()).aktivan).toBe(true);
      const resend = await fetch(`${adresa}/api/racuni/registracija/ponovno-poslati`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
        },
        body: JSON.stringify({ registracijaId: pocetakTijelo.registracijaId }),
      });
      expect(resend.status).toBe(429);
    } finally {
      process.env.EMAIL_ONBOARDING_OMOGUCEN = 'true';
    }

    await baza
      .delete(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    await baza.delete(sesije).where(eq(sesije.igracId, gost.igracId));
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
  });

  it('pocetak → status → potvrda (stvarni token) → dovrsi; replay i proizvoljan token padaju', async ({
    skip,
  }) => {
    if (!tabliceOk) skip();
    const email = `${PREFIKS}-${randomUUID().slice(0, 8)}@example.com`;
    const nadimak = `Onb${randomUUID().slice(0, 6)}`;

    const gostOdg = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    expect(gostOdg.status).toBe(200);
    const gost = (await gostOdg.json()) as { token: string; igracId: string };

    const pocetak = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    expect(pocetak.status).toBe(200);
    const pocetakTijelo = (await pocetak.json()) as { registracijaId: string };
    const kolacici = cookieMapa(pocetak);
    expect(kolacici.has('kaladont_auth_pending')).toBe(true);
    expect(kolacici.has('kaladont_sesija')).toBe(false);

    const potvrdaToken = zadnjiPotvrdaToken();
    expect(potvrdaToken.startsWith('pending.')).toBe(true);

    const [prijeStatusa] = await baza
      .select()
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.email, email.toLowerCase()));
    const hashPrije = prijeStatusa?.potvrdaEmailTokenHash;

    const status1 = await fetch(`${adresa}/api/racuni/registracija/status`, {
      headers: { cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending') },
    });
    expect(status1.status).toBe(200);
    const statusTijelo = (await status1.json()) as {
      registracijaId: string;
      emailPotvrdjen: boolean;
      maskiraniEmail: string;
    };
    expect(statusTijelo.registracijaId).toBe(pocetakTijelo.registracijaId);
    expect(statusTijelo.emailPotvrdjen).toBe(false);
    expect(statusTijelo.maskiraniEmail).not.toContain(email);
    expect(statusTijelo.maskiraniEmail).toMatch(/\*\*\*@.+\*\*\*/);
    const [nakonStatusa] = await baza
      .select()
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.id, prijeStatusa!.id));
    expect(nakonStatusa?.potvrdaEmailTokenHash).toBe(hashPrije);

    const stariResend = await fetch(`${adresa}/api/racuni/registracija/ponovno-poslati`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ registracijaId: randomUUID() }),
    });
    expect(stariResend.status).toBe(409);
    expect(await stariResend.json()).toMatchObject({ kod: 'PENDING_PROMIJENJEN' });

    const potvrdaKrivi = await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ token: 'pending.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' }),
    });
    expect(potvrdaKrivi.status).toBe(400);
    for (const [naziv, vrijednost] of cookieMapa(potvrdaKrivi)) {
      kolacici.set(naziv, vrijednost);
    }

    const potvrda = await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ token: potvrdaToken }),
    });
    expect(potvrda.status).toBe(200);
    for (const [naziv, vrijednost] of cookieMapa(potvrda)) {
      kolacici.set(naziv, vrijednost);
    }

    const replayIstog = await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ token: potvrdaToken }),
    });
    expect(replayIstog.status).toBe(200);
    for (const [naziv, vrijednost] of cookieMapa(replayIstog)) {
      kolacici.set(naziv, vrijednost);
    }
    expect((await replayIstog.json()).novoPotvrden).toBe(false);

    const proizvoljanNakon = await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ token: 'pending.BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB' }),
    });
    expect(proizvoljanNakon.status).toBe(400);
    for (const [naziv, vrijednost] of cookieMapa(proizvoljanNakon)) {
      kolacici.set(naziv, vrijednost);
    }

    const gostSocket = await new Promise<ReturnType<typeof ioClient>>((resolve, reject) => {
      const socket = ioClient(adresa, {
        auth: { token: gost.token },
        forceNew: true,
        reconnection: false,
      });
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
    });
    const staraVezaZatvorena = new Promise<void>((resolve) => {
      gostSocket.once('veza:zatvorena', () => resolve());
    });
    const [stariRacun] = await baza
      .insert(igraci)
      .values({
        vrsta: 'registriran',
        nadimak: `St${randomUUID().slice(0, 8)}`,
        email: `${PREFIKS}-stale-${randomUUID().slice(0, 8)}@example.com`,
        emailPotvrdjen: true,
      })
      .returning({ id: igraci.id });
    const zastarjelaSesija = await izdajSesiju(stariRacun!.id);
    await opozoviSesiju(zastarjelaSesija.sesijaId);
    const dovrsi = await fetch(`${adresa}/api/racuni/registracija/dovrsi`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        cookie: `${cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending')}; kaladont_sesija=${zastarjelaSesija.token}`,
      },
      body: JSON.stringify({ nadimak, lozinka: 'lozinka123' }),
    });
    expect(dovrsi.status).toBe(200);
    const dovrsiTijelo = (await dovrsi.json()) as { igracId: string; sesijskiToken: string };
    expect(dovrsiTijelo.igracId).toBe(gost.igracId);
    expect(dovrsiTijelo.sesijskiToken).toMatch(/^sesija\./);
    await staraVezaZatvorena;
    expect(gostSocket.connected).toBe(false);

    const [pending] = await baza
      .select()
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.id, prijeStatusa!.id));
    expect(pending?.status).toBe('potrosena');
    expect(pending?.email).toBeNull();
    expect(pending?.potvrdaEmailTokenHash).toBeNull();

    const potvrdaNakonFinisha = await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ token: potvrdaToken }),
    });
    expect(potvrdaNakonFinisha.status).toBe(400);

    await baza.delete(sesije).where(eq(sesije.igracId, gost.igracId));
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
    await baza.delete(igraci).where(eq(igraci.id, stariRacun!.id));
    await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, prijeStatusa!.id));
  });

  it('gost Bearer ne smije sakriti registrirani cookie pri finishu', async ({ skip }) => {
    if (!tabliceOk) skip();
    const email = `${PREFIKS}-bearer-${randomUUID().slice(0, 6)}@example.com`;
    const gostOdg = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdg.json()) as { token: string; igracId: string };
    const pocetak = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    const kolacici = cookieMapa(pocetak);
    await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ token: zadnjiPotvrdaToken() }),
    });

    const drugiEmail = `${PREFIKS}-ck-${randomUUID().slice(0, 6)}@example.com`;
    const reg = await stvoriLegacyRacunZaRollback(adresa, {
      email: drugiEmail,
      lozinka: 'lozinka123',
      potvrdaDob16: true,
      prihvacamUvjete: true,
      nadimak: `Ck${randomUUID().slice(0, 8)}`,
    });
    expect(reg.status).toBe(200);
    const drugi = (await reg.json()) as { igracId: string; sesijskiToken: string };

    const dovrsi = await fetch(`${adresa}/api/racuni/registracija/dovrsi`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        // Zaostali gost Bearer + registrirani cookie — cookie mora pobijediti.
        authorization: `Bearer ${gost.token}`,
        cookie: `${cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending')}; kaladont_sesija=${drugi.sesijskiToken}`,
      },
      body: JSON.stringify({
        nadimak: `Bx${randomUUID().slice(0, 8)}`,
        potvrdaDob16: true,
        prihvacamUvjete: true,
      }),
    });
    expect(dovrsi.status).toBe(409);
    expect((await dovrsi.json()).kod).toBe('IDENTITET_NEODGOVARA');
    const [gostRed] = await baza.select().from(igraci).where(eq(igraci.id, gost.igracId));
    expect(gostRed?.vrsta).toBe('gost');

    await baza.delete(sesije).where(eq(sesije.igracId, drugi.igracId));
    await baza.delete(igraci).where(eq(igraci.id, drugi.igracId));
    await baza.delete(sesije).where(eq(sesije.igracId, gost.igracId));
    await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.email, email.toLowerCase()));
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
  });

  it('finish nakon prijave na drugi račun → 409; ne prepisuje sesiju', async ({ skip }) => {
    if (!tabliceOk) skip();
    const email = `${PREFIKS}-id-${randomUUID().slice(0, 6)}@example.com`;
    const gostOdg = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdg.json()) as { token: string; igracId: string };
    const pocetak = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    const kolacici = cookieMapa(pocetak);
    const potvrdaToken = zadnjiPotvrdaToken();
    await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ token: potvrdaToken }),
    });

    const drugiEmail = `${PREFIKS}-drugi-${randomUUID().slice(0, 6)}@example.com`;
    const drugiNadimak = `Dr${randomUUID().slice(0, 8)}`;
    const reg = await stvoriLegacyRacunZaRollback(adresa, {
      email: drugiEmail,
      lozinka: 'lozinka123',
      potvrdaDob16: true,
      prihvacamUvjete: true,
      nadimak: drugiNadimak,
    });
    expect(reg.status).toBe(200);
    const drugi = (await reg.json()) as { igracId: string; sesijskiToken: string };

    const dovrsi = await fetch(`${adresa}/api/racuni/registracija/dovrsi`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${drugi.sesijskiToken}`,
        cookie: `${cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending')}; kaladont_sesija=${drugi.sesijskiToken}`,
      },
      body: JSON.stringify({
        nadimak: `Fx${randomUUID().slice(0, 8)}`,
        potvrdaDob16: true,
        prihvacamUvjete: true,
      }),
    });
    expect(dovrsi.status).toBe(409);
    expect((await dovrsi.json()).kod).toBe('IDENTITET_NEODGOVARA');

    const [gostRed] = await baza.select().from(igraci).where(eq(igraci.id, gost.igracId));
    expect(gostRed?.vrsta).toBe('gost');

    await baza.delete(sesije).where(eq(sesije.igracId, drugi.igracId));
    await baza.delete(igraci).where(eq(igraci.id, drugi.igracId));
    await baza.delete(sesije).where(eq(sesije.igracId, gost.igracId));
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
    await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.email, email.toLowerCase()));
  });

  it('finish vs opoziv gost sesije → 409; pending ostaje', async ({ skip }) => {
    if (!tabliceOk) skip();
    const email = `${PREFIKS}-opz-${randomUUID().slice(0, 6)}@example.com`;
    const gostOdg = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdg.json()) as { token: string; igracId: string; sesijaId: string };
    const pocetak = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    const kolacici = cookieMapa(pocetak);
    await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ token: zadnjiPotvrdaToken() }),
    });

    await opozoviSesiju(gost.sesijaId);

    const dovrsi = await fetch(`${adresa}/api/racuni/registracija/dovrsi`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({
        nadimak: `Op${randomUUID().slice(0, 8)}`,
        potvrdaDob16: true,
        prihvacamUvjete: true,
      }),
    });
    expect(dovrsi.status).toBe(409);

    const [pending] = await baza
      .select()
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.email, email.toLowerCase()));
    expect(pending?.status).toBe('aktivna');
    expect(pending?.emailPotvrdjen).toBe(true);

    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
    await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, pending!.id));
  });

  it('opoziv koji završi prvi sprječava finish bez djelomične konverzije', async ({ skip }) => {
    if (!tabliceOk) skip();
    const email = `${PREFIKS}-opoziv-prvi-${randomUUID().slice(0, 6)}@example.com`;
    const gostOdg = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdg.json()) as { token: string; igracId: string; sesijaId: string };
    const pocetak = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    const kolacici = cookieMapa(pocetak);
    await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ token: zadnjiPotvrdaToken() }),
    });

    const finishDosaoDoSesije = stvoriKontrolnaVrata();
    const pustiFinish = stvoriKontrolnaVrata();
    const finish = dovrsiEmailRegistraciju({
      pendingToken: kolacici.get('kaladont_auth_pending')!,
      preglednikToken: kolacici.get('kaladont_auth_preglednik')!,
      trenutniSesijskiToken: gost.token,
      nadimak: `Ov${randomUUID().slice(0, 8)}`,
      potvrdaDob16: true,
      prihvacamUvjete: true,
    }, {
      prijeZakljucavanjaSesije: async () => {
        finishDosaoDoSesije.otvori();
        await pustiFinish.spremnost;
      },
    });

    await finishDosaoDoSesije.spremnost;
    expect(await opozoviSesiju(gost.sesijaId)).toBe(true);
    pustiFinish.otvori();
    await expect(finish).rejects.toMatchObject({ kod: 'SESIJA_NEVALJANA' });

    const [gostNakon] = await baza.select().from(igraci).where(eq(igraci.id, gost.igracId));
    expect(gostNakon?.vrsta).toBe('gost');
    const [pendingNakon] = await baza
      .select()
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.email, email.toLowerCase()));
    expect(pendingNakon?.status).toBe('aktivna');
    expect(pendingNakon?.emailPotvrdjen).toBe(true);

    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
    await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, pendingNakon!.id));
  });

  it('finish koji zaključa prvi opoziva staru sesiju; naknadni logout je no-op', async ({ skip }) => {
    if (!tabliceOk) skip();
    const email = `${PREFIKS}-finish-prvi-${randomUUID().slice(0, 6)}@example.com`;
    const gostOdg = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdg.json()) as { token: string; igracId: string; sesijaId: string };
    const pocetak = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    const kolacici = cookieMapa(pocetak);
    await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ token: zadnjiPotvrdaToken() }),
    });

    const prijeCommita = stvoriKontrolnaVrata();
    const pustiCommit = stvoriKontrolnaVrata();
    const finish = dovrsiEmailRegistraciju({
      pendingToken: kolacici.get('kaladont_auth_pending')!,
      preglednikToken: kolacici.get('kaladont_auth_preglednik')!,
      trenutniSesijskiToken: gost.token,
      nadimak: `Fp${randomUUID().slice(0, 8)}`,
      lozinka: 'lozinka123',
    }, {
      prijeCommit: async () => {
        prijeCommita.otvori();
        await pustiCommit.spremnost;
      },
    });

    await prijeCommita.spremnost;
    const kasniOpoziv = opozoviSesiju(gost.sesijaId);
    pustiCommit.otvori();
    const dovrseno = await finish;
    expect(await kasniOpoziv).toBe(false);

    const [igracNakon] = await baza.select().from(igraci).where(eq(igraci.id, gost.igracId));
    expect(igracNakon?.vrsta).toBe('registriran');
    expect(dovrseno.sesija.sesijaId).not.toBe(gost.sesijaId);
    const sveSesije = await baza.select().from(sesije).where(eq(sesije.igracId, gost.igracId));
    expect(sveSesije.map((sesija) => sesija.id)).toEqual([dovrseno.sesija.sesijaId]);

    await baza.delete(sesije).where(eq(sesije.igracId, gost.igracId));
    await baza
      .delete(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
  });

  it('dovrsi s 409 nadimkom zadržava verificirani pending', async ({ skip }) => {
    if (!tabliceOk) skip();
    const email = `${PREFIKS}-nick-${randomUUID().slice(0, 6)}@example.com`;
    const zauzeti = `Zn${randomUUID().slice(0, 8)}`;
    const [drugi] = await baza
      .insert(igraci)
      .values({
        vrsta: 'registriran',
        upravljac: 'covjek',
        nadimak: zauzeti,
        email: `${PREFIKS}-zauzet-${randomUUID().slice(0, 6)}@example.com`,
        lozinkaHash: 'x',
        emailPotvrdjen: true,
      })
      .returning({ id: igraci.id });

    const gostOdg = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdg.json()) as { token: string; igracId: string };
    const pocetak = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    const kolacici = cookieMapa(pocetak);
    await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ token: zadnjiPotvrdaToken() }),
    });

    const dovrsi = await fetch(`${adresa}/api/racuni/registracija/dovrsi`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ nadimak: zauzeti, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    expect(dovrsi.status).toBe(409);
    const [jos] = await baza
      .select()
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.email, email.toLowerCase()));
    expect(jos?.status).toBe('aktivna');
    expect(jos?.emailPotvrdjen).toBe(true);
    expect(jos?.lozinkaHash).toBeNull();
    expect(jos?.potvrdaDob16).toBe(true);
    expect(jos?.uvjetiVerzija).toBeTruthy();
    expect(jos?.uvjetiPrihvaceniAt).toBeTruthy();

    await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, jos!.id));
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
    await baza.delete(igraci).where(eq(igraci.id, drugi!.id));
  });

  it('ponovljeni pocetak poštuje cooldown nakon prvog maila', async ({ skip }) => {
    if (!tabliceOk) skip();
    const email = `${PREFIKS}-cd-${randomUUID().slice(0, 6)}@example.com`;
    const gostOdg = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdg.json()) as { token: string; igracId: string };
    const prvi = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    expect(prvi.status).toBe(200);
    expect(dohvatiTestneEmaile().length).toBe(1);

    const drugi = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    expect(drugi.status).toBe(429);
    expect((await drugi.json()).kod).toBe('RESEND_COOLDOWN');
    expect(dohvatiTestneEmaile().length).toBe(1);

    await baza
      .delete(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    await baza.delete(sesije).where(eq(sesije.igracId, gost.igracId));
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
  });

  it('concurrentni start i resend koriste isti svježi pending snapshot', async ({ skip }) => {
    if (!tabliceOk) skip();
    const email = `${PREFIKS}-start-resend-${randomUUID().slice(0, 6)}@example.com`;
    const gostOdg = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdg.json()) as { token: string; igracId: string };
    const pocetak = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    const kolacici = cookieMapa(pocetak);
    const pocetakTijelo = (await pocetak.json()) as { registracijaId: string };
    const cookie = cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending');
    await baza
      .update(registracijeNaCekanju)
      .set({ ponovnoSlanjeAt: new Date(Date.now() - 61_000) })
      .where(eq(registracijeNaCekanju.email, email.toLowerCase()));
    postaviTestniEmailUmasnik();

    const [ponovniStart, resend] = await Promise.all([
      fetch(`${adresa}/api/racuni/registracija/pocetak`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${gost.token}`,
        },
        body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
      }),
      fetch(`${adresa}/api/racuni/registracija/ponovno-poslati`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie,
        },
        body: JSON.stringify({ registracijaId: pocetakTijelo.registracijaId }),
      }),
    ]);

    expect([ponovniStart.status, resend.status].filter((status) => status === 200)).toHaveLength(1);
    expect(dohvatiTestneEmaile()).toHaveLength(1);
    expect(
      [ponovniStart.status, resend.status].some(
        (status) => status === 400 || status === 409 || status === 429,
      ),
    ).toBe(true);

    await baza
      .delete(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    await baza.delete(sesije).where(eq(sesije.igracId, gost.igracId));
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
  });

  it('neuspjeli email vraća resend rezervaciju i ne zaključava pending', async ({ skip }) => {
    if (!tabliceOk) skip();
    const gostOdg = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdg.json()) as { token: string; igracId: string };
    const email = `${PREFIKS}-resend-fail-${randomUUID().slice(0, 6)}@example.com`;
    const pocetak = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    const kolacici = cookieMapa(pocetak);
    const pocetakTijelo = (await pocetak.json()) as { registracijaId: string };
    await baza
      .update(registracijeNaCekanju)
      .set({ ponovnoSlanjeAt: new Date(Date.now() - 61_000) })
      .where(eq(registracijeNaCekanju.id, pocetakTijelo.registracijaId));
    const [prije] = await baza
      .select()
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.id, pocetakTijelo.registracijaId));
    if (!prije) throw new Error('Pending prije neuspjelog resenda nije pronađen.');

    postaviTestniEmailUmasnik({
      prijeZapisa: async () => {
        throw new Error('Namjerni testni pad slanja.');
      },
    });
    const resend = await fetch(`${adresa}/api/racuni/registracija/ponovno-poslati`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ registracijaId: pocetakTijelo.registracijaId }),
    });
    expect(resend.status).toBe(503);
    expect(await resend.json()).toMatchObject({ kod: 'EMAIL_NIJE_POSLAN' });

    const [poslije] = await baza
      .select()
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.id, pocetakTijelo.registracijaId));
    expect(poslije).toMatchObject({
      potvrdaEmailTokenHash: prije.potvrdaEmailTokenHash,
      ponovnoSlanjeBroj: prije.ponovnoSlanjeBroj,
      ponovnoSlanjeAt: prije.ponovnoSlanjeAt,
    });

    await baza
      .delete(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.id, pocetakTijelo.registracijaId));
    await baza.delete(sesije).where(eq(sesije.igracId, gost.igracId));
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
  });

  it('zakašnjeli email start ne vraća cookieje opozvanog auth toka', async ({ skip }) => {
    if (!tabliceOk) skip();
    const gostOdg = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdg.json()) as { token: string; igracId: string };
    const seedEmail = `${PREFIKS}-stari-cookie-${randomUUID().slice(0, 6)}@example.com`;
    const seed = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ email: seedEmail, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    const preglednikKolacici = cookieMapa(seed);

    const stariEmail = `${PREFIKS}-kasni-${randomUUID().slice(0, 6)}@example.com`;
    const slanjeZapoceto = stvoriKontrolnaVrata();
    const nastaviSlanje = stvoriKontrolnaVrata();
    let prvoSlanje = true;
    postaviTestniEmailUmasnik({
      prijeZapisa: async () => {
        if (!prvoSlanje) return;
        prvoSlanje = false;
        slanjeZapoceto.otvori();
        await nastaviSlanje.spremnost;
      },
    });

    const stariStart = fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        cookie: cookieHeader(
          preglednikKolacici,
          'kaladont_auth_preglednik',
          'kaladont_auth_pending',
        ),
      },
      body: JSON.stringify({ email: stariEmail, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    await slanjeZapoceto.spremnost;
    const [stariPending] = await baza
      .select({ id: registracijeNaCekanju.id })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.email, stariEmail));
    if (!stariPending) throw new Error('Zastarjeli pending nije pronađen.');

    const noviEmail = `${PREFIKS}-novi-${randomUUID().slice(0, 6)}@example.com`;
    const noviStart = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        cookie: cookieHeader(
          preglednikKolacici,
          'kaladont_auth_preglednik',
          'kaladont_auth_pending',
        ),
      },
      body: JSON.stringify({ email: noviEmail, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    expect(noviStart.status).toBe(200);
    const noviStartTijelo = (await noviStart.json()) as { registracijaId: string };
    expect(cookieMapa(noviStart).has('kaladont_auth_pending')).toBe(true);

    nastaviSlanje.otvori();
    const stari = await stariStart;
    expect(stari.status).toBe(409);
    expect(await stari.json()).toMatchObject({ kod: 'AUTH_TOK_OPPOZVAN' });
    expect(cookieMapa(stari).has('kaladont_auth_preglednik')).toBe(false);
    expect(cookieMapa(stari).has('kaladont_auth_pending')).toBe(false);

    const obnovljeniStatus = await fetch(`${adresa}/api/racuni/registracija/status`, {
      headers: {
        cookie: cookieHeader(
          preglednikKolacici,
          'kaladont_auth_preglednik',
          'kaladont_auth_pending',
        ),
      },
    });
    expect(obnovljeniStatus.status).toBe(200);
    expect(await obnovljeniStatus.json()).toMatchObject({
      aktivan: true,
      registracijaId: noviStartTijelo.registracijaId,
    });
    expect(cookieMapa(obnovljeniStatus).has('kaladont_auth_pending')).toBe(true);

    const redovi = await baza
      .select({
        id: registracijeNaCekanju.id,
        email: registracijeNaCekanju.email,
        status: registracijeNaCekanju.status,
      })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    expect(redovi.find((red) => red.id === stariPending.id)?.status).toBe('opozvana');
    expect(redovi.find((red) => red.email === noviEmail)?.status).toBe('aktivna');

    await baza
      .delete(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    await baza.delete(sesije).where(eq(sesije.igracId, gost.igracId));
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
  });

  it('finish vs legacy registracija istog emaila — jedan pobjeđuje', async ({ skip }) => {
    if (!tabliceOk) skip();
    const email = `${PREFIKS}-race-${randomUUID().slice(0, 6)}@example.com`;
    const gostOdg = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdg.json()) as { token: string; igracId: string };
    const pocetak = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    const kolacici = cookieMapa(pocetak);
    await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ token: zadnjiPotvrdaToken() }),
    });

    const legacyNadimak = `Lg${randomUUID().slice(0, 8)}`;
    const finishNadimak = `Fn${randomUUID().slice(0, 8)}`;
    const [legacyOdg, finishOdg] = await Promise.all([
      fetch(`${adresa}/api/racuni/registracija`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email,
          lozinka: 'lozinka123',
          potvrdaDob16: true,
          prihvacamUvjete: true,
          nadimak: legacyNadimak,
        }),
      }),
      fetch(`${adresa}/api/racuni/registracija/dovrsi`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${gost.token}`,
          cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
        },
        body: JSON.stringify({
          nadimak: finishNadimak,
          lozinka: 'lozinka123',
        }),
      }),
    ]);

    const statusi = [legacyOdg.status, finishOdg.status].sort();
    expect(statusi).toContain(200);
    expect(statusi.some((s) => s === 409 || s === 400)).toBe(true);

    const [sEmailom] = await baza
      .select()
      .from(igraci)
      .where(eq(igraci.email, email.toLowerCase()));
    expect(sEmailom).toBeTruthy();

    await baza
      .delete(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    if (sEmailom) {
      await baza.delete(sesije).where(eq(sesije.igracId, sEmailom.id));
      await baza.delete(igraci).where(eq(igraci.id, sEmailom.id));
    }
    await baza.delete(sesije).where(eq(sesije.igracId, gost.igracId));
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
  });

  it('legacy HMAC potvrda postojećeg računa i dalje radi uz flag on', async () => {
    const email = `${PREFIKS}-leg-${randomUUID().slice(0, 6)}@example.com`;
    const nadimak = `Lg${randomUUID().slice(0, 8)}`;
    const reg = await stvoriLegacyRacunZaRollback(adresa, {
      email,
      lozinka: 'lozinka123',
      potvrdaDob16: true,
      prihvacamUvjete: true,
      nadimak,
    });
    expect(reg.status).toBe(200);
    const tijelo = (await reg.json()) as { igracId: string; sesijskiToken: string };
    const token = izdajTokenPotvrdeEmaila(tijelo.igracId, email.toLowerCase());
    const potvrda = await fetch(`${adresa}/api/racuni/potvrdi-email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    expect(potvrda.status).toBe(200);
    await baza.delete(sesije).where(eq(sesije.igracId, tijelo.igracId));
    await baza.delete(igraci).where(eq(igraci.id, tijelo.igracId));
  });

  it('0085 prima stari red s hashom i novi red s prihvatom, a finish starog ne rehashira', async ({ skip }) => {
    if (!tabliceOk) skip();
    const gostOdg = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdg.json()) as { token: string; igracId: string };
    const [sesija] = await baza
      .select({ id: sesije.id })
      .from(sesije)
      .where(eq(sesije.igracId, gost.igracId))
      .limit(1);
    if (!sesija) throw new Error('Nedostaje gostujuća sesija.');

    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const stariToken = generirajOpaqueToken(PREFIKS_PENDING);
    const noviToken = generirajOpaqueToken(PREFIKS_PENDING);
    const stariHash = await argonHash('lozinka123');
    const stariEmail = `${PREFIKS}-stari-hash-${randomUUID().slice(0, 6)}@example.com`;
    const noviEmail = `${PREFIKS}-novi-prihvat-${randomUUID().slice(0, 6)}@example.com`;
    const zajednicko = {
      preglednikHash: hashirajOpaqueToken(preglednik),
      metoda: 'email' as const,
      emailPotvrdjen: true,
      inicijalnaSesijaVrsta: 'gost' as const,
      inicijalnaSesijaId: sesija.id,
      inicijalniIgracId: gost.igracId,
      status: 'aktivna' as const,
      istice: new Date(Date.now() + 60 * 60 * 1000),
    };

    const [stari] = await baza
      .insert(registracijeNaCekanju)
      .values({
        ...zajednicko,
        tokenHash: hashirajOpaqueToken(stariToken),
        email: stariEmail,
        lozinkaHash: stariHash,
      })
      .returning({ id: registracijeNaCekanju.id });
    const [novi] = await baza
      .insert(registracijeNaCekanju)
      .values({
        ...zajednicko,
        tokenHash: hashirajOpaqueToken(noviToken),
        email: noviEmail,
        lozinkaHash: null,
        potvrdaDob16: true,
        uvjetiVerzija: 'test-0085',
        uvjetiPrihvaceniAt: new Date(),
      })
      .returning({ id: registracijeNaCekanju.id });
    expect(stari?.id).toBeTruthy();
    expect(novi?.id).toBeTruthy();

    const bezPrihvata = await baza
      .insert(registracijeNaCekanju)
      .values({
        ...zajednicko,
        tokenHash: hashirajOpaqueToken(generirajOpaqueToken(PREFIKS_PENDING)),
        email: `${PREFIKS}-bez-prihvata-${randomUUID().slice(0, 6)}@example.com`,
        lozinkaHash: null,
        potvrdaDob16: false,
      })
      .returning({ id: registracijeNaCekanju.id });
    expect(bezPrihvata[0]?.id).toBeTruthy();

    const kolacici = `kaladont_auth_preglednik=${preglednik}; kaladont_auth_pending=${stariToken}`;
    const status = await fetch(`${adresa}/api/racuni/registracija/status`, {
      headers: { cookie: kolacici },
    });
    expect(await status.json()).toMatchObject({
      aktivan: true,
      metoda: 'email',
      trebaLozinku: false,
      trebaUvjete: true,
    });

    const dovrsi = await fetch(`${adresa}/api/racuni/registracija/dovrsi`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        cookie: kolacici,
      },
      body: JSON.stringify({
        nadimak: `St${randomUUID().slice(0, 8)}`,
        potvrdaDob16: true,
        prihvacamUvjete: true,
      }),
    });
    expect(dovrsi.status).toBe(200);
    const [igrac] = await baza
      .select({ lozinkaHash: igraci.lozinkaHash })
      .from(igraci)
      .where(eq(igraci.id, gost.igracId));
    expect(igrac?.lozinkaHash).toBe(stariHash);

    await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    await baza.delete(sesije).where(eq(sesije.igracId, gost.igracId));
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
  });
});
