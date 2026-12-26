import { and, asc, eq } from 'drizzle-orm';
import {
  oziviMetrikeMisijaIgre,
  type KontekstIzvoraMisije,
  type MetrikeMisijaIgre,
} from 'zajednicko';
import { misijeGostMetrici } from '../baza/shema.js';
import { osigurajStanjeMisija } from './stanje.js';
import type { MisijeSatRng, MisijeTx } from './tipovi.js';
import { zadaniSatRng } from './tipovi.js';

type MetrikeZaPohranu = Omit<MetrikeMisijaIgre, 'zavrsenoU'> & { zavrsenoU: string };

function serijalizirajMetrike(metrike: MetrikeMisijaIgre): MetrikeZaPohranu {
  return {
    ...metrike,
    zavrsenoU: metrike.zavrsenoU.toISOString(),
  };
}

export function deserijalizirajMetrike(sirove: unknown): MetrikeMisijaIgre | null {
  if (!sirove || typeof sirove !== 'object') return null;
  const o = sirove as MetrikeZaPohranu;
  if (typeof o.izvorId !== 'string' || typeof o.igracId !== 'string') return null;
  if (typeof o.zavrsenoU !== 'string' && !(o.zavrsenoU as unknown instanceof Date)) return null;
  return oziviMetrikeMisijaIgre(o);
}

/**
 * Sprema pune metrike gostujuće igre i osigurava dodjele, bez misijskog XP-a.
 * Idempotentno po (igrac, kontekst, izvor).
 */
export async function spremiGostMetrikeMisija(
  tx: MisijeTx,
  metrike: MetrikeMisijaIgre,
  satRng: MisijeSatRng = zadaniSatRng,
): Promise<MetrikeMisijaIgre> {
  await osigurajStanjeMisija(tx, metrike.igracId, {
    sada: () => metrike.zavrsenoU,
    rng: satRng.rng,
  });
  await tx.insert(misijeGostMetrici).values({
    igracId: metrike.igracId,
    kontekstIzvora: metrike.kontekst,
    izvorId: metrike.izvorId,
    zavrsenoU: metrike.zavrsenoU,
    metrike: serijalizirajMetrike(metrike),
  }).onConflictDoNothing();
  // Napredak i dovršetak bez XP-a: dnevni slot se oslobađa, a migracija kasnije isplaćuje nagradu.
  const { primijeniJednuMetriku } = await import('./migracija-gosta.js');
  await primijeniJednuMetriku(tx, metrike, { isplatiXp: false });
  return (await dohvatiGostMetrikeMisija(tx, metrike.igracId, metrike.kontekst, metrike.izvorId)) ?? metrike;
}

export async function dohvatiGostMetrikeMisija(
  tx: MisijeTx,
  igracId: string,
  kontekst: KontekstIzvoraMisije,
  izvorId: string,
): Promise<MetrikeMisijaIgre | null> {
  const [red] = await tx.select().from(misijeGostMetrici).where(and(
    eq(misijeGostMetrici.igracId, igracId),
    eq(misijeGostMetrici.kontekstIzvora, kontekst),
    eq(misijeGostMetrici.izvorId, izvorId),
  )).limit(1);
  return red ? deserijalizirajMetrike(red.metrike) : null;
}

export async function dohvatiSveGostMetrikeMisija(
  tx: MisijeTx,
  igracId: string,
): Promise<MetrikeMisijaIgre[]> {
  const redovi = await tx.select().from(misijeGostMetrici).where(
    eq(misijeGostMetrici.igracId, igracId),
  ).orderBy(asc(misijeGostMetrici.zavrsenoU), asc(misijeGostMetrici.id));
  return redovi
    .map((red) => deserijalizirajMetrike(red.metrike))
    .filter((m): m is MetrikeMisijaIgre => m !== null);
}
