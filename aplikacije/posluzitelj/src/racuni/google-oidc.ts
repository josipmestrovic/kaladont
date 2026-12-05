import * as oidc from 'openid-client';

export const GOOGLE_ISSUER = 'https://accounts.google.com';
export const PUTANJA_GOOGLE_CALLBACK = '/api/racuni/google/callback';
export const TRAJANJE_GOOGLE_REAUTH_MS = 10 * 60 * 1000;
export const TOLERANCIJA_GOOGLE_VREMENA_MS = 30 * 1000;

export type GoogleNamjera = 'prijava' | 'registracija' | 'povezivanje';

export interface GoogleIdTokenClaims {
  providerSubject: string;
  email: string;
  emailPotvrdjen: true;
  hostedDomain: string | null;
  authTimeAt: Date | null;
}

export function jePouzdanGoogleEmail(
  email: string,
  hostedDomain: string | null,
): boolean {
  const normaliziraniEmail = email.trim().toLowerCase();
  const at = normaliziraniEmail.lastIndexOf('@');
  if (at <= 0 || at === normaliziraniEmail.length - 1) return false;
  const domena = normaliziraniEmail.slice(at + 1);
  if (domena === 'gmail.com' || domena === 'googlemail.com') return true;
  return Boolean(
    hostedDomain
    && hostedDomain.trim().toLowerCase() === domena,
  );
}

export function jeSvjezGoogleAuthTime(
  authTimeAt: Date | null,
  sada = new Date(),
): authTimeAt is Date {
  return Boolean(
    authTimeAt
    && !Number.isNaN(authTimeAt.getTime())
    && authTimeAt.getTime() <= sada.getTime() + TOLERANCIJA_GOOGLE_VREMENA_MS
    && authTimeAt.getTime() >= sada.getTime() - TRAJANJE_GOOGLE_REAUTH_MS,
  );
}

export interface UlazGoogleAutorizacije {
  stateToken: string;
  nonce: string;
  pkceVerifier: string;
  namjera: GoogleNamjera;
}

export interface UlazGooglePovratka extends UlazGoogleAutorizacije {
  callbackUrl: URL;
}

export interface GoogleOidcKlijent {
  izgradiAutorizacijskiUrl(ulaz: UlazGoogleAutorizacije): Promise<URL>;
  potvrdiPovratak(ulaz: UlazGooglePovratka): Promise<GoogleIdTokenClaims>;
}

export interface OpcijeGoogleOidcKreiranja {
  issuerUrl?: URL;
  javnaAdresa: URL;
  clientId: string;
  clientSecret: string;
  dopustiHttpSamoZaTest?: boolean;
  timeoutSekundi?: number;
}

type KodGoogleOidcGreske =
  | 'GOOGLE_DISCOVERY'
  | 'GOOGLE_TOKEN'
  | 'GOOGLE_CLAIMS'
  | 'GOOGLE_REAUTH';

/** Provider/network/claim detalji nikad se ne prenose u poruku ni log. */
export class GoogleOidcGreska extends Error {
  constructor(readonly kod: KodGoogleOidcGreske) {
    super('Google autentikacija nije uspjela.');
    this.name = 'GoogleOidcGreska';
  }
}

