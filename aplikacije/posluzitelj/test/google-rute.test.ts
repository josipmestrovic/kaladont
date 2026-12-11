import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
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
import { konfiguracija } from '../src/konfiguracija.js';
import {
  dohvatiTestneEmaile,
  izvuciTokenIzEmailPoveznice,
  ocistiTestniEmailUmasnik,
  postaviTestniEmailUmasnik,
} from '../src/email.js';
import {
  poveziProviderIdentitet,
} from '../src/racuni/provider-identiteti.js';
import {
  GoogleOidcGreska,
  stvoriGoogleOidcKlijent,
} from '../src/racuni/google-oidc.js';
import {
  dovrsiGoogleHandoff,
  obradiGoogleCallback,
} from '../src/racuni/google-auth.js';
import {
  generirajOpaqueToken,
  hashirajOpaqueToken,
  PREFIKS_PREGLEDNIK,
} from '../src/racuni/opaque-tokeni.js';
import {
  preuzmiOAuthTransakciju,
  stvoriOAuthTransakciju,
} from '../src/racuni/oauth-transakcije.js';
import {
  dohvatiSesiju,
  izdajSesiju,
  opozoviSesiju,
} from '../src/racuni/sesije.js';
import { izdajTokenResetaLozinke } from '../src/racuni/tokeni.js';
import { stvoriRegistracijuNaCekanju } from '../src/racuni/registracije-na-cekanju.js';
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
    if (znak <= 0) continue;
    const ime = par.slice(0, znak);
    const vrijednost = par.slice(znak + 1);
    const brise =
      vrijednost.length === 0
      || /(?:^|;\s*)Max-Age=0(?:;|$)/i.test(red);
    if (brise) mapa.delete(ime);
    else mapa.set(ime, vrijednost);
  }
  return mapa;
}

