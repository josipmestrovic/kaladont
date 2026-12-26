import { and, eq, inArray, lt } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { igraci, misijeGostMetrici, misijeMigracijeGosta } from '../baza/shema.js';

const ROK_STARIH_METRIKA_MS = 21 * 24 * 60 * 60 * 1000;
const ROK_NEAKTIVNOG_GOSTA_MS = 30 * 24 * 60 * 60 * 1000;

/** Briše gostujuće metrike starije od 3 tjedna. Receipt ostaje. */
export async function ocistiStareGostMetrikeMisija(sada = new Date()): Promise<number> {
  const granica = new Date(sada.getTime() - ROK_STARIH_METRIKA_MS);
  const obrisani = await baza
    .delete(misijeGostMetrici)
    .where(lt(misijeGostMetrici.zavrsenoU, granica))
    .returning({ id: misijeGostMetrici.id });
  return obrisani.length;
}

/**
 * Briše metrike i receipt neaktivnih gostiju (≥ 30 dana).
 * Ne briše shared `igraci` zapise.
 */
export async function ocistiMisijeNeaktivnihGostiju(sada = new Date()): Promise<number> {
  const granica = new Date(sada.getTime() - ROK_NEAKTIVNOG_GOSTA_MS);
  const neaktivniGosti = await baza
    .select({ id: igraci.id })
    .from(igraci)
    .where(and(eq(igraci.vrsta, 'gost'), lt(igraci.zadnjaAktivnost, granica)));
  const gostIds = neaktivniGosti.map((g) => g.id);
  if (gostIds.length === 0) return 0;

  const metrike = await baza
    .delete(misijeGostMetrici)
    .where(inArray(misijeGostMetrici.igracId, gostIds))
    .returning({ id: misijeGostMetrici.id });
  await baza
    .delete(misijeMigracijeGosta)
    .where(inArray(misijeMigracijeGosta.igracId, gostIds));
  return metrike.length;
}
