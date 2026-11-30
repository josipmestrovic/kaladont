/**
 * Ciljane poveznice leksemskih grupa (#199).
 * Bez širokog stemanja — samo potvrđeni parovi koji u hrLexu imaju različite leme,
 * a u igri se trebaju trošiti zajedno (svi aktivni oblici obje grupe).
 */
import { eq, or, sql } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { operativnePrimjene, rijeci } from '../baza/shema.js';
import type { MisijeTx } from '../misije/tipovi.js';

/** Bump ključa = ponovna idempotentna dopuna na postojećim bazama. */
export const KLJUC_POVEZANIH_LEKSEMA = 'rjecnik-povezane-lekseme-v2';

/**
 * Ciljna grupa (`kljucGrupe`) se dodaje svim aktivnim oblicima koji pripadaju
 * lemi ili povezanoj lemi (`kljucIzvorneGrupe`), uključujući padeže/množine.
 */
export const POVEZANE_LEKSEME_V1: readonly {
  lemaOblik: string;
  povezaniOblik: string;
  kljucGrupe: string;
  /** Izvorna hrLex grupa povezanog oblika (npr. imenica:njegovateljica). */
  kljucIzvorneGrupe: string;
}[] = [
  {
    lemaOblik: 'njegovatelj',
    povezaniOblik: 'njegovateljica',
    kljucGrupe: 'imenica:njegovatelj',
    kljucIzvorneGrupe: 'imenica:njegovateljica',
  },
];

type Izvrsitelj = MisijeTx | typeof baza;

function unija(lista: readonly string[], kljuc: string): string[] {
  if (lista.includes(kljuc)) return [...lista];
  return [...lista, kljuc];
}

/** Treba li oblik dobiti zajednički ključ (po riječi ili postojećim grupama). */
export function trebaDodatiPoveznicu(
  rijec: string,
  postojeceGrupe: readonly string[],
  par: (typeof POVEZANE_LEKSEME_V1)[number],
): boolean {
  if (postojeceGrupe.includes(par.kljucGrupe)) return false;
  if (rijec === par.lemaOblik || rijec === par.povezaniOblik) return true;
  return postojeceGrupe.includes(par.kljucIzvorneGrupe) || postojeceGrupe.includes(par.kljucGrupe);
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

  let azurirano = 0;
  for (const par of POVEZANE_LEKSEME_V1) {
    const kandidati = await db
      .select({
        rijec: rijeci.rijec,
        grupe: rijeci.grupe,
        rucnoDodaneGrupe: rijeci.rucnoDodaneGrupe,
        aktivna: rijeci.aktivna,
      })
      .from(rijeci)
      .where(or(
        eq(rijeci.rijec, par.lemaOblik),
        eq(rijeci.rijec, par.povezaniOblik),
        sql`${par.kljucGrupe} = ANY(${rijeci.grupe})`,
        sql`${par.kljucIzvorneGrupe} = ANY(${rijeci.grupe})`,
      ));

    for (const red of kandidati) {
      if (!red.aktivna) continue;
      const grupe = unija(red.grupe, par.kljucGrupe);
      const rucno = unija(red.rucnoDodaneGrupe, par.kljucGrupe);
      if (grupe.length === red.grupe.length && rucno.length === red.rucnoDodaneGrupe.length) {
        continue;
      }
      await db
        .update(rijeci)
        .set({ grupe, rucnoDodaneGrupe: rucno })
        .where(eq(rijeci.rijec, red.rijec));
      azurirano += 1;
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
    if (trebaDodatiPoveznicu(rijec, rezultat, par) || rezultat.includes(par.kljucIzvorneGrupe)) {
      rezultat = unija(rezultat, par.kljucGrupe);
    }
  }
  return rezultat;
}