function sesijskiKolacicObrisan(odgovor: Response): boolean {
  return (odgovor.headers.getSetCookie?.() ?? []).some(
    (red) => red.startsWith('kaladont_sesija=') && /(?:^|;\s*)Max-Age=0(?:;|$)/i.test(red),
  );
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

function kontrolnaVrata() {
  let otvori!: () => void;
  const spremnost = new Promise<void>((resolve) => {
    otvori = resolve;
  });
  return { spremnost, otvori };
}

describe('Google OIDC HTTP i handoff', () => {
  let app: FastifyInstance;
  let mock: MockGoogleOidc;
  let adresa: string;
  let tabliceDostupne = false;
  let odbijSljedeciGoogleUrl = false;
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
        novaRegistracijaOmogucena: true,
        stvoriKlijent: async () => ({
          ...oidcKlijent,
          izgradiAutorizacijskiUrl: async (ulaz) => {
            if (odbijSljedeciGoogleUrl) {
              odbijSljedeciGoogleUrl = false;
              throw new GoogleOidcGreska('GOOGLE_TOKEN');
            }
            return oidcKlijent.izgradiAutorizacijskiUrl(ulaz);
          },
        }),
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

  beforeEach(() => {
    postaviTestniEmailUmasnik();
  });

  afterEach(() => {
    ocistiTestniEmailUmasnik();
  });

  async function stvoriPoznatiRacun(googlePovezan = true) {
    const email = `google-${randomUUID().slice(0, 8)}@example.com`;
    const [igrac] = await baza
      .insert(igraci)
      .values({
        vrsta: 'registriran',
        upravljac: 'covjek',
        nadimak: `Ga${randomUUID().slice(0, 9)}`,
        email,
        lozinkaHash: await argonHash('lozinka123'),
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
    return { ...igrac, email, subject: googlePovezan ? subject : null };
  }

  async function gostSesija() {
    const odgovor = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await odgovor.json()) as { token: string; igracId: string; sesijaId: string };
    cistaci.push(async () => {
      await baza.delete(oauthTransakcije).where(eq(oauthTransakcije.inicijalniIgracId, gost.igracId));
      await baza.delete(autentikacijskiHandoff).where(eq(autentikacijskiHandoff.inicijalniIgracId, gost.igracId));
      await baza.delete(registracijeNaCekanju).where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
      await baza.delete(autentikacijskiIdentiteti).where(eq(autentikacijskiIdentiteti.igracId, gost.igracId));
      await baza.delete(sesije).where(eq(sesije.igracId, gost.igracId));
      await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
    });
    return gost;
  }

  async function pokreniGoogle(
    gost: { token: string },
    kolacici?: Map<string, string>,
    namjera: 'prijava' | 'registracija' | 'povezivanje' = 'prijava',
    dodatno?: { potvrdaDob16?: boolean; prihvacamUvjete?: boolean },
  ) {
    const odgovor = await fetch(`${adresa}/api/racuni/google/pocetak`, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        ...(kolacici ? { cookie: cookieHeader(kolacici, 'kaladont_auth_preglednik') } : {}),
      },
      body: JSON.stringify({ namjera, povratniPut: '/', ...dodatno }),
    });
    expect(odgovor.status).toBe(200);
    const tijelo = (await odgovor.json()) as { preusmjeriNa: string };
    return { autorizacija: new URL(tijelo.preusmjeriNa), kolacici: cookieMapa(odgovor) };
  }

  async function izvrsiCallback(
    pokrenuto: Awaited<ReturnType<typeof pokreniGoogle>>,
    code: string,
  ) {
    const odgovor = await fetch(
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
    return { odgovor, kolacici: cookieMapa(odgovor) };
  }

  async function izvrsiHandoff(
    sesijskiToken: string,
    pokrenuto: Awaited<ReturnType<typeof pokreniGoogle>>,
    callbackKolacici: Map<string, string>,
    lozinka?: string,
  ) {
    const kolacici = new Map([
      ...pokrenuto.kolacici,
      ...callbackKolacici,
      ['kaladont_sesija', sesijskiToken],
    ]);
    return fetch(`${adresa}/api/racuni/auth/handoff`, {
      method: 'POST',
      headers: {
        origin,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        authorization: `Bearer ${sesijskiToken}`,
        cookie: cookieHeader(
          kolacici,
          'kaladont_auth_preglednik',
          'kaladont_auth_handoff',
          'kaladont_sesija',
        ),
      },
      body: JSON.stringify(lozinka ? { lozinka } : {}),
    });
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

  it('opoziv inicijalne sesije tijekom Google starta vraća kontrolirani 409', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await gostSesija();
    const dosao = kontrolnaVrata();
    const nastavi = kontrolnaVrata();
    const kontroliraniKlijent = await stvoriGoogleOidcKlijent({
      issuerUrl: new URL(mock.issuer),
      javnaAdresa: new URL(konfiguracija.JAVNA_ADRESA),
      clientId: mock.clientId,
      clientSecret: mock.clientSecret,
      dopustiHttpSamoZaTest: true,
      timeoutSekundi: 5,
    });
    const kontrolirani = await izgradiPosluzitelj({
      googleOidc: {
        omogucen: true,
        stvoriKlijent: async () => kontroliraniKlijent,
        kontrolneTocke: {
          prijeStvaranjaOAutha: async () => {
            dosao.otvori();
            await nastavi.spremnost;
          },
        },
      },
      authRateLimit: { omogucen: false },
    });
    try {
      const pocetak = kontrolirani.app.inject({
        method: 'POST',
        url: '/api/racuni/google/pocetak',
        headers: {
          origin,
          'content-type': 'application/json',
          authorization: `Bearer ${gost.token}`,
        },
        payload: { namjera: 'prijava', povratniPut: '/' },
      });
      await dosao.spremnost;
      expect(await opozoviSesiju(gost.sesijaId)).toBe(true);
      nastavi.otvori();

      const odgovor = await pocetak;
      expect(odgovor.statusCode).toBe(409);
      expect(odgovor.json()).toMatchObject({
        ok: false,
        kod: 'SESIJA_NEVALJANA',
      });
    } finally {
      nastavi.otvori();
      await kontrolirani.app.close();
    }
  });

  it('gost s tuđim registriranim kolačićem pokreće Google i nastavlja bez tog kolačića', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await gostSesija();
    const racun = await stvoriPoznatiRacun(false);
    const tudja = await izdajSesiju(racun.id);

    const odgovor = await fetch(`${adresa}/api/racuni/google/pocetak`, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        cookie: `kaladont_sesija=${tudja.token}`,
      },
      body: JSON.stringify({
        namjera: 'registracija',
        povratniPut: '/',
        potvrdaDob16: true,
        prihvacamUvjete: true,
      }),
    });
    expect(odgovor.status).toBe(200);
    expect(sesijskiKolacicObrisan(odgovor)).toBe(true);
    const tijelo = (await odgovor.json()) as { preusmjeriNa: string };
    const autorizacija = new URL(tijelo.preusmjeriNa);
    const [oauth] = await baza
      .select({
        inicijalniIgracId: oauthTransakcije.inicijalniIgracId,
        inicijalnaSesijaId: oauthTransakcije.inicijalnaSesijaId,
      })
      .from(oauthTransakcije)
      .where(eq(oauthTransakcije.inicijalniIgracId, gost.igracId));
    expect(oauth).toMatchObject({
      inicijalniIgracId: gost.igracId,
      inicijalnaSesijaId: gost.sesijaId,
    });
    expect(await dohvatiSesiju(tudja.token)).not.toBeNull();

    const kolacici = cookieMapa(odgovor);
    expect(kolacici.has('kaladont_sesija')).toBe(false);
    mock.postaviClaimsZaSljedeciKod({
      sub: `zaostali-${randomUUID()}`,
      email: `zaostali-${randomUUID().slice(0, 6)}@gmail.com`,
    });
    const callback = await izvrsiCallback(
      { autorizacija, kolacici },
      mock.dodajKod(autorizacija),
    );
    const handoff = await fetch(`${adresa}/api/racuni/auth/handoff`, {
      method: 'POST',
      headers: {
        origin,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        cookie: cookieHeader(
          new Map([...kolacici, ...callback.kolacici]),
          'kaladont_auth_preglednik',
          'kaladont_auth_handoff',
        ),
      },
      body: JSON.stringify({}),
    });
    expect(handoff.status).toBe(200);
    expect(await handoff.json()).toMatchObject({
      ok: true,
      tip: 'potrebno_dovrsavanje_registracije',
    });
  });

  it('handoff i dalje odbija tuđu sesiju uz inicijalni gost Bearer', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await gostSesija();
    const racun = await stvoriPoznatiRacun(false);
    const tudja = await izdajSesiju(racun.id);
    const pocetak = await fetch(`${adresa}/api/racuni/google/pocetak`, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        cookie: `kaladont_sesija=${tudja.token}`,
      },
      body: JSON.stringify({
        namjera: 'registracija',
        povratniPut: '/',
        potvrdaDob16: true,
        prihvacamUvjete: true,
      }),
    });
    expect(pocetak.status).toBe(200);
    const tijelo = (await pocetak.json()) as { preusmjeriNa: string };
    const pokrenuto = {
      autorizacija: new URL(tijelo.preusmjeriNa),
      kolacici: cookieMapa(pocetak),
    };
    mock.postaviClaimsZaSljedeciKod({
      sub: `tudji-${randomUUID()}`,
      email: `tudji-${randomUUID().slice(0, 6)}@gmail.com`,
    });
    const callback = await izvrsiCallback(
      pokrenuto,
      mock.dodajKod(pokrenuto.autorizacija),
    );
    const osnovniKolacici = cookieHeader(
      new Map([...pokrenuto.kolacici, ...callback.kolacici]),
      'kaladont_auth_preglednik',
      'kaladont_auth_handoff',
    );
    const handoff = await fetch(`${adresa}/api/racuni/auth/handoff`, {
      method: 'POST',
      headers: {
        origin,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        cookie: [osnovniKolacici, `kaladont_sesija=${tudja.token}`].filter(Boolean).join('; '),
      },
      body: JSON.stringify({}),
    });
    expect(handoff.status).toBe(409);
    expect(await handoff.json()).toMatchObject({
      ok: false,
      kod: 'HANDOFF_NEVALJAN',
    });
  });

  it('nepostojeći gost Bearer ne preuzima tuđi kolačić', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const racun = await stvoriPoznatiRacun(false);
    const tudja = await izdajSesiju(racun.id);
    const odgovor = await fetch(`${adresa}/api/racuni/google/pocetak`, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        authorization: `Bearer gost.${'a'.repeat(32)}`,
        cookie: `kaladont_sesija=${tudja.token}`,
      },
      body: JSON.stringify({
        namjera: 'registracija',
        povratniPut: '/',
        potvrdaDob16: true,
        prihvacamUvjete: true,
      }),
    });
    expect(odgovor.status).toBe(409);
    expect(await odgovor.json()).toMatchObject({
      ok: false,
      kod: 'SESIJA_ISTEKLA',
    });
    expect(sesijskiKolacicObrisan(odgovor)).toBe(false);
    expect(
      (await fetch(`${adresa}/api/profil`, {
        headers: { authorization: `Bearer ${tudja.token}` },
      })).status,
    ).toBe(200);
  });

  it('isti gost u Beareru i kolačiću i dalje pokreće Google', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await gostSesija();
    const odgovor = await fetch(`${adresa}/api/racuni/google/pocetak`, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        cookie: `kaladont_sesija=${gost.token}`,
      },
      body: JSON.stringify({
        namjera: 'registracija',
        povratniPut: '/',
        potvrdaDob16: true,
        prihvacamUvjete: true,
      }),
    });
    expect(odgovor.status).toBe(200);
    expect(sesijskiKolacicObrisan(odgovor)).toBe(false);
  });

  it('registrirani Bearer uz drugi registrirani kolačić i dalje traži odjavu', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const prvi = await stvoriPoznatiRacun(false);
    const drugi = await stvoriPoznatiRacun(false);
    const bearer = await izdajSesiju(prvi.id);
    const kolacic = await izdajSesiju(drugi.id);
    const odgovor = await fetch(`${adresa}/api/racuni/google/pocetak`, {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        authorization: `Bearer ${bearer.token}`,
        cookie: `kaladont_sesija=${kolacic.token}`,
      },
      body: JSON.stringify({
        namjera: 'registracija',
        povratniPut: '/',
        potvrdaDob16: true,
        prihvacamUvjete: true,
      }),
    });
    expect(odgovor.status).toBe(409);
    expect(await odgovor.json()).toMatchObject({
      ok: false,
      kod: 'AKTIVAN_DRUGI_RACUN',
    });
    expect(sesijskiKolacicObrisan(odgovor)).toBe(false);
    expect(
      (await fetch(`${adresa}/api/profil`, {
        headers: { authorization: `Bearer ${kolacic.token}` },
      })).status,
    ).toBe(200);
  });

  it('glavni Google flag blokira start, callback i handoff bez discovery poziva', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const iskljucen = await izgradiPosluzitelj({
      googleOidc: {
        omogucen: false,
        stvoriKlijent: async () => {
          throw new Error('Discovery se ne smije pokrenuti.');
        },
      },
      authRateLimit: { omogucen: false },
    });

    try {
      const pocetak = await iskljucen.app.inject({
        method: 'POST',
        url: '/api/racuni/google/pocetak',
        headers: {
          origin,
          'content-type': 'application/json',
        },
        payload: { namjera: 'prijava', povratniPut: '/' },
      });
      const callback = await iskljucen.app.inject({
        method: 'GET',
        url: '/api/racuni/google/callback?state=state&code=code',
      });
      const handoff = await iskljucen.app.inject({
        method: 'POST',
        url: '/api/racuni/auth/handoff',
        headers: {
          origin,
          'content-type': 'application/json',
        },
        payload: {},
      });
      expect(pocetak.statusCode).toBe(404);
      expect(callback.statusCode).toBe(404);
      expect(handoff.statusCode).toBe(404);
    } finally {
      await iskljucen.app.close();
    }
  });

  it('neuspjeli Google OIDC start ne opoziva aktivni email pending', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const stariOnboardingFlag = process.env.EMAIL_ONBOARDING_OMOGUCEN;
    process.env.EMAIL_ONBOARDING_OMOGUCEN = 'true';
    try {
      const gost = await gostSesija();
      const email = `google-fail-${randomUUID().slice(0, 6)}@example.com`;
      const pocetak = await fetch(`${adresa}/api/racuni/registracija/pocetak`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${gost.token}`,
        },
        body: JSON.stringify({ email, potvrdaDob16: true, prihvacamUvjete: true }),
      });
      expect(pocetak.status).toBe(200);
      const kolacici = cookieMapa(pocetak);
      odbijSljedeciGoogleUrl = true;
      const odgovor = await fetch(`${adresa}/api/racuni/google/pocetak`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${gost.token}`,
          'content-type': 'application/json',
          cookie: cookieHeader(
            kolacici,
            'kaladont_auth_preglednik',
            'kaladont_auth_pending',
          ),
        },
        body: JSON.stringify({
          namjera: 'registracija',
          povratniPut: '/',
          potvrdaDob16: true,
          prihvacamUvjete: true,
        }),
      });
      expect(odgovor.status).toBe(503);
      expect(odgovor.headers.get('set-cookie') ?? '').not.toContain(
        'kaladont_auth_pending=',
      );
      const [pending] = await baza
        .select({ status: registracijeNaCekanju.status })
        .from(registracijeNaCekanju)
        .where(eq(registracijeNaCekanju.email, email));
      expect(pending?.status).toBe('aktivna');
    } finally {
      odbijSljedeciGoogleUrl = false;
      if (stariOnboardingFlag === undefined) delete process.env.EMAIL_ONBOARDING_OMOGUCEN;
      else process.env.EMAIL_ONBOARDING_OMOGUCEN = stariOnboardingFlag;
    }
  });

  it('gašenje Google flag-a ne blokira finish već stvorenog Google pendinga', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await gostSesija();
    const pokrenuto = await pokreniGoogle(gost, undefined, 'registracija');
    const subject = `pending-zavrsava-${randomUUID()}`;
    mock.postaviClaimsZaSljedeciKod({
      sub: subject,
      email: `pending-${randomUUID().slice(0, 6)}@gmail.com`,
    });
    const callback = await izvrsiCallback(pokrenuto, mock.dodajKod(pokrenuto.autorizacija));
    const iskljucen = await izgradiPosluzitelj({
      googleOidc: { omogucen: false },
      authRateLimit: { omogucen: false },
    });
    try {
      const finish = await iskljucen.app.inject({
        method: 'POST',
        url: '/api/racuni/registracija/dovrsi',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${gost.token}`,
          cookie: cookieHeader(
            new Map([...pokrenuto.kolacici, ...callback.kolacici]),
            'kaladont_auth_preglednik',
            'kaladont_auth_pending',
          ),
        },
        payload: {
          nadimak: `Gp${randomUUID().slice(0, 8)}`,
          potvrdaDob16: true,
          prihvacamUvjete: true,
        },
      });
      expect(finish.statusCode).toBe(200);
      const [identity] = await baza
        .select({ igracId: autentikacijskiIdentiteti.igracId })
        .from(autentikacijskiIdentiteti)
        .where(eq(autentikacijskiIdentiteti.providerSubject, subject));
      expect(identity?.igracId).toBe(gost.igracId);
    } finally {
      await iskljucen.app.close();
    }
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
    const location = callbackOdg.headers.get('location');
    if (!location) throw new Error('Callback nije vratio Location zaglavlje.');
    expect(location).not.toContain('state=');
    expect(location).not.toContain('code=');
    expect(location).not.toContain('token=');
    const callbackKolacici = cookieMapa(callbackOdg);
    expect(callbackKolacici.has('kaladont_auth_handoff')).toBe(true);
    const opozvanaSesija = await izdajSesiju(poznati.id);
    await opozoviSesiju(opozvanaSesija.sesijaId);

    const handoff = await fetch(`${adresa}/api/racuni/auth/handoff`, {
      method: 'POST',
      headers: {
        origin,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        cookie: `${cookieHeader(
          new Map([...pokrenuto.kolacici, ...callbackKolacici]),
          'kaladont_auth_preglednik',
          'kaladont_auth_handoff',
        )}; kaladont_sesija=${opozvanaSesija.token}`,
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
    const [gostRed] = await baza
      .select({ vrsta: igraci.vrsta })
      .from(igraci)
      .where(eq(igraci.id, gost.igracId));
    const [poznatiRed] = await baza
      .select({ email: igraci.email })
      .from(igraci)
      .where(eq(igraci.id, poznati.id));
    expect(gostRed?.vrsta).toBe('gost');
    expect(poznatiRed?.email).toBe(poznati.email);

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

  it('handoff odbija promijenjeni ili miješani browser session identitet', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const poznati = await stvoriPoznatiRacun(true);
    const izvornik = await gostSesija();
    const drugi = await gostSesija();
    const pokrenuto = await pokreniGoogle(izvornik);
    if (!poznati.subject) throw new Error('Nedostaje Google subject.');
    mock.postaviClaimsZaSljedeciKod({ sub: poznati.subject });
    const callback = await izvrsiCallback(
      pokrenuto,
      mock.dodajKod(pokrenuto.autorizacija),
    );
    const pogresni = await izvrsiHandoff(
      drugi.token,
      pokrenuto,
      callback.kolacici,
    );
    expect(pogresni.status).toBe(409);
  });

  it('Gmail nepoznatog suba stvara verificirani Google pending bez identityja i sesije', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await gostSesija();
    const pokrenuto = await pokreniGoogle(gost, undefined, 'registracija');
    const subject = `gmail-${randomUUID()}`;
    mock.postaviClaimsZaSljedeciKod({
      sub: subject,
      email: `igrac-${randomUUID().slice(0, 6)}@gmail.com`,
    });
    const callback = await izvrsiCallback(pokrenuto, mock.dodajKod(pokrenuto.autorizacija));
    expect(callback.odgovor.status).toBe(303);
    expect(callback.kolacici.has('kaladont_auth_handoff')).toBe(true);
    expect(callback.kolacici.has('kaladont_auth_pending')).toBe(true);
    expect(dohvatiTestneEmaile()).toHaveLength(0);

    const [pending] = await baza
      .select()
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    expect(pending).toMatchObject({
      metoda: 'google',
      emailPotvrdjen: true,
      lozinkaHash: null,
      providerSubject: subject,
      status: 'aktivna',
    });

    const handoff = await izvrsiHandoff(gost.token, pokrenuto, callback.kolacici);
    expect(handoff.status).toBe(200);
    const tijelo = await handoff.json();
    expect(tijelo).toEqual({
      ok: true,
      tip: 'potrebno_dovrsavanje_registracije',
    });
    const [identity] = await baza
      .select({ id: autentikacijskiIdentiteti.id })
      .from(autentikacijskiIdentiteti)
      .where(eq(autentikacijskiIdentiteti.providerSubject, subject));
    expect(identity).toBeUndefined();
  });

  it('Google s prijave ne sprema uvjete, a registracija s kvačicama sprema', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const stariOnboardingFlag = process.env.EMAIL_ONBOARDING_OMOGUCEN;
    process.env.EMAIL_ONBOARDING_OMOGUCEN = 'true';
    try {
      const gostPrijave = await gostSesija();
      const bezUvjeta = await fetch(`${adresa}/api/racuni/google/pocetak`, {
        method: 'POST',
        headers: {
          origin,
          'content-type': 'application/json',
          authorization: `Bearer ${gostPrijave.token}`,
        },
        body: JSON.stringify({ namjera: 'registracija', povratniPut: '/' }),
      });
      expect(bezUvjeta.status).toBe(200);

      const prijava = await pokreniGoogle(gostPrijave, undefined, 'prijava', {
        potvrdaDob16: true,
        prihvacamUvjete: true,
      });
      const subjectPrijave = `gmail-prijava-${randomUUID()}`;
      mock.postaviClaimsZaSljedeciKod({
        sub: subjectPrijave,
        email: `prijava-${randomUUID().slice(0, 6)}@gmail.com`,
      });
      const callbackPrijave = await izvrsiCallback(prijava, mock.dodajKod(prijava.autorizacija));
      expect(callbackPrijave.odgovor.status).toBe(303);
      const [pendingPrijave] = await baza
        .select()
        .from(registracijeNaCekanju)
        .where(eq(registracijeNaCekanju.inicijalniIgracId, gostPrijave.igracId));
      expect(pendingPrijave).toMatchObject({
        metoda: 'google',
        lozinkaHash: null,
        potvrdaDob16: false,
        uvjetiVerzija: null,
        uvjetiPrihvaceniAt: null,
      });
      const statusPrijave = await fetch(`${adresa}/api/racuni/registracija/status`, {
        headers: {
          cookie: cookieHeader(
            new Map([...prijava.kolacici, ...callbackPrijave.kolacici]),
            'kaladont_auth_preglednik',
            'kaladont_auth_pending',
          ),
        },
      });
      expect(await statusPrijave.json()).toMatchObject({
        aktivan: true,
        metoda: 'google',
        trebaLozinku: false,
        trebaUvjete: true,
      });

      const gostRegistracije = await gostSesija();
      const registracija = await pokreniGoogle(gostRegistracije, undefined, 'registracija', {
        potvrdaDob16: true,
        prihvacamUvjete: true,
      });
      mock.postaviClaimsZaSljedeciKod({
        sub: `gmail-reg-${randomUUID()}`,
        email: `reg-${randomUUID().slice(0, 6)}@gmail.com`,
      });
      const callbackRegistracije = await izvrsiCallback(
        registracija,
        mock.dodajKod(registracija.autorizacija),
      );
      expect(callbackRegistracije.odgovor.status).toBe(303);
      const statusRegistracije = await fetch(`${adresa}/api/racuni/registracija/status`, {
        headers: {
          cookie: cookieHeader(
            new Map([...registracija.kolacici, ...callbackRegistracije.kolacici]),
            'kaladont_auth_preglednik',
            'kaladont_auth_pending',
          ),
        },
      });
      const tijeloRegistracije = await statusRegistracije.json();
      expect(tijeloRegistracije).toMatchObject({
        aktivan: true,
        metoda: 'google',
        trebaLozinku: false,
        trebaUvjete: false,
      });
      expect(typeof tijeloRegistracije.predlozeniNadimak).toBe('string');
      expect(tijeloRegistracije.predlozeniNadimak.length).toBeGreaterThan(0);
    } finally {
      if (stariOnboardingFlag === undefined) delete process.env.EMAIL_ONBOARDING_OMOGUCEN;
      else process.env.EMAIL_ONBOARDING_OMOGUCEN = stariOnboardingFlag;
    }
  });

  it('vanjski verificirani Google email stvara pending i šalje confirmation izvan DB transakcije', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await gostSesija();
    const pokrenuto = await pokreniGoogle(gost, undefined, 'registracija');
    const subject = `external-${randomUUID()}`;
    const email = `igrac-${randomUUID().slice(0, 6)}@example.net`;
    mock.postaviClaimsZaSljedeciKod({ sub: subject, email });
    const callback = await izvrsiCallback(pokrenuto, mock.dodajKod(pokrenuto.autorizacija));
    expect(callback.odgovor.status).toBe(303);
    const poruke = dohvatiTestneEmaile();
    expect(poruke).toHaveLength(1);
    expect(poruke[0]?.prima).toBe(email);
    const potvrdaToken = izvuciTokenIzEmailPoveznice(poruke[0]?.tekst ?? '');
    expect(potvrdaToken).toBeTruthy();

    const handoff = await izvrsiHandoff(gost.token, pokrenuto, callback.kolacici);
    expect(handoff.status).toBe(200);
    expect((await handoff.json()).tip).toBe('potrebna_potvrda_emaila');
    const [pendingZaResend] = await baza
      .select({ id: registracijeNaCekanju.id })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.email, email))
      .limit(1);
    if (!pendingZaResend) throw new Error('Google pending registracija nije pronađena.');

    const stariEmailFlag = process.env.EMAIL_ONBOARDING_OMOGUCEN;
    let potvrda: Response;
    let resend: Response;
    process.env.EMAIL_ONBOARDING_OMOGUCEN = 'false';
    try {
      resend = await fetch(`${adresa}/api/racuni/registracija/ponovno-poslati`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: cookieHeader(
            new Map([...pokrenuto.kolacici, ...callback.kolacici]),
            'kaladont_auth_preglednik',
            'kaladont_auth_pending',
          ),
        },
        body: JSON.stringify({ registracijaId: pendingZaResend.id }),
      });
      potvrda = await fetch(`${adresa}/api/racuni/registracija/potvrda`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: cookieHeader(
            new Map([...pokrenuto.kolacici, ...callback.kolacici]),
            'kaladont_auth_preglednik',
            'kaladont_auth_pending',
          ),
        },
        body: JSON.stringify({ token: potvrdaToken }),
      });
    } finally {
      if (stariEmailFlag === undefined) delete process.env.EMAIL_ONBOARDING_OMOGUCEN;
      else process.env.EMAIL_ONBOARDING_OMOGUCEN = stariEmailFlag;
    }
    expect(resend.status).toBe(429);
    expect((await resend.json()).kod).toBe('RESEND_COOLDOWN');
    expect(potvrda.status).toBe(200);
    const [pending] = await baza
      .select({ emailPotvrdjen: registracijeNaCekanju.emailPotvrdjen })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    expect(pending?.emailPotvrdjen).toBe(true);
  });

  it('zakašnjeli external-email callback ne vraća cookieje opozvanog flowa', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const emailZapocet = kontrolnaVrata();
    const emailNastavi = kontrolnaVrata();
    postaviTestniEmailUmasnik({
      prijeZapisa: async () => {
        emailZapocet.otvori();
        await emailNastavi.spremnost;
      },
    });

    const gost = await gostSesija();
    const prvi = await pokreniGoogle(gost, undefined, 'registracija');
    const stariSubject = `stari-external-${randomUUID()}`;
    mock.postaviClaimsZaSljedeciKod({
      sub: stariSubject,
      email: `stari-${randomUUID().slice(0, 6)}@example.net`,
    });
    const stariCallbackPromise = izvrsiCallback(
      prvi,
      mock.dodajKod(prvi.autorizacija),
    );
    await emailZapocet.spremnost;

    const drugi = await pokreniGoogle(gost, prvi.kolacici, 'registracija');
    const noviSubject = `novi-gmail-${randomUUID()}`;
    mock.postaviClaimsZaSljedeciKod({
      sub: noviSubject,
      email: `novi-${randomUUID().slice(0, 6)}@gmail.com`,
    });
    const noviCallback = await izvrsiCallback(
      drugi,
      mock.dodajKod(drugi.autorizacija),
    );
    expect(noviCallback.kolacici.has('kaladont_auth_handoff')).toBe(true);
    expect(noviCallback.kolacici.has('kaladont_auth_pending')).toBe(true);

    emailNastavi.otvori();
    const stariCallback = await stariCallbackPromise;
    expect(stariCallback.odgovor.status).toBe(303);
    expect(stariCallback.kolacici.has('kaladont_auth_handoff')).toBe(false);
    expect(stariCallback.kolacici.has('kaladont_auth_pending')).toBe(false);

    const pendingRedovi = await baza
      .select({
        subject: registracijeNaCekanju.providerSubject,
        status: registracijeNaCekanju.status,
        email: registracijeNaCekanju.email,
      })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    const stari = pendingRedovi.find(
      (red) => red.subject === stariSubject,
    );
    const novi = pendingRedovi.find(
      (red) => red.subject === noviSubject,
    );
    expect(stari).toBeUndefined();
    expect(novi).toMatchObject({
      status: 'aktivna',
      subject: noviSubject,
    });
    expect(
      pendingRedovi.filter((red) => red.status === 'opozvana'),
    ).toHaveLength(1);
    expect(
      pendingRedovi.find((red) => red.status === 'opozvana'),
    ).toMatchObject({ email: null, subject: null });
  });

  it('nepotvrđeni Google email završava failure bez pendinga i identityja', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await gostSesija();
    const pokrenuto = await pokreniGoogle(gost, undefined, 'registracija');
    const subject = `nepotvrdjen-${randomUUID()}`;
    mock.postaviClaimsZaSljedeciKod({
      sub: subject,
      email: 'nepotvrdjen@gmail.com',
      email_verified: false,
    });
    const callback = await izvrsiCallback(pokrenuto, mock.dodajKod(pokrenuto.autorizacija));
    expect(callback.odgovor.status).toBe(303);
    expect(callback.kolacici.has('kaladont_auth_pending')).toBe(false);
    const handoff = await izvrsiHandoff(gost.token, pokrenuto, callback.kolacici);
    expect((await handoff.json()).tip).toBe('istekao_ili_neuspjesan');
    const pending = await baza
      .select({ id: registracijeNaCekanju.id })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    const identity = await baza
      .select({ id: autentikacijskiIdentiteti.id })
      .from(autentikacijskiIdentiteti)
      .where(eq(autentikacijskiIdentiteti.providerSubject, subject));
    expect(pending).toHaveLength(0);
    expect(identity).toHaveLength(0);
  });

  it('isti email postojećeg računa daje generičko povezivanje bez pendinga i identityja', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const racun = await stvoriPoznatiRacun(false);
    const gost = await gostSesija();
    const pokrenuto = await pokreniGoogle(gost);
    const subject = `collision-${randomUUID()}`;
    mock.postaviClaimsZaSljedeciKod({ sub: subject, email: racun.email });
    const callback = await izvrsiCallback(pokrenuto, mock.dodajKod(pokrenuto.autorizacija));
    expect(callback.kolacici.has('kaladont_auth_pending')).toBe(false);
    const handoff = await izvrsiHandoff(gost.token, pokrenuto, callback.kolacici);
    expect(handoff.status).toBe(200);
    expect(await handoff.json()).toEqual({
      ok: true,
      tip: 'potrebno_povezivanje',
    });
    const [pending] = await baza
      .select({ id: registracijeNaCekanju.id })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    const [identity] = await baza
      .select({ id: autentikacijskiIdentiteti.id })
      .from(autentikacijskiIdentiteti)
      .where(eq(autentikacijskiIdentiteti.providerSubject, subject));
    expect(pending).toBeUndefined();
    expect(identity).toBeUndefined();
  });

  it('email na čekanju postojećeg računa također daje generičko povezivanje', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const racun = await stvoriPoznatiRacun(false);
    const emailNaCekanju =
      `u-promjeni-${randomUUID().slice(0, 6)}@example.com`;
    await baza
      .update(igraci)
      .set({ emailNaCekanju })
      .where(eq(igraci.id, racun.id));
    const gost = await gostSesija();
    const pokrenuto = await pokreniGoogle(gost);
    mock.postaviClaimsZaSljedeciKod({
      sub: `email-na-cekanju-${randomUUID()}`,
      email: emailNaCekanju,
    });
    const callback = await izvrsiCallback(
      pokrenuto,
      mock.dodajKod(pokrenuto.autorizacija),
    );
    expect(callback.kolacici.has('kaladont_auth_pending')).toBe(false);
    const handoff = await izvrsiHandoff(
      gost.token,
      pokrenuto,
      callback.kolacici,
    );
    expect((await handoff.json()).tip).toBe('potrebno_povezivanje');
  });

  it('isključenje novih Google registracija blokira pending, ali ne generički email collision link', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const racun = await stvoriPoznatiRacun(false);
    const poznati = await stvoriPoznatiRacun(true);
    const gost = await gostSesija();
    const preglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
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
    const preuzet = await preuzmiOAuthTransakciju({
      stateToken: oauth.stateToken,
      preglednikToken: preglednik,
    });
    if (!preuzet) throw new Error('OAuth state nije preuzet.');
    const rezultat = await obradiGoogleCallback({
      oauth: preuzet,
      preglednikToken: preglednik,
      claims: {
        providerSubject: `flag-off-${randomUUID()}`,
        email: racun.email,
        emailPotvrdjen: true,
        hostedDomain: null,
        authTimeAt: null,
      },
      novaRegistracijaOmogucena: false,
    });
    expect(rezultat?.tip).toBe('potrebno_povezivanje');
    const pending = await baza
      .select({ id: registracijeNaCekanju.id })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    expect(pending).toHaveLength(0);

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
    const drugiPreuzet = await preuzmiOAuthTransakciju({
      stateToken: drugiOauth.stateToken,
      preglednikToken: preglednik,
    });
    if (!drugiPreuzet) throw new Error('Drugi OAuth state nije preuzet.');
    const novi = await obradiGoogleCallback({
      oauth: drugiPreuzet,
      preglednikToken: preglednik,
      claims: {
        providerSubject: `flag-off-new-${randomUUID()}`,
        email: `novi-${randomUUID().slice(0, 6)}@gmail.com`,
        emailPotvrdjen: true,
        hostedDomain: null,
        authTimeAt: null,
      },
      novaRegistracijaOmogucena: false,
    });
    expect(novi?.tip).toBe('istekao_ili_neuspjesan');
    const noviPending = await baza
      .select({ id: registracijeNaCekanju.id })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    expect(noviPending).toHaveLength(0);

    const prijavniGost = await gostSesija();
    const prijavniPreglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const prijavniOauth = await stvoriOAuthTransakciju({
      preglednikToken: prijavniPreglednik,
      namjera: 'prijava',
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: prijavniGost.sesijaId,
      inicijalniIgracId: prijavniGost.igracId,
      povratniPut: '/',
    });
    cistaci.push(async () => {
      await baza.delete(oauthTransakcije).where(eq(oauthTransakcije.id, prijavniOauth.red.id));
    });
    const prijavniPreuzet = await preuzmiOAuthTransakciju({
      stateToken: prijavniOauth.stateToken,
      preglednikToken: prijavniPreglednik,
    });
    if (!prijavniPreuzet || !poznati.subject) {
      throw new Error('Poznati Google login nije pripremljen.');
    }
    const prijavljeni = await obradiGoogleCallback({
      oauth: prijavniPreuzet,
      preglednikToken: prijavniPreglednik,
      claims: {
        providerSubject: poznati.subject,
        email: poznati.email,
        emailPotvrdjen: true,
        hostedDomain: null,
        authTimeAt: null,
      },
      novaRegistracijaOmogucena: false,
    });
    expect(prijavljeni?.tip).toBe('prijavljen');

    const linkSesija = await izdajSesiju(racun.id);
    const linkPreglednik = generirajOpaqueToken(PREFIKS_PREGLEDNIK);
    const linkOauth = await stvoriOAuthTransakciju({
      preglednikToken: linkPreglednik,
      namjera: 'povezivanje',
      inicijalnaSesijaVrsta: 'registriran',
      inicijalnaSesijaId: linkSesija.sesijaId,
      inicijalniIgracId: racun.id,
      povratniPut: '/',
    });
    cistaci.push(async () => {
      await baza.delete(oauthTransakcije).where(eq(oauthTransakcije.id, linkOauth.red.id));
    });
    const linkPreuzet = await preuzmiOAuthTransakciju({
      stateToken: linkOauth.stateToken,
      preglednikToken: linkPreglednik,
    });
    if (!linkPreuzet) throw new Error('Link OAuth state nije preuzet.');
    const link = await obradiGoogleCallback({
      oauth: linkPreuzet,
      preglednikToken: linkPreglednik,
      claims: {
        providerSubject: `link-uz-flag-off-${randomUUID()}`,
        email: `link-flag-${randomUUID().slice(0, 6)}@example.com`,
        emailPotvrdjen: true,
        hostedDomain: null,
        authTimeAt: new Date(),
      },
      novaRegistracijaOmogucena: false,
    });
    expect(link?.tip).toBe('potrebno_povezivanje');
  });

  it('verificirani pending drugog preglednika ostaje zaštićen od Google callbacka', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const email =
      `verified-pending-${randomUUID().slice(0, 6)}@gmail.com`;
    const postojeciGost = await gostSesija();
    const postojeci = await stvoriRegistracijuNaCekanju({
      preglednikToken: generirajOpaqueToken(PREFIKS_PREGLEDNIK),
      metoda: 'google',
      email,
      providerSubject: `postojeci-${randomUUID()}`,
      emailPotvrdjen: true,
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: postojeciGost.sesijaId,
      inicijalniIgracId: postojeciGost.igracId,
    });
    cistaci.push(async () => {
      await baza
        .delete(registracijeNaCekanju)
        .where(eq(registracijeNaCekanju.id, postojeci.red.id));
    });

    const noviGost = await gostSesija();
    const pokrenuto = await pokreniGoogle(noviGost, undefined, 'registracija');
    mock.postaviClaimsZaSljedeciKod({
      sub: `sukob-${randomUUID()}`,
      email,
    });
    const callback = await izvrsiCallback(
      pokrenuto,
      mock.dodajKod(pokrenuto.autorizacija),
    );
    expect(callback.kolacici.has('kaladont_auth_pending')).toBe(false);
    const handoff = await izvrsiHandoff(
      noviGost.token,
      pokrenuto,
      callback.kolacici,
    );
    expect((await handoff.json()).tip).toBe('istekao_ili_neuspjesan');

    const [sacuvan] = await baza
      .select({
        status: registracijeNaCekanju.status,
        email: registracijeNaCekanju.email,
        providerSubject: registracijeNaCekanju.providerSubject,
      })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.id, postojeci.red.id));
    expect(sacuvan).toMatchObject({
      status: 'aktivna',
      email,
      providerSubject: postojeci.red.providerSubject,
    });
  });

  it('poznati subject soft-deleteanog ili neaktivnog računa završava bez sessiona', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const racun = await stvoriPoznatiRacun(true);
    await baza
      .update(igraci)
      .set({ obrisanAt: new Date() })
      .where(eq(igraci.id, racun.id));
    const gost = await gostSesija();
    const pokrenuto = await pokreniGoogle(gost);
    if (!racun.subject) throw new Error('Nedostaje Google subject.');
    mock.postaviClaimsZaSljedeciKod({ sub: racun.subject });
    const callback = await izvrsiCallback(
      pokrenuto,
      mock.dodajKod(pokrenuto.autorizacija),
    );
    const handoff = await izvrsiHandoff(
      gost.token,
      pokrenuto,
      callback.kolacici,
    );
    expect(handoff.status).toBe(200);
    expect(await handoff.json()).toEqual({
      ok: true,
      tip: 'istekao_ili_neuspjesan',
    });
  });

  it('Google pending završava zajedničkim finishom, čuva gost ID/progres i nema lokalnu lozinku', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await gostSesija();
    await baza
      .update(igraci)
      .set({ odigrane: 7, iskustvoUkupno: 123 })
      .where(eq(igraci.id, gost.igracId));
    const pokrenuto = await pokreniGoogle(gost, undefined, 'registracija');
    const subject = `finish-${randomUUID()}`;
    mock.postaviClaimsZaSljedeciKod({
      sub: subject,
      email: `finish-${randomUUID().slice(0, 6)}@gmail.com`,
    });
    const callback = await izvrsiCallback(pokrenuto, mock.dodajKod(pokrenuto.autorizacija));
    const handoff = await izvrsiHandoff(gost.token, pokrenuto, callback.kolacici);
    expect((await handoff.json()).tip).toBe('potrebno_dovrsavanje_registracije');

    const nadimak = `Gf${randomUUID().slice(0, 8)}`;
    const finish = await fetch(`${adresa}/api/racuni/registracija/dovrsi`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        cookie: cookieHeader(
          new Map([...pokrenuto.kolacici, ...callback.kolacici]),
          'kaladont_auth_preglednik',
          'kaladont_auth_pending',
        ),
      },
      body: JSON.stringify({
        nadimak,
        potvrdaDob16: true,
        prihvacamUvjete: true,
      }),
    });
    expect(finish.status).toBe(200);
    const tijelo = (await finish.json()) as {
      igracId: string;
      sesijskiToken: string;
      emailPotvrdjen: boolean;
    };
    expect(tijelo).toMatchObject({
      igracId: gost.igracId,
      emailPotvrdjen: true,
      sesijskiToken: expect.stringMatching(/^sesija\./),
    });

    const [igrac] = await baza
      .select({
        vrsta: igraci.vrsta,
        lozinkaHash: igraci.lozinkaHash,
        odigrane: igraci.odigrane,
        iskustvoUkupno: igraci.iskustvoUkupno,
        emailPotvrdjen: igraci.emailPotvrdjen,
      })
      .from(igraci)
      .where(eq(igraci.id, gost.igracId));
    expect(igrac).toMatchObject({
      vrsta: 'registriran',
      lozinkaHash: null,
      odigrane: 7,
      iskustvoUkupno: 123,
      emailPotvrdjen: true,
    });
    const [identity] = await baza
      .select({ igracId: autentikacijskiIdentiteti.igracId })
      .from(autentikacijskiIdentiteti)
      .where(eq(autentikacijskiIdentiteti.providerSubject, subject));
    expect(identity?.igracId).toBe(gost.igracId);
    const [pending] = await baza
      .select({
        status: registracijeNaCekanju.status,
        providerSubject: registracijeNaCekanju.providerSubject,
        potrosenoAt: registracijeNaCekanju.potrosenoAt,
      })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    expect(pending).toMatchObject({
      status: 'potrosena',
      providerSubject: null,
      potrosenoAt: expect.any(Date),
    });

    const drugiGost = await gostSesija();
    const prijava = await pokreniGoogle(drugiGost);
    mock.postaviClaimsZaSljedeciKod({
      sub: subject,
      email: `promijenjen-${randomUUID().slice(0, 6)}@gmail.com`,
    });
    const prijavaCallback = await izvrsiCallback(
      prijava,
      mock.dodajKod(prijava.autorizacija),
    );
    const prijavaHandoff = await izvrsiHandoff(
      drugiGost.token,
      prijava,
      prijavaCallback.kolacici,
    );
    expect(prijavaHandoff.status).toBe(200);
    const prijavaTijelo = (await prijavaHandoff.json()) as {
      tip: string;
      sesijskiToken: string;
    };
    expect(prijavaTijelo.tip).toBe('prijavljen');
    const prijavljeniSesija = await dohvatiSesiju(prijavaTijelo.sesijskiToken);
    expect(prijavljeniSesija?.igracId).toBe(gost.igracId);
    expect(prijavljeniSesija?.googleReauthAt).toBeNull();
  });

  it('zauzeti nadimak rollbacka Google finish bez gubitka pendinga ili identityja', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const zauzetRacun = await stvoriPoznatiRacun(false);
    const [zauzet] = await baza
      .select({ nadimak: igraci.nadimak })
      .from(igraci)
      .where(eq(igraci.id, zauzetRacun.id));
    if (!zauzet) throw new Error('Nedostaje račun sa zauzetim nadimkom.');
    const gost = await gostSesija();
    const pokrenuto = await pokreniGoogle(gost, undefined, 'registracija');
    const subject = `nadimak-rollback-${randomUUID()}`;
    mock.postaviClaimsZaSljedeciKod({
      sub: subject,
      email: `nadimak-${randomUUID().slice(0, 6)}@gmail.com`,
    });
    const callback = await izvrsiCallback(
      pokrenuto,
      mock.dodajKod(pokrenuto.autorizacija),
    );
    const finish = await fetch(`${adresa}/api/racuni/registracija/dovrsi`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
        cookie: cookieHeader(
          new Map([...pokrenuto.kolacici, ...callback.kolacici]),
          'kaladont_auth_preglednik',
          'kaladont_auth_pending',
        ),
      },
      body: JSON.stringify({
        nadimak: zauzet.nadimak,
        potvrdaDob16: true,
        prihvacamUvjete: true,
      }),
    });
    expect(finish.status).toBe(409);
    expect((await finish.json()).kod).toBe('NADIMAK_ZAUZET');

    const [pending] = await baza
      .select({
        status: registracijeNaCekanju.status,
        providerSubject: registracijeNaCekanju.providerSubject,
        emailPotvrdjen: registracijeNaCekanju.emailPotvrdjen,
      })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.inicijalniIgracId, gost.igracId));
    expect(pending).toMatchObject({
      status: 'aktivna',
      providerSubject: subject,
      emailPotvrdjen: true,
    });
    const identity = await baza
      .select({ id: autentikacijskiIdentiteti.id })
      .from(autentikacijskiIdentiteti)
      .where(eq(autentikacijskiIdentiteti.providerSubject, subject));
    expect(identity).toHaveLength(0);
  });

  it('Google finish ne dopušta da cookie drugog gosta sakrije inicijalni Bearer', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const izvorniGost = await gostSesija();
    const drugiGost = await gostSesija();
    const pokrenuto = await pokreniGoogle(
      izvorniGost,
      undefined,
      'registracija',
    );
    mock.postaviClaimsZaSljedeciKod({
      sub: `mixed-session-${randomUUID()}`,
      email: `mixed-${randomUUID().slice(0, 6)}@gmail.com`,
    });
    const callback = await izvrsiCallback(
      pokrenuto,
      mock.dodajKod(pokrenuto.autorizacija),
    );
    const finish = await fetch(`${adresa}/api/racuni/registracija/dovrsi`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${izvorniGost.token}`,
        cookie: cookieHeader(
          new Map([
            ...pokrenuto.kolacici,
            ...callback.kolacici,
            ['kaladont_sesija', drugiGost.token],
          ]),
          'kaladont_auth_preglednik',
          'kaladont_auth_pending',
          'kaladont_sesija',
        ),
      },
      body: JSON.stringify({
        nadimak: `Mi${randomUUID().slice(0, 8)}`,
        potvrdaDob16: true,
        prihvacamUvjete: true,
      }),
    });
    expect(finish.status).toBe(409);
    expect((await finish.json()).kod).toBe('IDENTITET_NEODGOVARA');
    const [gost] = await baza
      .select({ vrsta: igraci.vrsta })
      .from(igraci)
      .where(eq(igraci.id, izvorniGost.igracId));
    expect(gost?.vrsta).toBe('gost');
  });

  it('dva konkurentna Google finisha stvaraju najviše jedan račun, identity i session', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const gost = await gostSesija();
    const pokrenuto = await pokreniGoogle(gost, undefined, 'registracija');
    const subject = `finish-race-${randomUUID()}`;
    mock.postaviClaimsZaSljedeciKod({
      sub: subject,
      email: `finish-race-${randomUUID().slice(0, 6)}@gmail.com`,
    });
    const callback = await izvrsiCallback(pokrenuto, mock.dodajKod(pokrenuto.autorizacija));
    const kolacici = cookieHeader(
      new Map([...pokrenuto.kolacici, ...callback.kolacici]),
      'kaladont_auth_preglednik',
      'kaladont_auth_pending',
    );
    const poziv = (sufiks: string) => fetch(
      `${adresa}/api/racuni/registracija/dovrsi`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${gost.token}`,
          cookie: kolacici,
        },
        body: JSON.stringify({
          nadimak: `${sufiks}${randomUUID().slice(0, 7)}`,
          potvrdaDob16: true,
          prihvacamUvjete: true,
        }),
      },
    );
    const odgovori = await Promise.all([poziv('Fa'), poziv('Fb')]);
    expect(odgovori.filter((odgovor) => odgovor.status === 200)).toHaveLength(1);
    expect(
      odgovori.some((odgovor) => odgovor.status === 400 || odgovor.status === 409),
    ).toBe(true);
    const identityji = await baza
      .select({ id: autentikacijskiIdentiteti.id })
      .from(autentikacijskiIdentiteti)
      .where(eq(autentikacijskiIdentiteti.providerSubject, subject));
    expect(identityji).toHaveLength(1);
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
    const identitetPrije = await baza
      .select({ id: autentikacijskiIdentiteti.id })
      .from(autentikacijskiIdentiteti)
      .where(eq(autentikacijskiIdentiteti.providerSubject, subject));
    expect(identitetPrije).toHaveLength(0);

    const kolacici = new Map([
      ...pokrenuto.kolacici,
      ...callbackKolacici,
      ['kaladont_sesija', session.token],
    ]);
    const zaglavlja = {
      origin,
      'content-type': 'application/json',
      authorization: `Bearer ${session.token}`,
      cookie: cookieHeader(
        kolacici,
        'kaladont_auth_preglednik',
        'kaladont_auth_handoff',
        'kaladont_sesija',
      ),
    };
    const bezLozinke = await fetch(`${adresa}/api/racuni/auth/handoff`, {
      method: 'POST',
      headers: zaglavlja,
      body: '{}',
    });
    expect(bezLozinke.status).toBe(401);
    expect((await bezLozinke.json()).kod).toBe('LOZINKA_POTREBNA');
    const krivaLozinka = await fetch(`${adresa}/api/racuni/auth/handoff`, {
      method: 'POST',
      headers: zaglavlja,
      body: JSON.stringify({ lozinka: 'kriva-lozinka123' }),
    });
    expect(krivaLozinka.status).toBe(401);
    expect((await krivaLozinka.json()).kod).toBe('LOZINKA_NEISPRAVNA');
    const handoff = await fetch(`${adresa}/api/racuni/auth/handoff`, {
      method: 'POST',
      headers: zaglavlja,
      body: JSON.stringify({ lozinka: 'lozinka123' }),
    });
    expect(handoff.status).toBe(200);
    const tijelo = (await handoff.json()) as {
      tip: string;
      sesijskiToken: string;
    };
    expect(tijelo.tip).toBe('potrebno_povezivanje');
    expect(tijelo.sesijskiToken).toMatch(/^sesija\./);

    const [identity] = await baza
      .select({
        id: autentikacijskiIdentiteti.id,
        igracId: autentikacijskiIdentiteti.igracId,
      })
      .from(autentikacijskiIdentiteti)
      .where(eq(autentikacijskiIdentiteti.providerSubject, subject));
    expect(identity?.igracId).toBe(racun.id);
    const [staraSesija] = await baza
      .select({ id: sesije.id })
      .from(sesije)
      .where(eq(sesije.id, session.sesijaId));
    expect(staraSesija).toBeUndefined();
    const noveSesije = await baza
      .select({ googleReauthAt: sesije.googleReauthAt })
      .from(sesije)
      .where(eq(sesije.igracId, racun.id));
    expect(noveSesije.some((red) => red.googleReauthAt instanceof Date)).toBe(true);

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

  it('promjena lozinke između password preflighta i finalnog locka odbija link', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const racun = await stvoriPoznatiRacun(false);
    const session = await izdajSesiju(racun.id);
    const pokrenuto = await pokreniGoogle(
      { token: session.token },
      new Map([['kaladont_sesija', session.token]]),
      'povezivanje',
    );
    const subject = `promjena-lozinke-${randomUUID()}`;
    mock.postaviClaimsZaSljedeciKod({
      sub: subject,
      email: `link-${randomUUID().slice(0, 6)}@example.com`,
      auth_time: Math.floor(Date.now() / 1000),
    });
    const callback = await izvrsiCallback(
      pokrenuto,
      mock.dodajKod(pokrenuto.autorizacija),
    );
    const handoffToken = callback.kolacici.get('kaladont_auth_handoff');
    if (!handoffToken) throw new Error('Nedostaje Google handoff token.');
    const dosaoDoLocka = kontrolnaVrata();
    const nastavi = kontrolnaVrata();
    const dovrsavanje = dovrsiGoogleHandoff({
      handoffToken,
      preglednikToken: pokrenuto.kolacici.get('kaladont_auth_preglednik') ?? '',
      trenutniSesijskiTokeni: [session.token],
      lozinka: 'lozinka123',
      kontrolneTocke: {
        nakonProvjereLozinke: async () => {
          dosaoDoLocka.otvori();
          await nastavi.spremnost;
        },
      },
    });
    await dosaoDoLocka.spremnost;
    await baza
      .update(igraci)
      .set({
        lozinkaHash: await argonHash('nova-lozinka123'),
        resetLozinkeVerzija: sql`${igraci.resetLozinkeVerzija} + 1`,
      })
      .where(eq(igraci.id, racun.id));
    nastavi.otvori();

    await expect(dovrsavanje).rejects.toMatchObject({
      kod: 'POVEZIVANJE_NEVALJANO',
    });
    const [identity] = await baza
      .select({ id: autentikacijskiIdentiteti.id })
      .from(autentikacijskiIdentiteti)
      .where(eq(autentikacijskiIdentiteti.providerSubject, subject));
    expect(identity).toBeUndefined();
  });

  it('isti subject i isti račun završavaju idempotentni recent reauth bez drugog identityja', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const racun = await stvoriPoznatiRacun(false);
    const pocetna = await izdajSesiju(racun.id);
    const subject = `idempotentni-${randomUUID()}`;

    const prvi = await pokreniGoogle(
      { token: pocetna.token },
      new Map([['kaladont_sesija', pocetna.token]]),
      'povezivanje',
    );
    mock.postaviClaimsZaSljedeciKod({
      sub: subject,
      email: `link-${randomUUID().slice(0, 6)}@example.com`,
      auth_time: Math.floor(Date.now() / 1000),
    });
    const prviCallback = await izvrsiCallback(
      prvi,
      mock.dodajKod(prvi.autorizacija),
    );
    const prviHandoff = await izvrsiHandoff(
      pocetna.token,
      prvi,
      prviCallback.kolacici,
      'lozinka123',
    );
    expect(prviHandoff.status).toBe(200);
    const prviTijelo = (await prviHandoff.json()) as {
      sesijskiToken: string;
    };

    const reauthEmail = `reauth-${randomUUID().slice(0, 6)}@example.net`;
    const pendingGost = await gostSesija();
    const konfliktniPending = await stvoriRegistracijuNaCekanju({
      preglednikToken: generirajOpaqueToken(PREFIKS_PREGLEDNIK),
      metoda: 'google',
      email: reauthEmail,
      providerSubject: `pending-${randomUUID()}`,
      emailPotvrdjen: true,
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: pendingGost.sesijaId,
      inicijalniIgracId: pendingGost.igracId,
    });
    const drugi = await pokreniGoogle(
      { token: prviTijelo.sesijskiToken },
      new Map([['kaladont_sesija', prviTijelo.sesijskiToken]]),
      'povezivanje',
    );
    mock.postaviClaimsZaSljedeciKod({
      sub: subject,
      email: reauthEmail,
      auth_time: Math.floor(Date.now() / 1000),
    });
    const drugiCallback = await izvrsiCallback(
      drugi,
      mock.dodajKod(drugi.autorizacija),
    );
    const drugiHandoff = await izvrsiHandoff(
      prviTijelo.sesijskiToken,
      drugi,
      drugiCallback.kolacici,
      'lozinka123',
    );
    expect(drugiHandoff.status).toBe(200);
    const drugiTijelo = (await drugiHandoff.json()) as { sesijskiToken: string };

    const konfliktniEmail = `reauth-racun-${randomUUID().slice(0, 6)}@example.com`;
    const [konfliktniRacun] = await baza
      .insert(igraci)
      .values({
        vrsta: 'registriran',
        upravljac: 'covjek',
        nadimak: `Ko${randomUUID().slice(0, 8)}`,
        email: konfliktniEmail,
        lozinkaHash: await argonHash('lozinka123'),
        emailPotvrdjen: true,
      })
      .returning({ id: igraci.id });
    if (!konfliktniRacun) throw new Error('Konfliktni testni račun nije stvoren.');
    cistaci.push(async () => {
      await baza.delete(igraci).where(eq(igraci.id, konfliktniRacun.id));
    });
    const treci = await pokreniGoogle(
      { token: drugiTijelo.sesijskiToken },
      new Map([['kaladont_sesija', drugiTijelo.sesijskiToken]]),
      'povezivanje',
    );
    mock.postaviClaimsZaSljedeciKod({
      sub: subject,
      email: konfliktniEmail,
      auth_time: Math.floor(Date.now() / 1000),
    });
    const treciCallback = await izvrsiCallback(
      treci,
      mock.dodajKod(treci.autorizacija),
    );
    const treciHandoff = await izvrsiHandoff(
      drugiTijelo.sesijskiToken,
      treci,
      treciCallback.kolacici,
      'lozinka123',
    );
    expect(treciHandoff.status).toBe(200);

    const identityji = await baza
      .select({ id: autentikacijskiIdentiteti.id })
      .from(autentikacijskiIdentiteti)
      .where(eq(autentikacijskiIdentiteti.igracId, racun.id));
    expect(identityji).toHaveLength(1);
    const [pendingNakon] = await baza
      .select({ status: registracijeNaCekanju.status })
      .from(registracijeNaCekanju)
      .where(eq(registracijeNaCekanju.id, konfliktniPending.red.id));
    expect(pendingNakon?.status).toBe('aktivna');
  });

  it('Google-only račun ne traži nepostojeću lozinku za fresh idempotentni reauth', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const racun = await stvoriPoznatiRacun(true);
    if (!racun.subject) throw new Error('Nedostaje Google subject.');
    await baza
      .update(igraci)
      .set({ lozinkaHash: null })
      .where(eq(igraci.id, racun.id));
    const session = await izdajSesiju(racun.id);
    const pokrenuto = await pokreniGoogle(
      { token: session.token },
      new Map([['kaladont_sesija', session.token]]),
      'povezivanje',
    );
    mock.postaviClaimsZaSljedeciKod({
      sub: racun.subject,
      email: racun.email,
      auth_time: Math.floor(Date.now() / 1000),
    });
    const callback = await izvrsiCallback(
      pokrenuto,
      mock.dodajKod(pokrenuto.autorizacija),
    );
    const handoff = await izvrsiHandoff(
      session.token,
      pokrenuto,
      callback.kolacici,
    );
    expect(handoff.status).toBe(200);
    expect((await handoff.json()).tip).toBe('potrebno_povezivanje');
  });

  it('povezani password račun recent Google reauthom ne traži ponovnu lozinku', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const racun = await stvoriPoznatiRacun(true);
    if (!racun.subject) throw new Error('Nedostaje Google subject.');
    const session = await izdajSesiju(racun.id);
    const pokrenuto = await pokreniGoogle(
      { token: session.token },
      new Map([['kaladont_sesija', session.token]]),
      'povezivanje',
    );
    mock.postaviClaimsZaSljedeciKod({
      sub: racun.subject,
      email: racun.email,
      auth_time: Math.floor(Date.now() / 1000),
    });
    const callback = await izvrsiCallback(
      pokrenuto,
      mock.dodajKod(pokrenuto.autorizacija),
    );
    const handoff = await izvrsiHandoff(
      session.token,
      pokrenuto,
      callback.kolacici,
    );

    expect(handoff.status).toBe(200);
    expect((await handoff.json()).tip).toBe('potrebno_povezivanje');
  });

  it('paralelni finalni link handoffovi mogu povezati identity najviše jednom', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const racun = await stvoriPoznatiRacun(false);
    const session = await izdajSesiju(racun.id);
    const pokrenuto = await pokreniGoogle(
      { token: session.token },
      new Map([['kaladont_sesija', session.token]]),
      'povezivanje',
    );
    const subject = `parallel-link-${randomUUID()}`;
    mock.postaviClaimsZaSljedeciKod({
      sub: subject,
      email: `parallel-${randomUUID().slice(0, 6)}@example.com`,
      auth_time: Math.floor(Date.now() / 1000),
    });
    const callback = await izvrsiCallback(
      pokrenuto,
      mock.dodajKod(pokrenuto.autorizacija),
    );
    const kolacici = new Map([
      ...pokrenuto.kolacici,
      ...callback.kolacici,
      ['kaladont_sesija', session.token],
    ]);
    const zaglavlja = {
      origin,
      'content-type': 'application/json',
      authorization: `Bearer ${session.token}`,
      cookie: cookieHeader(
        kolacici,
        'kaladont_auth_preglednik',
        'kaladont_auth_handoff',
        'kaladont_sesija',
      ),
    };
    const odgovor = () => fetch(`${adresa}/api/racuni/auth/handoff`, {
      method: 'POST',
      headers: zaglavlja,
      body: JSON.stringify({ lozinka: 'lozinka123' }),
    });
    const rezultati = await Promise.all([odgovor(), odgovor()]);
    expect(rezultati.filter((red) => red.status === 200)).toHaveLength(1);
    expect(
      rezultati.some((red) => red.status === 400 || red.status === 409),
    ).toBe(true);
    const identity = await baza
      .select({ id: autentikacijskiIdentiteti.id })
      .from(autentikacijskiIdentiteti)
      .where(eq(autentikacijskiIdentiteti.providerSubject, subject));
    expect(identity).toHaveLength(1);
  });

  it('link s provider subjectom drugog računa ili njegovim emailom odbacuje proof', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const vlasnikSubjekta = await stvoriPoznatiRacun(true);
    const cilj = await stvoriPoznatiRacun(false);
    const session = await izdajSesiju(cilj.id);

    const pokrenuto = await pokreniGoogle(
      { token: session.token },
      new Map([['kaladont_sesija', session.token]]),
      'povezivanje',
    );
    mock.postaviClaimsZaSljedeciKod({
      sub: vlasnikSubjekta.subject,
      email: cilj.email,
      auth_time: Math.floor(Date.now() / 1000),
    });
    const callback = await izvrsiCallback(
      pokrenuto,
      mock.dodajKod(pokrenuto.autorizacija),
    );
    const handoff = await izvrsiHandoff(
      session.token,
      pokrenuto,
      callback.kolacici,
      'lozinka123',
    );
    expect(handoff.status).toBe(200);
    expect(await handoff.json()).toEqual({
      ok: true,
      tip: 'istekao_ili_neuspjesan',
    });

    const drugiPokrenut = await pokreniGoogle(
      { token: session.token },
      new Map([['kaladont_sesija', session.token]]),
      'povezivanje',
    );
    mock.postaviClaimsZaSljedeciKod({
      sub: `email-konflikt-${randomUUID()}`,
      email: vlasnikSubjekta.email,
      auth_time: Math.floor(Date.now() / 1000),
    });
    const drugiCallback = await izvrsiCallback(
      drugiPokrenut,
      mock.dodajKod(drugiPokrenut.autorizacija),
    );
    const drugiHandoff = await izvrsiHandoff(
      session.token,
      drugiPokrenut,
      drugiCallback.kolacici,
      'lozinka123',
    );
    expect(drugiHandoff.status).toBe(409);
    const [ciljniIdentity] = await baza
      .select({ id: autentikacijskiIdentiteti.id })
      .from(autentikacijskiIdentiteti)
      .where(eq(autentikacijskiIdentiteti.igracId, cilj.id));
    expect(ciljniIdentity).toBeUndefined();

    const vecPovezan = await stvoriPoznatiRacun(true);
    const vecPovezanSesija = await izdajSesiju(vecPovezan.id);
    const treciPokrenut = await pokreniGoogle(
      { token: vecPovezanSesija.token },
      new Map([['kaladont_sesija', vecPovezanSesija.token]]),
      'povezivanje',
    );
    mock.postaviClaimsZaSljedeciKod({
      sub: `drugi-subject-${randomUUID()}`,
      email: `drugi-${randomUUID().slice(0, 6)}@example.com`,
      auth_time: Math.floor(Date.now() / 1000),
    });
    const treciCallback = await izvrsiCallback(
      treciPokrenut,
      mock.dodajKod(treciPokrenut.autorizacija),
    );
    const treciHandoff = await izvrsiHandoff(
      vecPovezanSesija.token,
      treciPokrenut,
      treciCallback.kolacici,
      'lozinka123',
    );
    expect(treciHandoff.status).toBe(200);
    expect((await treciHandoff.json()).tip).toBe('istekao_ili_neuspjesan');
    const stariIdentity = await baza
      .select({ subject: autentikacijskiIdentiteti.providerSubject })
      .from(autentikacijskiIdentiteti)
      .where(eq(autentikacijskiIdentiteti.igracId, vecPovezan.id));
    expect(stariIdentity).toHaveLength(1);
    expect(stariIdentity[0]?.subject).toBe(vecPovezan.subject);
  });

  it('finalni link odbija email aktivnog pendinga drugog preglednika', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const cilj = await stvoriPoznatiRacun(false);
    const ciljSesija = await izdajSesiju(cilj.id);
    const pendingGost = await gostSesija();
    const pendingEmail =
      `link-pending-${randomUUID().slice(0, 6)}@example.net`;
    const pending = await stvoriRegistracijuNaCekanju({
      preglednikToken: generirajOpaqueToken(PREFIKS_PREGLEDNIK),
      metoda: 'google',
      email: pendingEmail,
      providerSubject: `pending-sub-${randomUUID()}`,
      emailPotvrdjen: false,
      inicijalnaSesijaVrsta: 'gost',
      inicijalnaSesijaId: pendingGost.sesijaId,
      inicijalniIgracId: pendingGost.igracId,
    });
    cistaci.push(async () => {
      await baza.delete(registracijeNaCekanju).where(
        eq(registracijeNaCekanju.id, pending.red.id),
      );
    });

    const pokrenuto = await pokreniGoogle(
      { token: ciljSesija.token },
      new Map([['kaladont_sesija', ciljSesija.token]]),
      'povezivanje',
    );
    const subject = `link-collision-${randomUUID()}`;
    mock.postaviClaimsZaSljedeciKod({
      sub: subject,
      email: pendingEmail,
      auth_time: Math.floor(Date.now() / 1000),
    });
    const callback = await izvrsiCallback(
      pokrenuto,
      mock.dodajKod(pokrenuto.autorizacija),
    );
    const handoff = await izvrsiHandoff(
      ciljSesija.token,
      pokrenuto,
      callback.kolacici,
      'lozinka123',
    );
    expect(handoff.status).toBe(409);
    const identity = await baza
      .select({ id: autentikacijskiIdentiteti.id })
      .from(autentikacijskiIdentiteti)
      .where(eq(autentikacijskiIdentiteti.providerSubject, subject));
    expect(identity).toHaveLength(0);
  });

  it('uspješan reset lozinke opoziva session i sprečava konačni link', async ({ skip }) => {
    if (!tabliceDostupne) skip();
    const racun = await stvoriPoznatiRacun(false);
    const session = await izdajSesiju(racun.id);
    const pokrenuto = await pokreniGoogle(
      { token: session.token },
      new Map([['kaladont_sesija', session.token]]),
      'povezivanje',
    );
    const subject = `reset-link-${randomUUID()}`;
    mock.postaviClaimsZaSljedeciKod({
      sub: subject,
      email: `reset-${randomUUID().slice(0, 6)}@example.com`,
      auth_time: Math.floor(Date.now() / 1000),
    });
    const callback = await izvrsiCallback(
      pokrenuto,
      mock.dodajKod(pokrenuto.autorizacija),
    );
    const [igrac] = await baza
      .select({ resetLozinkeVerzija: igraci.resetLozinkeVerzija })
      .from(igraci)
      .where(eq(igraci.id, racun.id));
    if (!igrac) throw new Error('Nedostaje testni račun.');
    const resetToken = izdajTokenResetaLozinke(
      racun.id,
      igrac.resetLozinkeVerzija,
    );
    const reset = await fetch(`${adresa}/api/racuni/resetiraj-lozinku`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        token: resetToken,
        novaLozinka: 'nova-lozinka123',
      }),
    });
    expect(reset.status).toBe(200);

    const handoff = await izvrsiHandoff(
      session.token,
      pokrenuto,
      callback.kolacici,
      'nova-lozinka123',
    );
    expect(handoff.status).toBe(409);
    const [identity] = await baza
      .select({ id: autentikacijskiIdentiteti.id })
      .from(autentikacijskiIdentiteti)
      .where(eq(autentikacijskiIdentiteti.providerSubject, subject));
    expect(identity).toBeUndefined();
  });
});
