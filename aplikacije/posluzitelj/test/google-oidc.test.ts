import { afterEach, describe, expect, it } from 'vitest';
import {
  GoogleOidcGreska,
  PUTANJA_GOOGLE_CALLBACK,
  jeGoogleCallbackPutanja,
  jePouzdanGoogleEmail,
  jeSvjezGoogleAuthTime,
  stvoriGoogleOidcKlijent,
} from '../src/racuni/google-oidc.js';
import { jeSiguranPovratniPut } from '../src/racuni/oauth-transakcije.js';
import { stvoriMockGoogleOidc, type MockGoogleOidc } from './pomocnici/mock-google-oidc.js';

let mock: MockGoogleOidc | null = null;

afterEach(async () => {
  await mock?.zatvori();
  mock = null;
});

async function pokreniMock() {
  mock = await stvoriMockGoogleOidc();
  const klijent = await stvoriGoogleOidcKlijent({
    issuerUrl: new URL(mock.issuer),
    javnaAdresa: new URL('http://127.0.0.1:3000'),
    clientId: mock.clientId,
    clientSecret: mock.clientSecret,
    dopustiHttpSamoZaTest: true,
    timeoutSekundi: 5,
  });
  return { mock, klijent };
}

function callbackZa(
  autorizacija: URL,
  code: string,
  nadpisi: Record<string, string> = {},
): URL {
  const callback = new URL(PUTANJA_GOOGLE_CALLBACK, 'http://127.0.0.1:3000');
  callback.searchParams.set('state', nadpisi.state ?? autorizacija.searchParams.get('state') ?? '');
  callback.searchParams.set('code', code);
  return callback;
}

