import { KLJUC_PREKRETNICE_PRVA_IGRA } from 'zajednicko';
import { and, eq, isNull } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { igraci, sanducicPrekretnice } from '../baza/shema.js';
import type { MisijeTx } from '../misije/tipovi.js';

export type TxSanducic = MisijeTx;
type DbZaPrekretnicu = typeof baza | TxSanducic;

/** Idempotentno označi prag; `true` samo na prvi uspješan insert. */
export async function pokusajOstvaritiPrekretnicu(
  igracId: string,
  kljuc: string,
  tx: DbZaPrekretnicu = baza,
): Promise<boolean> {
  if (tx === baza) {
    return baza.transaction((unutarnja) =>
      pokusajOstvaritiPrekretnicu(igracId, kljuc, unutarnja)
    );
  }
  const [aktivan] = await tx
    .select({ id: igraci.id })
    .from(igraci)
    .where(
      and(
        eq(igraci.id, igracId),
        eq(igraci.upravljac, 'covjek'),
        isNull(igraci.obrisanAt),
      ),
    )
    .for('update')
    .limit(1);
  if (!aktivan) return false;
  const [red] = await tx
    .insert(sanducicPrekretnice)
    .values({ igracId, kljuc })
    .onConflictDoNothing({
      target: [sanducicPrekretnice.igracId, sanducicPrekretnice.kljuc],
    })
    .returning({ igracId: sanducicPrekretnice.igracId });
  return red != null;
}

export async function pokusajOstvaritiPrvuIgru(
  igracId: string,
  tx: DbZaPrekretnicu = baza,
): Promise<boolean> {
  return pokusajOstvaritiPrekretnicu(igracId, KLJUC_PREKRETNICE_PRVA_IGRA, tx);
}
