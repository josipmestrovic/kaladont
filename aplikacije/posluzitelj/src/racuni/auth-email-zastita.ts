import { createHmac } from 'node:crypto';
import { konfiguracija } from '../konfiguracija.js';
import { normalizirajEmail } from './email.js';

/** Pseudonim za cooldown i broj slanja; sirovi email se ne zadržava na opozvanom redu. */
export function hashirajEmailZaAuthZastitu(email: string): string {
  return createHmac('sha256', konfiguracija.SESIJA_TAJNA)
    .update(normalizirajEmail(email))
    .digest('hex');
}
