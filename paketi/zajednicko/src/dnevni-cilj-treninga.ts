/**
 * Dnevni cilj treninga: „Odigraj 1 trening danas” (+50 XP jednom po Europe/Zagreb danu).
 */
import { lokalniDatumIso } from './aktivni-dani.js';

export const XP_DNEVNI_CILJ_TRENINGA = 50;

export interface DnevniCiljTreningaDto {
  lokalniDatum: string;
  ispunjen: boolean;
  xpBonusa: typeof XP_DNEVNI_CILJ_TRENINGA;
  /** true samo na završetku koji je upravo ispunio cilj. */
  upravoIspunjen: boolean;
  xpNominal: number;
  xpAwarded: number;
}

export function lokalniDatumDnevnogCilja(trenutak: Date = new Date()): string {
  return lokalniDatumIso(trenutak);
}

/** Prirodni kraj treninga: pobjeda ili poraz. Izlazak (`prekid`) i tehnički prekid ne broje. */
export function treningKvalificiraZaDnevniCilj(razlogIspadanja: string | null | undefined): boolean {
  return razlogIspadanja !== 'prekid';
}
