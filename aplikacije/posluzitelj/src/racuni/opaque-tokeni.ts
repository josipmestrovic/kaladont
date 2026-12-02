import { createHash, randomBytes } from 'node:crypto';

export const PREFIKS_PENDING = 'pending';
export const PREFIKS_OAUTH = 'oauth';
export const PREFIKS_HANDOFF = 'handoff';
export const PREFIKS_PREGLEDNIK = 'preglednik';

const DOPUSTENI = new Set([PREFIKS_PENDING, PREFIKS_OAUTH, PREFIKS_HANDOFF, PREFIKS_PREGLEDNIK]);

/** Opaque token izvan `sesija.` / `gost.` prostora — middleware ih ne prihvaća. */
export function generirajOpaqueToken(prefiks: string): string {
  if (!DOPUSTENI.has(prefiks)) throw new Error(`Nepoznat prefiks opaque tokena: ${prefiks}`);
  return `${prefiks}.${randomBytes(32).toString('base64url')}`;
}

export function hashirajOpaqueToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function jeOpaqueTokenPrefiksa(token: string, prefiks: string): boolean {
  return new RegExp(`^${prefiks}\\.[A-Za-z0-9_-]{32,43}$`).test(token);
}
