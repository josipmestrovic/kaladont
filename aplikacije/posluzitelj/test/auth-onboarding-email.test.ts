/**
 * C03 email onboarding — feature-gated rute.
 * U CI tablice 0081 moraju postojati (bez tihog skipa DB asercija).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { baza } from '../src/baza/klijent.js';
import { igraci, registracijeNaCekanju, sesije } from '../src/baza/shema.js';
import { izdajTokenPotvrdeEmaila } from '../src/racuni/tokeni.js';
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
      body: JSON.stringify({ email: 'x@example.com', lozinka: 'lozinka123' }),
    });
    expect(odg.status).toBe(404);
    process.env.EMAIL_ONBOARDING_OMOGUCEN = 'true';
  });

  it('pocetak → status (GET bez mutacije) → potvrda → dovrsi', async ({ skip }) => {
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
      body: JSON.stringify({ email, lozinka: 'lozinka123' }),
    });
    expect(pocetak.status).toBe(200);
    const pocetakTijelo = (await pocetak.json()) as { ok: boolean; status: string };
    expect(pocetakTijelo.ok).toBe(true);
    expect(pocetakTijelo.status).toBe('potrebna_potvrda_emaila');

    const kolacici = cookieMapa(pocetak);
    expect(kolacici.has('kaladont_auth_preglednik')).toBe(true);
    expect(kolacici.has('kaladont_auth_pending')).toBe(true);
    expect(kolacici.has('kaladont_sesija')).toBe(false);

    const [prijeStatusa] = await baza
      .select()
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.email, email.toLowerCase()));
    expect(prijeStatusa?.emailPotvrdjen).toBe(false);
    const potvrdaHashPrije = prijeStatusa?.potvrdaEmailTokenHash;

    const status1 = await fetch(`${adresa}/api/racuni/registracija/status`, {
      headers: { cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending') },
    });
    expect(status1.status).toBe(200);
    const statusTijelo = (await status1.json()) as {
      aktivan: boolean;
      emailPotvrdjen: boolean;
      smijeResendati: boolean;
    };
    expect(statusTijelo.aktivan).toBe(true);
    expect(statusTijelo.emailPotvrdjen).toBe(false);

    const [nakonStatusa] = await baza
      .select()
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.id, prijeStatusa!.id));
    expect(nakonStatusa?.potvrdaEmailTokenHash).toBe(potvrdaHashPrije);
    expect(nakonStatusa?.emailPotvrdjen).toBe(false);

    // Izvuci confirmation token rotacijom (testni bypass: direktan UPDATE ne — koristi poznati token iz DB nemoguć).
    // Umjesto toga: stvori potvrdu kroz rotiraj nije prvi put — prvi token je poslan mailom.
    // U testu dohvatimo hash i zamijenimo poznatim tokenom kroz potvrdi putanju sa servisom.
    const { generirajOpaqueToken, hashirajOpaqueToken, PREFIKS_PENDING } = await import(
      '../src/racuni/opaque-tokeni.js'
    );
    const potvrdaToken = generirajOpaqueToken(PREFIKS_PENDING);
    await baza
      .update(registracijeNaCekanju)
      .set({ potvrdaEmailTokenHash: hashirajOpaqueToken(potvrdaToken) })
      .where(eq(registracijeNaCekanju.id, prijeStatusa!.id));

    const potvrdaKriviBrowser = await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: 'kaladont_auth_preglednik=preglednik.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa; kaladont_auth_pending=pending.bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      },
      body: JSON.stringify({ token: potvrdaToken }),
    });
    expect(potvrdaKriviBrowser.status).toBe(400);

    const potvrda = await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ token: potvrdaToken }),
    });
    expect(potvrda.status).toBe(200);
    expect((await potvrda.json()).emailPotvrdjen).toBe(true);

    const replay = await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({ token: potvrdaToken }),
    });
    expect(replay.status).toBe(400);

    const dovrsi = await fetch(`${adresa}/api/racuni/registracija/dovrsi`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({
        nadimak,
        potvrdaDob16: true,
        prihvacamUvjete: true,
      }),
    });
    expect(dovrsi.status).toBe(200);
    const dovrsiTijelo = (await dovrsi.json()) as {
      ok: boolean;
      igracId: string;
      sesijskiToken: string;
      emailPotvrdjen: boolean;
    };
    expect(dovrsiTijelo.ok).toBe(true);
    expect(dovrsiTijelo.igracId).toBe(gost.igracId);
    expect(dovrsiTijelo.sesijskiToken).toMatch(/^sesija\./);
    expect(dovrsiTijelo.emailPotvrdjen).toBe(true);

    const [igrac] = await baza.select().from(igraci).where(eq(igraci.id, gost.igracId));
    expect(igrac?.vrsta).toBe('registriran');
    expect(igrac?.email).toBe(email.toLowerCase());
    expect(igrac?.emailPotvrdjen).toBe(true);
    expect(igrac?.lozinkaHash).toBeTruthy();

    const [pending] = await baza
      .select()
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.id, prijeStatusa!.id));
    expect(pending?.status).toBe('potrosena');
    expect(pending?.email).toBeNull();
    expect(pending?.lozinkaHash).toBeNull();

    await baza.delete(sesije).where(eq(sesije.igracId, gost.igracId));
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
    await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, prijeStatusa!.id));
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
      body: JSON.stringify({ email, lozinka: 'lozinka123' }),
    });
    const kolacici = cookieMapa(pocetak);
    const [pending] = await baza
      .select()
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.email, email.toLowerCase()));

    await baza
      .update(registracijeNaCekanju)
      .set({ emailPotvrdjen: true, potvrdaEmailTokenHash: null })
      .where(eq(registracijeNaCekanju.id, pending!.id));

    const dovrsi = await fetch(`${adresa}/api/racuni/registracija/dovrsi`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik', 'kaladont_auth_pending'),
      },
      body: JSON.stringify({
        nadimak: zauzeti,
        potvrdaDob16: true,
        prihvacamUvjete: true,
      }),
    });
    expect(dovrsi.status).toBe(409);
    const [jos] = await baza.select().from(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, pending!.id));
    expect(jos?.status).toBe('aktivna');
    expect(jos?.email).toBe(email.toLowerCase());
    expect(jos?.lozinkaHash).toBeTruthy();
    expect(jos?.emailPotvrdjen).toBe(true);

    await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.id, pending!.id));
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
    await baza.delete(igraci).where(eq(igraci.id, drugi!.id));
  });

  it('legacy potvrdi-email HMAC i registracija i dalje rade uz flag on', async () => {
    const email = `${PREFIKS}-leg-${randomUUID().slice(0, 6)}@example.com`;
    const nadimak = `Lg${randomUUID().slice(0, 8)}`;
    const reg = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email,
        lozinka: 'lozinka123',
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak,
      }),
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
    await baza.delete(igraci).where(eq(igraci.id, tijelo.igracId));
  });
});
