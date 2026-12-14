import { sql } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { ocjeneRecenzija } from '../baza/shema.js';

export const KATEGORIJE_OCJENE = [
  { kljuc: 'pravila', kategorija: 'pravila' },
  { kljuc: 'rjecnik', kategorija: 'rjecnik' },
  { kljuc: 'vrijemePoteza', kategorija: 'vrijeme_poteza' },
  { kljuc: 'snalazenjeUAplikaciji', kategorija: 'snalazenje_u_aplikaciji' },
  { kljuc: 'brzinaUcitavanja', kategorija: 'brzina_ucitavanja' },
  { kljuc: 'gamifikacija', kategorija: 'gamifikacija' },
] as const;

export type KljucOcjeneRecenzije = (typeof KATEGORIJE_OCJENE)[number]['kljuc'];

export interface JavnaOcjena {
  prosjek: number;
  brojOcjena: number;
  brojRecenzija: number;
}

/** Jedna decimala, ista vrijednost ide na stranicu i u Schema.org. */
export function prosjekOcjena(zbroj: number, broj: number): number | null {
  if (!Number.isFinite(zbroj) || !Number.isFinite(broj) || broj <= 0) return null;
  return Math.round((zbroj / broj) * 10) / 10;
}

export async function dohvatiJavnuOcjenu(): Promise<JavnaOcjena | null> {
  const [red] = await baza
    .select({
      brojOcjena: sql<number>`count(*)::int`,
      brojRecenzija: sql<number>`count(distinct ${ocjeneRecenzija.povratnaId})::int`,
      zbroj: sql<number>`coalesce(sum(${ocjeneRecenzija.ocjena}), 0)::int`,
    })
    .from(ocjeneRecenzija);
  const brojOcjena = Number(red?.brojOcjena ?? 0);
  const brojRecenzija = Number(red?.brojRecenzija ?? 0);
  const prosjek = prosjekOcjena(Number(red?.zbroj ?? 0), brojOcjena);
  if (prosjek === null || brojRecenzija <= 0) return null;
  return { prosjek, brojOcjena, brojRecenzija };
}
