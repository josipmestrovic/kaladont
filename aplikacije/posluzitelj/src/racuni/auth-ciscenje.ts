import { and, isNotNull, lt, or, sql } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { autentikacijskiHandoff, oauthTransakcije, registracijeNaCekanju } from '../baza/shema.js';
import { oznaciIstekleRegistracijeNaCekanju } from './registracije-na-cekanju.js';

function jeNedostajucaRelacija(greska: unknown): boolean {
  let trenutna: unknown = greska;
  for (let dubina = 0; dubina < 4 && trenutna && typeof trenutna === 'object'; dubina += 1) {
    const zapis = trenutna as { code?: string; cause?: unknown };
    if (zapis.code === '42P01') return true;
    trenutna = zapis.cause;
  }
  return false;
}

/**
 * Idempotentni cleanup privremenih auth zapisa.
 * Ne dira igraci, sesije ni autentikacijski_identiteti.
 * Ako migracija 0081 još nije primijenjena, vraća nule (bez bacanja).
 */
export async function ocistiIstekleAuthZapise(): Promise<{
  pendingOznaceno: number;
  pendingObrisano: number;
  oauthObrisano: number;
  handoffObrisano: number;
}> {
  try {
    const pendingOznaceno = await oznaciIstekleRegistracijeNaCekanju();

    const pending = await baza
      .delete(registracijeNaCekanju)
      .where(
        or(
          and(lt(registracijeNaCekanju.istice, sql`now() - interval '7 days'`), sql`${registracijeNaCekanju.status} <> 'aktivna'`),
          and(isNotNull(registracijeNaCekanju.potrosenoAt), lt(registracijeNaCekanju.potrosenoAt, sql`now() - interval '1 day'`)),
        ),
      )
      .returning({ id: registracijeNaCekanju.id });

    const oauth = await baza
      .delete(oauthTransakcije)
      .where(
        or(
          lt(oauthTransakcije.istice, sql`now()`),
          and(isNotNull(oauthTransakcije.potrosenoAt), lt(oauthTransakcije.potrosenoAt, sql`now() - interval '1 hour'`)),
        ),
      )
      .returning({ id: oauthTransakcije.id });

    const handoff = await baza
      .delete(autentikacijskiHandoff)
      .where(
        or(
          lt(autentikacijskiHandoff.istice, sql`now()`),
          and(isNotNull(autentikacijskiHandoff.potrosenoAt), lt(autentikacijskiHandoff.potrosenoAt, sql`now() - interval '1 hour'`)),
        ),
      )
      .returning({ id: autentikacijskiHandoff.id });

    return {
      pendingOznaceno,
      pendingObrisano: pending.length,
      oauthObrisano: oauth.length,
      handoffObrisano: handoff.length,
    };
  } catch (greska) {
    if (jeNedostajucaRelacija(greska)) {
      return { pendingOznaceno: 0, pendingObrisano: 0, oauthObrisano: 0, handoffObrisano: 0 };
    }
    throw greska;
  }
}
