/**
 * Ciljane poveznice leksemskih grupa (#199).
 * Bez širokog stemanja — samo potvrđeni parovi koji u hrLexu imaju različite leme,
 * a u igri se trebaju trošiti zajedno.
 */
import { eq, inArray } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { operativnePrimjene, rijeci } from '../baza/shema.js';
import type { MisijeTx } from '../misije/tipovi.js';

/** Bump ključa = ponovna idempotentna dopuna na postojećim bazama. */
export const KLJUC_POVEZANIH_LEKSEMA = 'rjecnik-povezane-lekseme-v1';

/**
 * Oblik dobiva zajedničku grupu leme (rucno + grupe).
 * Igra leme troši tu grupu → oblik je blokiran; igra oblika troši i lemu → lema blokirana.
 */
export const POVEZANE_LEKSEME_V1: readonly {
  lemaOblik: string;
  povezaniOblik: string;
  kljucGrupe: string;
}[] = [
  {
    lemaOblik: 'njegovatelj',
    povezaniOblik: 'njegovateljica',
    kljucGrupe: 'imenica:njegovatelj',
  },
];

type Izvrsitelj = MisijeTx | typeof baza;

function unija(lista: readonly string[], kljuc: string): string[] {
  if (lista.includes(kljuc)) return [...lista];
  return [...lista, kljuc];
}

export async function uskladiPovezaneLekseme(db: Izvrsitelj = baza): Promise<
  { preskoceno: true } | { preskoceno: false; azurirano: number }
> {
  const [vec] = await db
    .select({ kljuc: operativnePrimjene.kljuc })
    .from(operativnePrimjene)
    .where(eq(operativnePrimjene.kljuc, KLJUC_POVEZANIH_LEKSEMA))
    .limit(1);
  if (vec) return { preskoceno: true };

  const oblici = [...new Set(POVEZANE_LEKSEME_V1.flatMap((p) => [p.lemaOblik, p.povezaniOblik]))];
  const redovi = oblici.length
    ? await db
      .select({
        rijec: rijeci.rijec,
        grupe: rijeci.grupe,
        rucnoDodaneGrupe: rijeci.rucnoDodaneGrupe,
        aktivna: rijeci.aktivna,
      })
      .from(rijeci)
      .where(inArray(rijeci.rijec, oblici))
    : [];
  const poRijeci = new Map(redovi.map((r) => [r.rijec, r]));

  let azurirano = 0;
  for (const par of POVEZANE_LEKSEME_V1) {
    const lema = poRijeci.get(par.lemaOblik);
    const oblik = poRijeci.get(par.povezaniOblik);
    if (!lema?.aktivna || !oblik?.aktivna) continue;

    // Lema mora sadržavati kanonski ključ (obično već ima).
    if (!lema.grupe.includes(par.kljucGrupe) || !lema.rucnoDodaneGrupe.includes(par.kljucGrupe)) {
      const grupe = unija(lema.grupe, par.kljucGrupe);
      const rucno = unija(lema.rucnoDodaneGrupe, par.kljucGrupe);
      if (grupe.length !== lema.grupe.length || rucno.length !== lema.rucnoDodaneGrupe.length) {
        await db.update(rijeci).set({ grupe, rucnoDodaneGrupe: rucno }).where(eq(rijeci.rijec, par.lemaOblik));
        azurirano += 1;
        lema.grupe = grupe;
        lema.rucnoDodaneGrupe = rucno;
      }
    }

    const grupeOblik = unija(oblik.grupe, par.kljucGrupe);
    const rucnoOblik = unija(oblik.rucnoDodaneGrupe, par.kljucGrupe);
    if (grupeOblik.length !== oblik.grupe.length || rucnoOblik.length !== oblik.rucnoDodaneGrupe.length) {
      await db
        .update(rijeci)
        .set({ grupe: grupeOblik, rucnoDodaneGrupe: rucnoOblik })
        .where(eq(rijeci.rijec, par.povezaniOblik));
      azurirano += 1;
      oblik.grupe = grupeOblik;
      oblik.rucnoDodaneGrupe = rucnoOblik;
    }
  }

  await db.insert(operativnePrimjene).values({
    kljuc: KLJUC_POVEZANIH_LEKSEMA,
    napomena: `parova=${POVEZANE_LEKSEME_V1.length};azurirano=${azurirano}`,
  }).onConflictDoNothing();

  return { preskoceno: false, azurirano };
}

/** Čista pomoć za testove: grupe nakon primjene poveznice (bez baze). */
export function grupeNakonPoveznice(
  rijec: string,
  postojece: readonly string[],
  parovi: typeof POVEZANE_LEKSEME_V1 = POVEZANE_LEKSEME_V1,
): string[] {
  let rezultat = [...postojece];
  for (const par of parovi) {
    if (rijec === par.lemaOblik || rijec === par.povezaniOblik) {
      rezultat = unija(rezultat, par.kljucGrupe);
    }
  }
  return rezultat;
}
