/**
 * Prijelazni prikaz odbrojavanja + SFX gate (#177 Commit 3).
 * Komponente samo prikazuju; ne odlučuju o ishodu igre.
 */

import type { FazaOdbrojavanja } from './dijagnostika-odbrojavanja.js';
import {
  dohvatiPomakSataMs,
  preostaloDoIso,
  sekundaPrijelaza,
  uhvatiSidroSata,
  uskladiPrikazanuSekundu,
  type SidroSata,
} from './klijentski-sat.js';

const odsviraniTickovi = new Set<string>();
const odsviranaUpozorenja = new Set<string>();

export function kljucOdbrojavanjeTicka(ulaz: {
  partijaId: string;
  faza: FazaOdbrojavanja | string;
  deadlineIso: string;
  sekunda: number;
}): string {
  return `${ulaz.partijaId}|${ulaz.faza}|${ulaz.deadlineIso}|${ulaz.sekunda}`;
}

export function kljucPredIstek(ulaz: { partijaId: string; turnToken: string }): string {
  return `${ulaz.partijaId}|${ulaz.turnToken}|pred-istek`;
}

/** Označi i vrati true samo prvi put za taj ključ. */
export function smijePustitiOdbrojavanjeTick(kljuc: string): boolean {
  if (!kljuc || odsviraniTickovi.has(kljuc)) return false;
  odsviraniTickovi.add(kljuc);
  return true;
}

export function smijePustitiPredIstek(ulaz: { partijaId: string; turnToken: string }): boolean {
  if (!ulaz.partijaId || !ulaz.turnToken) return false;
  const kljuc = kljucPredIstek(ulaz);
  if (odsviranaUpozorenja.has(kljuc)) return false;
  odsviranaUpozorenja.add(kljuc);
  return true;
}

export function resetirajOdbrojavanjeZvukoveZaPartiju(partijaId?: string): void {
  if (!partijaId) {
    odsviraniTickovi.clear();
    odsviranaUpozorenja.clear();
    return;
  }
  const pref = `${partijaId}|`;
  for (const k of [...odsviraniTickovi]) {
    if (k.startsWith(pref)) odsviraniTickovi.delete(k);
  }
  for (const k of [...odsviranaUpozorenja]) {
    if (k.startsWith(pref)) odsviranaUpozorenja.delete(k);
  }
}

export function resetirajOdbrojavanjeZvukoveZaTestove(): void {
  odsviraniTickovi.clear();
  odsviranaUpozorenja.clear();
}

export type PrijelazniTick = {
  preostaloMs: number;
  /** Izračunata sekunda (ceil); null = rok istekao. */
  izracunata: number | null;
  /** Non-increasing prikaz unutar faze. */
  prikazana: number | null;
};

export function izracunajPrijelazniTick(ulaz: {
  deadlineIso: string;
  maxSek: number;
  prikazana: number | null;
  sidro: SidroSata;
  sadaMonotonicMs: number;
  pomakSataMs?: number;
}): PrijelazniTick {
  const pomakSataMs = ulaz.pomakSataMs ?? dohvatiPomakSataMs();
  const preostaloMs = preostaloDoIso({
    istekIso: ulaz.deadlineIso,
    pomakSataMs,
    sadaMonotonicMs: ulaz.sadaMonotonicMs,
    bazaMonotonicMs: ulaz.sidro.bazaMonotonicMs,
    bazaWallMs: ulaz.sidro.bazaWallMs,
  });
  const izracunata = sekundaPrijelaza(preostaloMs, ulaz.maxSek);
  const prikazana = uskladiPrikazanuSekundu({ izracunata, prikazana: ulaz.prikazana });
  return { preostaloMs, izracunata, prikazana };
}

/** Sidro + živi pomak za potrošače intervala. */
export function novoSidroOdbrojavanja(): SidroSata {
  return uhvatiSidroSata({
    monotonicMs: performance.now(),
    wallMs: Date.now(),
  });
}
