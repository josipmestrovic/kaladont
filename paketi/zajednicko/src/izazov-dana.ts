/**
 * Izazov dana: jedan deterministički featured izazov po kalendarskom danu Europe/Zagreb.
 * Pool su izazovi s dodatnim uvjetom (bez varijante `obicni`).
 */
import { lokalniDatumIso } from './aktivni-dani.js';
import {
  KATALOG_IZAZOVA,
  definicijaIzazova,
  type DefinicijaIzazova,
  type IdIzazova,
  type VarijantaIzazova,
} from './izazovi.js';

export const XP_IZAZOV_DANA = 200;

export const VARIJANTE_IZAZOVA_DANA = [
  'brzi',
  'duge_rijeci',
  'bez_pogreske',
  'zavrsni',
] as const satisfies readonly VarijantaIzazova[];

const VARIJANTE_DANA = new Set<VarijantaIzazova>(VARIJANTE_IZAZOVA_DANA);

/** Stabilan pool od 48 izazova, sortiran po rednom broju kataloga. */
export const POOL_IZAZOVA_DANA: readonly DefinicijaIzazova[] = KATALOG_IZAZOVA
  .filter((d) => VARIJANTE_DANA.has(d.varijanta))
  .slice()
  .sort((a, b) => a.redniBroj - b.redniBroj);

export interface IzazovDanaDto {
  lokalniDatum: string;
  challengeId: IdIzazova;
  naziv: string;
  level: DefinicijaIzazova['level'];
  format: DefinicijaIzazova['format'];
  varijanta: DefinicijaIzazova['varijanta'];
  opisCilja: string;
  xpBonusa: typeof XP_IZAZOV_DANA;
  dovrsenDanas: boolean;
  /** Kampanjski status na mapi; dnevni start smije zaobići `zakljucan`. */
  statusKataloga: 'zakljucan' | 'dostupan' | 'zavrsen';
}

export interface DnevniXpSettlement {
  nominal: number;
  awarded: number;
  upravoDodijeljen: boolean;
}

/** FNV-1a 32-bit; isti ulaz daje isti indeks na svakom Node procesu. */
export function fnv1a32(tekst: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < tekst.length; i += 1) {
    hash ^= tekst.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function izazovDanaZaDatum(lokalniDatum: string): DefinicijaIzazova {
  if (POOL_IZAZOVA_DANA.length === 0) {
    throw new Error('Pool Izazova dana je prazan.');
  }
  const indeks = fnv1a32(`izazov-dana:${lokalniDatum}`) % POOL_IZAZOVA_DANA.length;
  return POOL_IZAZOVA_DANA[indeks]!;
}

export function izazovDanaZaTrenutak(trenutak: Date): DefinicijaIzazova {
  return izazovDanaZaDatum(lokalniDatumIso(trenutak));
}

export function jeIzazovDanaZaDatum(challengeId: string, lokalniDatum: string): boolean {
  return izazovDanaZaDatum(lokalniDatum).id === challengeId;
}

export function definicijaIzazovaDana(challengeId: IdIzazova): DefinicijaIzazova {
  return definicijaIzazova(challengeId);
}
