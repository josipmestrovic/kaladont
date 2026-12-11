import type { FastifyReply, FastifyRequest } from 'fastify';
import { konfiguracija } from '../konfiguracija.js';
import { TTL_HANDOFF_MS, TTL_PENDING_EMAIL_MS } from './auth-ishodi.js';
import { generirajOpaqueToken, PREFIKS_PREGLEDNIK } from './opaque-tokeni.js';
import { TRAJANJE_SESIJE_MS } from './sesije.js';

export const NAZIV_KOLACICA_SESIJE = 'kaladont_sesija';
/** Browser binding za pending/OAuth/handoff — nije Kaladont sesija. */
export const NAZIV_KOLACICA_PREGLEDNIKA = 'kaladont_auth_preglednik';
/** Opaque pending token (C03 email onboarding) — nije Kaladont sesija. */
export const NAZIV_KOLACICA_PENDING = 'kaladont_auth_pending';
/** Jednokratni auth handoff; token ostaje HttpOnly i nije Kaladont sesija. */
export const NAZIV_KOLACICA_HANDOFF = 'kaladont_auth_handoff';
/** Najkraći razuman TTL: pending 24 h + margina. */
export const TRAJANJE_PREGLEDNIK_KOLACICA_MS = 25 * 60 * 60 * 1000;
/** Pending cookie ≤ TTL zapisa (24 h). */
export const TRAJANJE_PENDING_KOLACICA_MS = TTL_PENDING_EMAIL_MS;

function secureKolacic(): boolean {
  return konfiguracija.NODE_ENV === 'staging' || konfiguracija.NODE_ENV === 'production';
}

function opcijeSesijskogKolacica(): {
  httpOnly: true;
  sameSite: 'lax';
  secure: boolean;
  path: '/';
} {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: secureKolacic(),
    path: '/',
  };
}

export function postaviSesijskiKolacic(odgovor: FastifyReply, token: string): void {
  odgovor.setCookie(NAZIV_KOLACICA_SESIJE, token, {
    ...opcijeSesijskogKolacica(),
    maxAge: TRAJANJE_SESIJE_MS / 1000,
  });
}

export function obrisiSesijskiKolacic(odgovor: FastifyReply): void {
  odgovor.clearCookie(NAZIV_KOLACICA_SESIJE, opcijeSesijskogKolacica());
}

export function postaviPreglednikKolacic(odgovor: FastifyReply, token: string): void {
  odgovor.setCookie(NAZIV_KOLACICA_PREGLEDNIKA, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: secureKolacic(),
    maxAge: TRAJANJE_PREGLEDNIK_KOLACICA_MS / 1000,
    path: '/',
  });
}

export function obrisiPreglednikKolacic(odgovor: FastifyReply): void {
  odgovor.clearCookie(NAZIV_KOLACICA_PREGLEDNIKA, { path: '/' });
}

export function dohvatiPreglednikToken(zahtjev: FastifyRequest): string | null {
  const vrijednost = zahtjev.cookies?.[NAZIV_KOLACICA_PREGLEDNIKA];
  return typeof vrijednost === 'string' && vrijednost.length > 0 ? vrijednost : null;
}

export function osigurajPreglednikToken(zahtjev: FastifyRequest): string {
  return dohvatiPreglednikToken(zahtjev) ?? generirajOpaqueToken(PREFIKS_PREGLEDNIK);
}

export function postaviPendingKolacic(odgovor: FastifyReply, token: string): void {
  odgovor.setCookie(NAZIV_KOLACICA_PENDING, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: secureKolacic(),
    maxAge: TRAJANJE_PENDING_KOLACICA_MS / 1000,
    path: '/',
  });
}

export function obrisiPendingKolacic(odgovor: FastifyReply): void {
  odgovor.clearCookie(NAZIV_KOLACICA_PENDING, { path: '/' });
}

export function dohvatiPendingToken(zahtjev: FastifyRequest): string | null {
  const vrijednost = zahtjev.cookies?.[NAZIV_KOLACICA_PENDING];
  return typeof vrijednost === 'string' && vrijednost.length > 0 ? vrijednost : null;
}

export function postaviHandoffKolacic(odgovor: FastifyReply, token: string): void {
  odgovor.setCookie(NAZIV_KOLACICA_HANDOFF, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: secureKolacic(),
    maxAge: TTL_HANDOFF_MS / 1000,
    path: '/api/racuni/auth/handoff',
  });
}

export function obrisiHandoffKolacic(odgovor: FastifyReply): void {
  odgovor.clearCookie(NAZIV_KOLACICA_HANDOFF, {
    path: '/api/racuni/auth/handoff',
  });
}

export function dohvatiHandoffToken(zahtjev: FastifyRequest): string | null {
  const vrijednost = zahtjev.cookies?.[NAZIV_KOLACICA_HANDOFF];
  return typeof vrijednost === 'string' && vrijednost.length > 0 ? vrijednost : null;
}