describe('Google OIDC transport', () => {
  it('klasificira Gmail/Workspace i vanjski Google email bez auto-link dokaza', () => {
    expect(jePouzdanGoogleEmail('Igrac@Gmail.com ', null)).toBe(true);
    expect(jePouzdanGoogleEmail('igrac@googlemail.com', null)).toBe(true);
    expect(jePouzdanGoogleEmail('igrac@Firma.Hr', 'firma.hr')).toBe(true);
    expect(jePouzdanGoogleEmail('igrac@firma.hr', 'druga.hr')).toBe(false);
    expect(jePouzdanGoogleEmail('igrac@vanjski.example', null)).toBe(false);
    expect(jePouzdanGoogleEmail('bez-at-znaka', 'bez-at-znaka')).toBe(false);
  });

  it('ponovno provjerava svježinu auth_time samo unutar 10 minuta i clock skewa', () => {
    const sada = new Date('2026-12-03T20:00:00.000Z');
    expect(jeSvjezGoogleAuthTime(new Date(sada.getTime()), sada)).toBe(true);
    expect(jeSvjezGoogleAuthTime(new Date(sada.getTime() - 600_000), sada)).toBe(true);
    expect(jeSvjezGoogleAuthTime(new Date(sada.getTime() - 600_001), sada)).toBe(false);
    expect(jeSvjezGoogleAuthTime(new Date(sada.getTime() + 30_000), sada)).toBe(true);
    expect(jeSvjezGoogleAuthTime(new Date(sada.getTime() + 30_001), sada)).toBe(false);
    expect(jeSvjezGoogleAuthTime(null, sada)).toBe(false);
  });

  it('koristi allowlistu poznatih lokalnih povratnih ruta', () => {
    const uuid = '123e4567-e89b-42d3-a456-426614174000';
    for (const put of [
      '/',
      '/postavke',
      '/postavke?iz=google',
      '/partija/123e4567-e89b-42d3-a456-426614174000?iz=google#unos',
      `/partija/arhiva/${uuid}`,
      `/profil/javni/${uuid}`,
      '/pravila-kaladonta/klasicno',
      '/soba/ABC123',
    ]) {
      expect(jeSiguranPovratniPut(put), put).toBe(true);
    }

    for (const put of [
      'https://napadac.example',
      '//napadac.example',
      '/nepoznata-ruta',
      '/partija/ne-uuid',
      '/soba/ABC',
      '/%2f%2fnapadac.example',
      '/%252f%252fnapadac.example',
      '/%2e%2e/postavke',
      '/postavke/..',
      '/postavke//',
      '/postavke%0aLocation:%20https://napadac.example',
      '/postavke\\\\napadac.example',
    ]) {
      expect(jeSiguranPovratniPut(put), put).toBe(false);
    }
  });

  it('isključuje callback query iz standardnog request loggera', () => {
    expect(jeGoogleCallbackPutanja('/api/racuni/google/callback?code=tajna&state=tajna')).toBe(true);
    expect(jeGoogleCallbackPutanja('/api/racuni/google/pocetak')).toBe(false);
  });

  it('šalje samo openid/email + state/nonce/PKCE i validira potpis/JWKS', async () => {
    const { mock: provider, klijent } = await pokreniMock();
    const autorizacija = await klijent.izgradiAutorizacijskiUrl({
      stateToken: 'oauth.sigurni-state',
      nonce: 'sigurni-nonce',
      pkceVerifier: 'pkce-verifier-123456789012345678901234567890',
      namjera: 'prijava',
    });
    expect(autorizacija.searchParams.get('scope')).toBe('openid email');
    expect(autorizacija.searchParams.get('state')).toBe('oauth.sigurni-state');
    expect(autorizacija.searchParams.get('nonce')).toBe('sigurni-nonce');
    expect(autorizacija.searchParams.get('redirect_uri')).toBe(
      `http://127.0.0.1:3000${PUTANJA_GOOGLE_CALLBACK}`,
    );
    expect(autorizacija.searchParams.get('code_challenge_method')).toBe('S256');
    expect(autorizacija.searchParams.get('claims')).toBeNull();

    const code = provider.dodajKod(autorizacija);
    const claims = await klijent.potvrdiPovratak({
      stateToken: 'oauth.sigurni-state',
      nonce: 'sigurni-nonce',
      pkceVerifier: 'pkce-verifier-123456789012345678901234567890',
      namjera: 'prijava',
      callbackUrl: callbackZa(autorizacija, code),
    });
    expect(claims).toMatchObject({
      providerSubject: 'google-sub-mock',
      email: 'igrac@gmail.com',
      emailPotvrdjen: true,
    });
  });

  it('za linking traži auth_time i odbija nedostajući/stari proof', async () => {
    const { mock: provider, klijent } = await pokreniMock();
    const izgradi = async () => klijent.izgradiAutorizacijskiUrl({
      stateToken: 'oauth.link-state',
      nonce: 'link-nonce',
      pkceVerifier: 'link-pkce-123456789012345678901234567890',
      namjera: 'povezivanje',
    });

    const bezAuthTime = await izgradi();
    expect(bezAuthTime.searchParams.get('max_age')).toBe('600');
    expect(JSON.parse(bezAuthTime.searchParams.get('claims') ?? '{}')).toEqual({
      id_token: { auth_time: { essential: true } },
    });
    const codeBez = provider.dodajKod(bezAuthTime);
    await expect(klijent.potvrdiPovratak({
      stateToken: 'oauth.link-state',
      nonce: 'link-nonce',
      pkceVerifier: 'link-pkce-123456789012345678901234567890',
      namjera: 'povezivanje',
      callbackUrl: callbackZa(bezAuthTime, codeBez),
    })).rejects.toMatchObject({ kod: 'GOOGLE_REAUTH' });

    const stari = await izgradi();
    provider.postaviClaimsZaSljedeciKod({
      auth_time: Math.floor(Date.now() / 1000) - 601,
    });
    const codeStari = provider.dodajKod(stari);
    await expect(klijent.potvrdiPovratak({
      stateToken: 'oauth.link-state',
      nonce: 'link-nonce',
      pkceVerifier: 'link-pkce-123456789012345678901234567890',
      namjera: 'povezivanje',
      callbackUrl: callbackZa(stari, codeStari),
    })).rejects.toMatchObject({ kod: 'GOOGLE_REAUTH' });

    for (const authTime of [
      Math.floor(Date.now() / 1000) + 60,
      Number.MAX_VALUE,
    ]) {
      const nevaljan = await izgradi();
      provider.postaviClaimsZaSljedeciKod({ auth_time: authTime });
      const codeNevaljan = provider.dodajKod(nevaljan);
      await expect(klijent.potvrdiPovratak({
        stateToken: 'oauth.link-state',
        nonce: 'link-nonce',
        pkceVerifier: 'link-pkce-123456789012345678901234567890',
        namjera: 'povezivanje',
        callbackUrl: callbackZa(nevaljan, codeNevaljan),
      })).rejects.toMatchObject({ kod: 'GOOGLE_REAUTH' });
    }

    const svjezi = await izgradi();
    provider.postaviClaimsZaSljedeciKod({
      auth_time: Math.floor(Date.now() / 1000),
    });
    const codeSvjezi = provider.dodajKod(svjezi);
    const claims = await klijent.potvrdiPovratak({
      stateToken: 'oauth.link-state',
      nonce: 'link-nonce',
      pkceVerifier: 'link-pkce-123456789012345678901234567890',
      namjera: 'povezivanje',
      callbackUrl: callbackZa(svjezi, codeSvjezi),
    });
    expect(claims.authTimeAt).toBeInstanceOf(Date);
  });

  it.each([
    ['issuer', { iss: 'https://evil.example' }],
    ['audience', { aud: 'drugi-client' }],
    ['audience bez azp-a', {
      aud: ['mock-google-client.apps.googleusercontent.com', 'drugi-client'],
      azp: undefined,
    }],
    ['azp', { azp: 'drugi-client' }],
    ['nonce', { nonce: 'krivi-nonce' }],
    ['expiry', { exp: Math.floor(Date.now() / 1000) - 60 }],
    ['not-before', { nbf: Math.floor(Date.now() / 1000) + 120 }],
    ['email', { email_verified: false }],
    ['predugačak email', { email: `${'a'.repeat(250)}@b.co` }],
    ['sub', { sub: '' }],
  ])('odbija pogrešan %s claim', async (_naziv, promjene) => {
    const { mock: provider, klijent } = await pokreniMock();
    const autorizacija = await klijent.izgradiAutorizacijskiUrl({
      stateToken: 'oauth.claim-state',
      nonce: 'claim-nonce',
      pkceVerifier: 'claim-pkce-123456789012345678901234567890',
      namjera: 'prijava',
    });
    provider.postaviClaimsZaSljedeciKod(promjene);
    const code = provider.dodajKod(autorizacija);
    await expect(klijent.potvrdiPovratak({
      stateToken: 'oauth.claim-state',
      nonce: 'claim-nonce',
      pkceVerifier: 'claim-pkce-123456789012345678901234567890',
      namjera: 'prijava',
      callbackUrl: callbackZa(autorizacija, code),
    })).rejects.toBeInstanceOf(GoogleOidcGreska);
  });

  it('enableNonRepudiationChecks odbija krivi potpis i nepoznati kid', async () => {
    const { mock: provider, klijent } = await pokreniMock();
    const autorizacija = await klijent.izgradiAutorizacijskiUrl({
      stateToken: 'oauth-sign-state',
      nonce: 'sign-nonce',
      pkceVerifier: 'sign-pkce-123456789012345678901234567890',
      namjera: 'prijava',
    });
    provider.potpisujSljedeciKodDrugimKljucem();
    const kriviPotpis = provider.dodajKod(autorizacija);
    await expect(klijent.potvrdiPovratak({
      stateToken: 'oauth-sign-state',
      nonce: 'sign-nonce',
      pkceVerifier: 'sign-pkce-123456789012345678901234567890',
      namjera: 'prijava',
      callbackUrl: callbackZa(autorizacija, kriviPotpis),
    })).rejects.toMatchObject({ kod: 'GOOGLE_TOKEN' });

    const autorizacijaKid = await klijent.izgradiAutorizacijskiUrl({
      stateToken: 'oauth.kid-state',
      nonce: 'kid-nonce',
      pkceVerifier: 'kid-pkce-1234567890123456789012345678901',
      namjera: 'prijava',
    });
    provider.postaviKidZaSljedeciKod('nepoznati-kid');
    const kriviKid = provider.dodajKod(autorizacijaKid);
    await expect(klijent.potvrdiPovratak({
      stateToken: 'oauth.kid-state',
      nonce: 'kid-nonce',
      pkceVerifier: 'kid-pkce-1234567890123456789012345678901',
      namjera: 'prijava',
      callbackUrl: callbackZa(autorizacijaKid, kriviKid),
    })).rejects.toMatchObject({ kod: 'GOOGLE_TOKEN' });
  });

  it('prihvaća rotirani JWKS ključ bez ponovnog stvaranja konfiguracije', async () => {
    const { mock: provider, klijent } = await pokreniMock();
    const prviUrl = await klijent.izgradiAutorizacijskiUrl({
      stateToken: 'oauth-prije-rotacije',
      nonce: 'nonce-prije-rotacije',
      pkceVerifier: 'prije-pkce-1234567890123456789012345678901',
      namjera: 'prijava',
    });
    const prviCode = provider.dodajKod(prviUrl);
    await klijent.potvrdiPovratak({
      stateToken: 'oauth-prije-rotacije',
      nonce: 'nonce-prije-rotacije',
      pkceVerifier: 'prije-pkce-1234567890123456789012345678901',
      namjera: 'prijava',
      callbackUrl: callbackZa(prviUrl, prviCode),
    });

    provider.rotirajJwk();
    const autorizacija = await klijent.izgradiAutorizacijskiUrl({
      stateToken: 'oauth-rotacija-state',
      nonce: 'rotacija-nonce',
      pkceVerifier: 'rotacija-pkce-123456789012345678901234567890',
      namjera: 'prijava',
    });
    const code = provider.dodajKod(autorizacija);
    await expect(klijent.potvrdiPovratak({
      stateToken: 'oauth-rotacija-state',
      nonce: 'rotacija-nonce',
      pkceVerifier: 'rotacija-pkce-123456789012345678901234567890',
      namjera: 'prijava',
      callbackUrl: callbackZa(autorizacija, code),
    })).resolves.toMatchObject({ providerSubject: 'google-sub-mock' });
  });

  it('odbija krivi state bez leak provider detalja', async () => {
    const { mock: provider, klijent } = await pokreniMock();
    const autorizacija = await klijent.izgradiAutorizacijskiUrl({
      stateToken: 'oauth.ocekivani-state',
      nonce: 'state-nonce',
      pkceVerifier: 'state-pkce-123456789012345678901234567890',
      namjera: 'registracija',
    });
    const code = provider.dodajKod(autorizacija);
    await expect(klijent.potvrdiPovratak({
      stateToken: 'oauth.ocekivani-state',
      nonce: 'state-nonce',
      pkceVerifier: 'state-pkce-123456789012345678901234567890',
      namjera: 'registracija',
      callbackUrl: callbackZa(autorizacija, code, { state: 'oauth.drugi-state' }),
    })).rejects.toMatchObject({
      kod: 'GOOGLE_TOKEN',
      message: 'Google autentikacija nije uspjela.',
    });
  });
});
