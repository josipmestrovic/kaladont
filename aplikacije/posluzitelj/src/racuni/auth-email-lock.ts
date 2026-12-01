import { sql } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';

type Tx = Parameters<Parameters<typeof baza.transaction>[0]>[0];

/** Ista klasa kao C02 pending — dijeljena za start/confirm/finish i legacy email upise. */
export const KLASA_ZAKLJUCAVANJA_AUTH_EMAILA = 1_784_120_341;

/**
 * Samo unutar stvarnog `baza.transaction` / proslijeđenog `tx`.
 * `pg_advisory_xact_lock` izvan TX traje samo jednu naredbu.
 */
export async function zakljucajAuthEmail(email: string, tx: Tx): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(${KLASA_ZAKLJUCAVANJA_AUTH_EMAILA}, hashtext(${email}))`);
}

/** Više emailova: kanonski sortirani redoslijed radi izbjegavanja deadlocka. */
export async function zakljucajAuthEmaile(emailovi: string[], tx: Tx): Promise<void> {
  const jedinstveni = [...new Set(emailovi.map((e) => e.trim().toLowerCase()).filter(Boolean))].sort();
  for (const email of jedinstveni) {
    await zakljucajAuthEmail(email, tx);
  }
}
