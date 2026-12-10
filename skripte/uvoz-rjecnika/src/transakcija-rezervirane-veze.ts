import type { ReservedSql } from 'postgres';

/**
 * `sql.reserve()` vrati vezu bez `begin`. Transakcija mora ostati na istoj vezi
 * koja drži `pg_advisory_lock`, inače lokot ne pokriva upis.
 */
export async function uTransakcijiRezerviraneVeze<T>(
  veza: ReservedSql,
  rad: (veza: ReservedSql) => Promise<T>,
): Promise<T> {
  // BEGIN/COMMIT su utility naredbe. Tagged template ide u prepared statement i Postgres ih odbija.
  await veza.unsafe('BEGIN');
  try {
    const rezultat = await rad(veza);
    await veza.unsafe('COMMIT');
    return rezultat;
  } catch (greska) {
    await veza.unsafe('ROLLBACK');
    throw greska;
  }
}
