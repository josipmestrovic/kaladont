import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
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
import { konfiguracija } from '../src/konfiguracija.js';
import {
  poveziProviderIdentitet,
} from '../src/racuni/provider-identiteti.js';
import { stvoriGoogleOidcKlijent } from '../src/racuni/google-oidc.js';
import { hashirajOpaqueToken } from '../src/racuni/opaque-tokeni.js';
import { izdajSesiju, opozoviSesiju } from '../src/racuni/sesije.js';
import { izgradiPosluzitelj } from '../src/server.js';
import {
  stvoriMockGoogleOidc,
  type MockGoogleOidc,
} from './pomocnici/mock-google-oidc.js';

const CI = process.env.CI === 'true' || process.env.GITHUB_ACTIONS === 'true';

function cookieMapa(odgovor: Response): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const red of odgovor.headers.getSetCookie?.() ?? []) {
    const [par] = red.split(';');
    const znak = par.indexOf('=');
    if (znak > 0) mapa.set(par.slice(0, znak), par.slice(znak + 1));
  }
  return mapa;
}

function cookieHeader(mapa: Map<string, string>, ...imena: string[]): string {
  return imena
    .map((ime) => {
      const vrijednost = mapa.get(ime);
      return vrijednost ? `${ime}=${vrijednost}` : null;
    })
    .filter(Boolean)
    .join('; ');
}

