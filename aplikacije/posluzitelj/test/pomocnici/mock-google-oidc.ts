import Fastify, { type FastifyInstance } from 'fastify';
import {
  createHash,
  generateKeyPairSync,
  sign,
  type KeyObject,
} from 'node:crypto';

interface MockKod {
  codeChallenge: string;
  redirectUri: string;
  nonce: string;
  claims: Partial<Record<string, unknown>>;
  potpisniKljuc: KeyObject;
  kid: string;
}

function base64Url(vrijednost: Buffer | string): string {
  return Buffer.from(vrijednost).toString('base64url');
}

function izgradiIdToken(
  issuer: string,
  clientId: string,
  kid: string,
  privatniKljuc: KeyObject,
  nonce: string,
  claims: Partial<Record<string, unknown>>,
): string {
  const sada = Math.floor(Date.now() / 1000);
  const zaglavlje = base64Url(JSON.stringify({
    alg: 'RS256',
    kid,
    typ: 'JWT',
  }));
  const tijelo = base64Url(JSON.stringify({
    iss: issuer,
    aud: clientId,
    azp: clientId,
    sub: 'google-sub-mock',
    email: 'igrac@gmail.com',
    email_verified: true,
    iat: sada,
    exp: sada + 3600,
    nonce,
    ...claims,
  }));
  const potpis = sign('RSA-SHA256', Buffer.from(`${zaglavlje}.${tijelo}`), privatniKljuc);
  return `${zaglavlje}.${tijelo}.${base64Url(potpis)}`;
}

export interface MockGoogleOidc {
  app: FastifyInstance;
  issuer: string;
  clientId: string;
  clientSecret: string;
  dodajKod(autorizacijskiUrl: URL, claims?: Partial<Record<string, unknown>>): string;
  postaviClaimsZaSljedeciKod(claims: Partial<Record<string, unknown>>): void;
  potpisujSljedeciKodDrugimKljucem(): void;
  postaviKidZaSljedeciKod(kid: string): void;
  rotirajJwk(): void;
  brojTokenZahtjeva(): number;
  zadrziSljedeciTokenZahtjev(): {
    zapocet: Promise<void>;
    otpusti(): void;
  };
  zatvori(): Promise<void>;
}

export async function stvoriMockGoogleOidc(): Promise<MockGoogleOidc> {
  const clientId = 'mock-google-client.apps.googleusercontent.com';
  const clientSecret = 'mock-google-secret';
  const app = Fastify();
  const kodovi = new Map<string, MockKod>();
  let privatniKljuc: KeyObject;
  let javniKljuc: KeyObject;
  let kid = `kid-${Date.now()}`;
  let potpisniOverride: KeyObject | null = null;
  let kidOverride: string | null = null;
  let sljedeciClaims: Partial<Record<string, unknown>> = {};
  let brojZahtjeva = 0;
  let sljedecaPauza:
    | { oznaciPocetak(): void; nastavak: Promise<void> }
    | null = null;

  const generirajPar = () => {
    const par = generateKeyPairSync('rsa', { modulusLength: 2048 });
    privatniKljuc = par.privateKey;
    javniKljuc = par.publicKey;
  };
  generirajPar();

  await app.register(async (instanca) => {
    instanca.addContentTypeParser(
      'application/x-www-form-urlencoded',
      { parseAs: 'string' },
      (_zahtjev, tijelo, gotovo) => {
        gotovo(null, Object.fromEntries(new URLSearchParams(String(tijelo))));
      },
    );

    instanca.get('/.well-known/openid-configuration', async () => {
      const issuer = `http://127.0.0.1:${adresa().port}`;
      return {
        issuer,
        authorization_endpoint: `${issuer}/authorize`,
        token_endpoint: `${issuer}/token`,
        jwks_uri: `${issuer}/jwks`,
        response_types_supported: ['code'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256'],
        token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic'],
        claims_supported: ['iss', 'aud', 'sub', 'email', 'email_verified', 'nonce', 'auth_time'],
      };
    });

    instanca.get('/jwks', async () => ({
      keys: [{
        ...javniKljuc.export({ format: 'jwk' }),
        kid,
        use: 'sig',
        alg: 'RS256',
      }],
    }));

    instanca.post('/token', async (zahtjev, odgovor) => {
      brojZahtjeva += 1;
      const pauza = sljedecaPauza;
      sljedecaPauza = null;
      if (pauza) {
        pauza.oznaciPocetak();
        await pauza.nastavak;
      }
      const tijelo = zahtjev.body as Record<string, string>;
      const zapis = kodovi.get(tijelo.code ?? '');
      if (!zapis) return odgovor.code(400).send({ error: 'invalid_grant' });
      kodovi.delete(tijelo.code ?? '');
      const challenge = createHash('sha256')
        .update(tijelo.code_verifier ?? '')
        .digest('base64url');
      if (
        challenge !== zapis.codeChallenge
        || tijelo.redirect_uri !== zapis.redirectUri
        || tijelo.client_id !== clientId
        || tijelo.client_secret !== clientSecret
      ) {
        return odgovor.code(400).send({ error: 'invalid_grant' });
      }
      return {
        access_token: 'mock-access-token',
        token_type: 'Bearer',
        expires_in: 3600,
        scope: 'openid email',
        id_token: izgradiIdToken(
          `http://127.0.0.1:${adresa().port}`,
          clientId,
          zapis.kid,
          zapis.potpisniKljuc,
          zapis.nonce,
          zapis.claims,
        ),
      };
    });
  });

  const adresa = () => {
    const podaci = app.server.address();
    if (!podaci || typeof podaci === 'string') throw new Error('Mock Google OIDC poslužitelj nije pokrenut.');
    return podaci;
  };

  await app.listen({ port: 0, host: '127.0.0.1' });
  const issuer = `http://127.0.0.1:${adresa().port}`;

  return {
    app,
    issuer,
    clientId,
    clientSecret,
    dodajKod(autorizacijskiUrl, claims = {}) {
      const code = `mock-code-${kodovi.size}-${Date.now()}`;
      kodovi.set(code, {
        codeChallenge: autorizacijskiUrl.searchParams.get('code_challenge') ?? '',
        redirectUri: autorizacijskiUrl.searchParams.get('redirect_uri') ?? '',
        nonce: autorizacijskiUrl.searchParams.get('nonce') ?? '',
        claims: { ...sljedeciClaims, ...claims },
        potpisniKljuc: potpisniOverride ?? privatniKljuc,
        kid: kidOverride ?? kid,
      });
      sljedeciClaims = {};
      potpisniOverride = null;
      kidOverride = null;
      return code;
    },
    postaviClaimsZaSljedeciKod(claims) {
      sljedeciClaims = { ...claims };
    },
    potpisujSljedeciKodDrugimKljucem() {
      potpisniOverride = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
    },
    postaviKidZaSljedeciKod(noviKid) {
      kidOverride = noviKid;
    },
    rotirajJwk() {
      kid = `${kid}-novo`;
      generirajPar();
    },
    brojTokenZahtjeva() {
      return brojZahtjeva;
    },
    zadrziSljedeciTokenZahtjev() {
      let oznaciPocetak!: () => void;
      let otpusti!: () => void;
      const zapocet = new Promise<void>((resolve) => {
        oznaciPocetak = resolve;
      });
      const nastavak = new Promise<void>((resolve) => {
        otpusti = resolve;
      });
      sljedecaPauza = { oznaciPocetak, nastavak };
      return { zapocet, otpusti };
    },
    async zatvori() {
      await app.close();
    },
  };
}
