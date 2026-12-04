import { and, ne, sql } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { igraci } from '../baza/shema.js';

type Tx = Parameters<Parameters<typeof baza.transaction>[0]>[0];
type Izvrsitelj = Pick<Tx, 'select'>;

/** Provjera zauzetosti na `email` i `emailNaCekanju` (nakon advisory locka). */
export async function pronadiIgracaPoAuthEmailu(
  email: string,
  izvrsitelj: Izvrsitelj = baza,
  iskljuciIgracId?: string,
): Promise<{ id: string } | null> {
  const normalizirani = email.trim().toLowerCase();
  const uvjetEmaila =
    sql`(lower(${igraci.email}) = ${normalizirani} or lower(${igraci.emailNaCekanju}) = ${normalizirani})`;
  const [red] = await izvrsitelj
    .select({ id: igraci.id })
    .from(igraci)
    .where(
      iskljuciIgracId
        ? and(uvjetEmaila, ne(igraci.id, iskljuciIgracId))
        : uvjetEmaila,
    )
    .limit(1);
  return red ?? null;
}
