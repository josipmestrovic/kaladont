import { sql } from 'drizzle-orm';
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
  const [red] = await izvrsitelj
    .select({ id: igraci.id })
    .from(igraci)
    .where(
      sql`lower(${igraci.email}) = ${normalizirani} or lower(${igraci.emailNaCekanju}) = ${normalizirani}`,
    )
    .limit(1);
  if (!red) return null;
  if (iskljuciIgracId && red.id === iskljuciIgracId) return null;
  return red;
}