describe('Google OIDC HTTP i handoff', () => {
  let app: FastifyInstance;
  let mock: MockGoogleOidc;
  let adresa: string;
  let tabliceDostupne = false;
  const origin = new URL(konfiguracija.JAVNA_ADRESA).origin;
  const cistaci: Array<() => Promise<void>> = [];

  beforeAll(async () => {
    try {
      await baza.execute(sql`select google_reauth_at from sesije limit 0`);
      await baza.execute(sql`select google_provider_subject from autentikacijski_handoff limit 0`);
      tabliceDostupne = true;
    } catch (greska) {
      if (CI) throw new Error(`0082 tablice obvezne u CI: ${String(greska)}`);
    }

    mock = await stvoriMockGoogleOidc();
    const oidcKlijent = await stvoriGoogleOidcKlijent({
      issuerUrl: new URL(mock.issuer),
      javnaAdresa: new URL(konfiguracija.JAVNA_ADRESA),
      clientId: mock.clientId,
      clientSecret: mock.clientSecret,
      dopustiHttpSamoZaTest: true,
      timeoutSekundi: 5,
    });
    ({ app } = await izgradiPosluzitelj({
      googleOidc: {
        omogucen: true,
        novaRegistracijaOmogucena: false,
        stvoriKlijent: async () => oidcKlijent,
      },
      authRateLimit: { omogucen: false },
    }));
    await app.listen({ port: 0, host: '127.0.0.1' });
    const podaci = app.server.address();
    const port = typeof podaci === 'object' && podaci ? podaci.port : 0;
    adresa = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await app.close();
    await mock.zatvori();
    for (const cisti of cistaci.reverse()) {
      await cisti().catch(() => undefined);
    }
  });

  async function stvoriPoznatiRacun(googlePovezan = true) {
    const [igrac] = await baza
      .insert(igraci)
      .values({
        vrsta: 'registriran',
        upravljac: 'covjek',
        nadimak: `Ga${randomUUID().slice(0, 9)}`,
        email: `google-${randomUUID().slice(0, 8)}@example.com`,
        lozinkaHash: 'hash-kojeg-ovaj-test-ne-koristi',
        emailPotvrdjen: true,
      })
      .returning({ id: igraci.id });
    if (!igrac) throw new Error('Nije stvoren Google testni račun.');
    const subject = `google-${randomUUID()}`;
    if (googlePovezan) await poveziProviderIdentitet(igrac.id, 'google', subject);
    cistaci.push(async () => {
      await baza.delete(oauthTransakcije).where(eq(oauthTransakcije.inicijalniIgracId, igrac.id));
      await baza.delete(autentikacijskiHandoff).where(eq(autentikacijskiHandoff.inicijalniIgracId, igrac.id));
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.inicijalniIgracId, igrac.id));
      await baza.delete(autentikacijskiIdentiteti).where(eq(autentikacijskiIdentiteti.igracId, igrac.id));
      await baza.delete(sesije).where(eq(sesije.igracId, igrac.id));
      await baza.delete(igraci).where(eq(igraci.id, igrac.id));
    });
    return { ...igrac, subject: googlePovezan ? subject : null };
  }

  async function gostSesija() {
    const odgovor = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await odgovor.json()) as { token: string; igracId: string; sesijaId: string };
    cistaci.push(async () => {
      await baza.delete(oauthTransakcije).where(eq(oauthTransakcije.inicijalniIgracId, gost.igracId));
      await baza.delete(autentikacijskiHandoff).where(eq(autentikacijskiHandoff.inicijalniIgracId, gost.igracId));
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
      await baza.delete(sesije).where(eq(sesije.igracId, gost.igracId));
      await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
    });
    return gost;
  }

  async function pokreniGoogle(
    gost: { token: string },
    kolacici?: Map<string, string>,
    namjera: 'prijava' | 'registracija' | 'povezivanje' = 'prijava',
  ) {
    const odgovor = await fetch(`${adresa}/api/racuni/google/pocetak`, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        ...(kolacici ? { cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik') } : {}),
      },
      body: JSON.stringify({ namjera, povratniPut: '/' }),
    });
    expect(odgovor.status).toBe(200);
    const tijelo = (await odgovor.json()) as { preusmjeriNa: string };
    return { autorizacija: new URL(tijelo.preusmjeriNa), kolacici: cookieMapa(odgovor) };
  }

  it('odbija cross-origin Google start', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await gostSesija();
    const odgovor = await fetch(`${adresa}/api/racuni/google/pocetak`, {
      method: 'POST',
      headers: {
        origin: 'https://napadac.example',
        'sec-fetch-site': 'cross-site',
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({ namjera: 'prijava', povratniPut: '/' }),
    });
    expect(odgovor.status).toBe(403);

    const formOdgovor = await fetch(`${adresa}/api/racuni/google/pocetak`, {
      method: 'POST',
      headers: {
        origin,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/x-www-form-urlencoded',
        authorization: `Bearer ${gost.token}`,
      },
      body: 'namjera=prijava&povratniPut=%2F',
    });
    expect(formOdgovor.status).toBe(415);
  });

  it('odbija eksterne i obično kodirane povratne putove', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await gostSesija();
    for (const povratniPut of [
      '//napadac.example',
      '/%2f%2fnapadac.example',
      '/%0d%0aLocation:%20https://napadac.example',
    ]) {
      const odgovor = await fetch(`${adresa}/api/racuni/google/pocetak`, {
        method: 'POST',
        headers: {
          origin,
          'content-type': 'application/json',
          authorization: `Bearer ${gost.token}`,
        },
        body: JSON.stringify({ namjera: 'prijava', povratniPut }),
      });
      expect(odgovor.status).toBe(400);
    }
  });

  it('poznati Google subject završava callback jednokratnim handoffom', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const poznati = await stvoriPoznatiRacun();
    const gost = await gostSesija();
    const pokrenuto = await pokreniGoogle(gost);
    if (!poznati.subject) throw new Error('Poznati račun nema Google subject.');
    mock.postaviClaimsZaSljedeciKod({ sub: poznati.subject });
    const code = mock.dodajKod(pokrenuto.autorizacija);

    const callback = new URL(
      `/api/racuni/google/callback?${new URLSearchParams({
        state: pokrenuto.autorizacija.searchParams.get('state') ?? '',
        code,
      })}`,
      adresa,
    );
    const callbackOdg = await fetch(callback, {
      redirect: 'manual',
      headers: {
        cookie: cookieHeader(pokrenuto.kolacici, 'kaladont_auth_preglednik'),
      },
    });
    expect(callbackOdg.status).toBe(303);
    expect(callbackOdg.headers.location).not.toContain('state=');
    expect(callbackOdg.headers.location).not.toContain('code=');
    expect(callbackOdg.headers.location).not.toContain('token=');
    const callbackKolacici = cookieMapa(callbackOdg);
    expect(callbackKolacici.has('kaladont_auth_handoff')).toBe(true);

    const handoff = await fetch(`${adresa}/api/racuni/auth/handoff`, {
      method: 'POST',
      headers: {
        origin,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        cookie: cookieHeader(
          new Map([...pokrenuto.kolacici, ...callbackKolacici]),
          'kaladont_auth_preglednik',
          'kaladont_auth_handoff',
        ),
      },
      body: '{}',
    });
    expect(handoff.status).toBe(200);
    const tijelo = (await handoff.json()) as {
      tip: string;
      sesijskiToken: string;
    };
    expect(tijelo.tip).toBe('prijavljen');
    expect(tijelo.sesijskiToken).toMatch(/^sesija\./);

    const replay = await fetch(`${adresa}/api/racuni/auth/handoff`, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        cookie: cookieHeader(
          new Map([...pokrenuto.kolacici, ...callbackKolacici]),
          'kaladont_auth_preglednik',
          'kaladont_auth_handoff',
        ),
      },
      body: '{}',
    });
    expect(replay.status).toBe(409);
  });

  it('paralelni callbacki izvode najviše jedan token exchange i stvaraju jedan handoff', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const poznati = await stvoriPoznatiRacun();
    const gost = await gostSesija();
    const pokrenuto = await pokreniGoogle(gost);
    if (!poznati.subject) throw new Error('Poznati račun nema Google subject.');
    mock.postaviClaimsZaSljedeciKod({ sub: poznati.subject });
    const code = mock.dodajKod(pokrenuto.autorizacija);
    const tokenPrije = mock.brojTokenZahtjeva();
    const callback = new URL(
      `/api/racuni/google/callback?${new URLSearchParams({
        state: pokrenuto.autorizacija.searchParams.get('state') ?? '',
        code,
      })}`,
      adresa,
    );
    const zaglavlja = {
      cookie: cookieHeader(pokrenuto.kolacici, 'kaladont_auth_preglednik'),
    };
    const odgovori = await Promise.all([
      fetch(callback, { redirect: 'manual', headers: zaglavlja }),
      fetch(callback, { redirect: 'manual', headers: zaglavlja }),
    ]);
    expect(odgovori.every((odgovor) => odgovor.status === 303)).toBe(true);
    expect(
      odgovori.filter((odgovor) => cookieMapa(odgovor).has('kaladont_auth_handoff')),
    ).toHaveLength(1);
    expect(mock.brojTokenZahtjeva() - tokenPrije).toBe(1);
  });

  it('novi start poništava stari callback dok je token exchange u tijeku', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await gostSesija();
    const prvi = await pokreniGoogle(gost);
    const code = mock.dodajKod(prvi.autorizacija);
    const tokenPrije = mock.brojTokenZahtjeva();
    const pauza = mock.zadrziSljedeciTokenZahtjev();
    const callback = new URL(
      `/api/racuni/google/callback?${new URLSearchParams({
        state: prvi.autorizacija.searchParams.get('state') ?? '',
        code,
      })}`,
      adresa,
    );
    const stariCallbackPromise = fetch(callback, {
      redirect: 'manual',
      headers: {
        cookie: cookieHeader(prvi.kolacici, 'kaladont_auth_preglednik'),
      },
    });
    await pauza.zapocet;

    const drugi = await pokreniGoogle(gost, prvi.kolacici)
      .finally(() => pauza.otpusti());
    const stariCallback = await stariCallbackPromise;

    expect(stariCallback.status).toBe(303);
    expect(cookieMapa(stariCallback).has('kaladont_auth_handoff')).toBe(false);
    expect(mock.brojTokenZahtjeva() - tokenPrije).toBe(1);
    const [stariState] = await baza
      .select({
        istice: oauthTransakcije.istice,
        potrosenoAt: oauthTransakcije.potrosenoAt,
      })
      .from(oauthTransakcije)
      .where(
        eq(
          oauthTransakcije.stateHash,
          hashirajOpaqueToken(prvi.autorizacija.searchParams.get('state') ?? ''),
        ),
      );
    expect(stariState?.potrosenoAt).toBeInstanceOf(Date);
    expect(stariState?.istice.getTime()).toBeLessThanOrEqual(Date.now());
    expect(drugi.autorizacija.searchParams.get('state')).not.toBe(
      prvi.autorizacija.searchParams.get('state'),
    );
  });

  it('neuspjeli exchange ne reaktivira state niti dopušta drugi poziv token endpointu', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await gostSesija();
    const pokrenuto = await pokreniGoogle(gost);
    const state = pokrenuto.autorizacija.searchParams.get('state') ?? '';
    const callback = new URL(
      `/api/racuni/google/callback?${new URLSearchParams({
        state,
        code: `nepoznat-${randomUUID()}`,
      })}`,
      adresa,
    );
    const zaglavlja = {
      cookie: cookieHeader(pokrenuto.kolacici, 'kaladont_auth_preglednik'),
    };
    const tokenPrije = mock.brojTokenZahtjeva();
    const prvi = await fetch(callback, { redirect: 'manual', headers: zaglavlja });
    const replay = await fetch(callback, { redirect: 'manual', headers: zaglavlja });

    expect(prvi.status).toBe(303);
    expect(replay.status).toBe(303);
    expect(cookieMapa(prvi).has('kaladont_auth_handoff')).toBe(true);
    expect(cookieMapa(replay).has('kaladont_auth_handoff')).toBe(false);
    expect(mock.brojTokenZahtjeva() - tokenPrije).toBe(1);
    const [stateRed] = await baza
      .select({ potrosenoAt: oauthTransakcije.potrosenoAt })
      .from(oauthTransakcije)
      .where(eq(oauthTransakcije.stateHash, hashirajOpaqueToken(state)));
    expect(stateRed?.potrosenoAt).toBeInstanceOf(Date);
  });

  it('opozvana početna sesija zaustavlja callback prije handoffa', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await gostSesija();
    const pokrenuto = await pokreniGoogle(gost);
    const code = mock.dodajKod(pokrenuto.autorizacija);
    expect(await opozoviSesiju(gost.sesijaId)).toBe(true);

    const callback = await fetch(
      new URL(
        `/api/racuni/google/callback?${new URLSearchParams({
          state: pokrenuto.autorizacija.searchParams.get('state') ?? '',
          code,
        })}`,
        adresa,
      ),
      {
        redirect: 'manual',
        headers: {
          cookie: cookieHeader(pokrenuto.kolacici, 'kaladont_auth_preglednik'),
        },
      },
    );
    expect(callback.status).toBe(303);
    expect(cookieMapa(callback).has('kaladont_auth_handoff')).toBe(false);
  });

  it('noviji Google start poništava zakašnjeli callback starog taba', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    await stvoriPoznatiRacun();
    const gost = await gostSesija();
    const prvi = await pokreniGoogle(gost);
    const drugi = await pokreniGoogle(gost, prvi.kolacici);
    const stariCode = mock.dodajKod(prvi.autorizacija);
    const tokenPrije = mock.brojTokenZahtjeva();

    const stariCallback = await fetch(
      new URL(
        `/api/racuni/google/callback?${new URLSearchParams({
          state: prvi.autorizacija.searchParams.get('state') ?? '',
          code: stariCode,
        })}`,
        adresa,
      ),
      {
        redirect: 'manual',
        headers: {
          cookie: cookieHeader(prvi.kolacici, 'kaladont_auth_preglednik'),
        },
      },
    );
    expect(stariCallback.status).toBe(303);
    expect(cookieMapa(stariCallback).has('kaladont_auth_handoff')).toBe(false);
    expect(mock.brojTokenZahtjeva() - tokenPrije).toBe(0);

    const [aktivanStari] = await baza
      .select({ id: oauthTransakcije.id })
      .from(oauthTransakcije)
      .where(
        and(
          eq(
            oauthTransakcije.stateHash,
            hashirajOpaqueToken(prvi.autorizacija.searchParams.get('state') ?? ''),
          ),
          isNull(oauthTransakcije.potrosenoAt),
        ),
      );
    expect(aktivanStari).toBeUndefined();

    expect(drugi.autorizacija.searchParams.get('state')).not.toBe(
      prvi.autorizacija.searchParams.get('state'),
    );
  });

  it('callback linking ne umeće provider identitet prije finalnog handoffa', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const racun = await stvoriPoznatiRacun(false);
    const session = await izdajSesiju(racun.id);
    const sessionKolacici = new Map([
      ['kaladont_sesija', session.token],
    ]);
    const pokrenuto = await pokreniGoogle(
      { token: session.token },
      sessionKolacici,
      'povezivanje',
    );
    const subject = `link-${randomUUID()}`;
    mock.postaviClaimsZaSljedeciKod({
      sub: subject,
      email: 'novi-google@example.com',
      auth_time: Math.floor(Date.now() / 1000),
    });
    const code = mock.dodajKod(pokrenuto.autorizacija);
    const callback = await fetch(
      new URL(
        `/api/racuni/google/callback?${new URLSearchParams({
          state: pokrenuto.autorizacija.searchParams.get('state') ?? '',
          code,
        })}`,
        adresa,
      ),
      {
        redirect: 'manual',
        headers: {
          cookie: cookieHeader(
            new Map([
              ...pokrenuto.kolacici,
              ['kaladont_sesija', session.token],
            ]),
            'kaladont_auth_preglednik',
            'kaladont_sesija',
          ),
        },
      },
    );
    const callbackKolacici = cookieMapa(callback);
    const [proof] = await baza
      .select({
        id: autentikacijskiHandoff.id,
        subject: autentikacijskiHandoff.googleProviderSubject,
        authTimeAt: autentikacijskiHandoff.googleAuthTimeAt,
      })
      .from(autentikacijskiHandoff)
      .where(eq(autentikacijskiHandoff.inicijalniIgracId, racun.id));
    if (!proof) throw new Error('Google linking proof nije stvoren.');
    expect(proof).toMatchObject({ subject });
    expect(proof?.authTimeAt).toBeInstanceOf(Date);
    const handoff = await fetch(`${adresa}/api/racuni/auth/handoff`, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        authorization: `Bearer ${session.token}`,
        cookie: cookieHeader(
          new Map([
            ...pokrenuto.kolacici,
            ...callbackKolacici,
            ['kaladont_sesija', session.token],
          ]),
          'kaladont_auth_preglednik',
          'kaladont_auth_handoff',
          'kaladont_sesija',
        ),
      },
      body: '{}',
    });
    expect(handoff.status).toBe(200);
    expect((await handoff.json()).tip).toBe('potrebno_povezivanje');

    const [identity] = await baza
      .select({ id: autentikacijskiIdentiteti.id })
      .from(autentikacijskiIdentiteti)
      .where(eq(autentikacijskiIdentiteti.providerSubject, subject));
    expect(identity).toBeUndefined();

    const [potroseniProof] = await baza
      .select({
        subject: autentikacijskiHandoff.googleProviderSubject,
        email: autentikacijskiHandoff.googleEmail,
        emailPotvrdjen: autentikacijskiHandoff.googleEmailPotvrdjen,
        authTimeAt: autentikacijskiHandoff.googleAuthTimeAt,
        potrosenoAt: autentikacijskiHandoff.potrosenoAt,
      })
      .from(autentikacijskiHandoff)
      .where(eq(autentikacijskiHandoff.id, proof.id));
    expect(potroseniProof).toEqual({
      subject: null,
      email: null,
      emailPotvrdjen: null,
      authTimeAt: null,
      potrosenoAt: expect.any(Date),
    });
  });
});