export async function stvoriGoogleOidcKlijent(
  opcije: OpcijeGoogleOidcKreiranja,
): Promise<GoogleOidcKlijent> {
  const issuerUrl = opcije.issuerUrl ?? new URL(GOOGLE_ISSUER);
  const issuer = issuerUrl.toString().replace(/\/$/, '');
  const execute: Array<(config: oidc.Configuration) => void> = [oidc.enableNonRepudiationChecks];
  if (opcije.dopustiHttpSamoZaTest) execute.push(oidc.allowInsecureRequests);

  const ucitajKonfiguraciju = async () => {
    try {
      return await oidc.discovery(
        issuerUrl,
        opcije.clientId,
        opcije.clientSecret,
        undefined,
        {
          timeout: opcije.timeoutSekundi ?? 10,
          execute,
        },
      );
    } catch {
      throw new GoogleOidcGreska('GOOGLE_DISCOVERY');
    }
  };
  const konfiguracija = await ucitajKonfiguraciju();

  const callbackUrl = new URL(PUTANJA_GOOGLE_CALLBACK, opcije.javnaAdresa);

  return {
    async izgradiAutorizacijskiUrl(ulaz) {
      try {
        const codeChallenge = await oidc.calculatePKCECodeChallenge(ulaz.pkceVerifier);
        const parametri: Record<string, string> = {
          redirect_uri: callbackUrl.toString(),
          scope: 'openid email',
          state: ulaz.stateToken,
          nonce: ulaz.nonce,
          code_challenge: codeChallenge,
          code_challenge_method: 'S256',
          prompt: 'select_account',
        };
        if (ulaz.namjera === 'povezivanje') {
          parametri.max_age = String(
            Math.floor(TRAJANJE_GOOGLE_REAUTH_MS / 1000),
          );
          parametri.claims = JSON.stringify({
            id_token: {
              auth_time: { essential: true },
            },
          });
        }
        return oidc.buildAuthorizationUrl(konfiguracija, parametri);
      } catch {
        throw new GoogleOidcGreska('GOOGLE_TOKEN');
      }
    },

    async potvrdiPovratak(ulaz) {
      const svjezaKonfiguracija = await ucitajKonfiguraciju();
      let tokeni: Awaited<ReturnType<typeof oidc.authorizationCodeGrant>>;
      try {
        tokeni = await oidc.authorizationCodeGrant(
          svjezaKonfiguracija,
          ulaz.callbackUrl,
          {
            expectedState: ulaz.stateToken,
            expectedNonce: ulaz.nonce,
            pkceCodeVerifier: ulaz.pkceVerifier,
            idTokenExpected: true,
          },
        );
      } catch {
        throw new GoogleOidcGreska('GOOGLE_TOKEN');
      }

      const claims = tokeni.claims();
      if (!claims) throw new GoogleOidcGreska('GOOGLE_CLAIMS');

      const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
      if (
        claims.iss !== issuer
        || !audience.includes(opcije.clientId)
        || (audience.length > 1 && claims.azp !== opcije.clientId)
        || (claims.azp != null && claims.azp !== opcije.clientId)
        || typeof claims.sub !== 'string'
        || claims.sub.length === 0
        || claims.sub.length > 255
      ) {
        throw new GoogleOidcGreska('GOOGLE_CLAIMS');
      }

      const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
      if (
        !email
        || email.length > 254
        || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
        || claims.email_verified !== true
      ) {
        throw new GoogleOidcGreska('GOOGLE_CLAIMS');
      }

      const authTime =
        typeof claims.auth_time === 'number' && Number.isFinite(claims.auth_time)
          ? new Date(claims.auth_time * 1000)
          : null;
      if (ulaz.namjera === 'povezivanje') {
        if (!jeSvjezGoogleAuthTime(authTime)) {
          throw new GoogleOidcGreska('GOOGLE_REAUTH');
        }
      }

      return {
        providerSubject: claims.sub,
        email,
        emailPotvrdjen: true,
        hostedDomain:
          typeof claims.hd === 'string' && claims.hd.trim()
            ? claims.hd.trim().toLowerCase()
            : null,
        authTimeAt: authTime,
      };
    },
  };
}

export function izgradiGoogleCallbackUrl(
  zahtjevUrl: URL,
  javnaAdresa: URL,
): URL {
  const callback = new URL(PUTANJA_GOOGLE_CALLBACK, javnaAdresa);
  callback.search = zahtjevUrl.search;
  return callback;
}

export function jeGoogleCallbackPutanja(putanja: string): boolean {
  return putanja.split('?', 1)[0] === PUTANJA_GOOGLE_CALLBACK;
}
