/**
 * Prijelazni prikaz odbrojavanja + SFX gate (#177).
 * Odvojeno: stvarno preostaloMs, prikazana sekunda (non-increasing), evidencija zvukova.
 * Komponente samo prikazuju; ne odlučuju o ishodu igre.
 */

import type { FazaOdbrojavanja } from './dijagnostika-odbrojavanja.js';
import {
  dohvatiPomakSataMs,
  osigurajSidroSesije,
  preostaloDoIso,
  sekundaPrijelaza,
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

/**
 * Označi i vrati true samo prvi put za taj ključ.
 * Propuštene sekunde se ne nadoknađuju (zasebni ključ po sekundi).
 */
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

/** Čisti evidenciju za jednu partiju (ili sve). Sprječava rast Set-a između partija. */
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

export function brojEvidencijeZvukovaZaTestove(): {
  tickovi: number;
  upozorenja: number;
} {
  return { tickovi: odsviraniTickovi.size, upozorenja: odsviranaUpozorenja.size };
}

export type PrijelazniTick = {
  /** Stvarno preostalo (ms) prema zajedničkom satu. */
  preostaloMs: number;
  /** Izračunata sekunda (ceil); null = rok istekao. */
  izracunata: number | null;
  /** Non-increasing prikaz unutar faze — za UI. */
  prikazana: number | null;
};

export function izracunajPrijelazniTick(ulaz: {
  deadlineIso: string;
  maxSek: number;
  prikazana: number | null;
  /** Ako izostane, koristi sesijsko sidro. */
  sidro?: SidroSata;
  sadaMonotonicMs: number;
  pomakSataMs?: number;
}): PrijelazniTick {
  const sidro = ulaz.sidro ?? osigurajSidroSesije();
  const pomakSataMs = ulaz.pomakSataMs ?? dohvatiPomakSataMs();
  const preostaloMs = preostaloDoIso({
    istekIso: ulaz.deadlineIso,
    pomakSataMs,
    sadaMonotonicMs: ulaz.sadaMonotonicMs,
    bazaMonotonicMs: sidro.bazaMonotonicMs,
    bazaWallMs: sidro.bazaWallMs,
  });
  const izracunata = sekundaPrijelaza(preostaloMs, ulaz.maxSek);
  const prikazana = uskladiPrikazanuSekundu({ izracunata, prikazana: ulaz.prikazana });
  return { preostaloMs, izracunata, prikazana };
}

/** Lokalni UI rok (nije serverski ISO) — bez pomaka sata. */
export function izracunajLokalniPrijelazniTick(ulaz: {
  rokWallMs: number;
  maxSek: number;
  prikazana: number | null;
  sadaWallMs: number;
}): PrijelazniTick {
  const preostaloMs = Math.max(0, ulaz.rokWallMs - ulaz.sadaWallMs);
  const izracunata = sekundaPrijelaza(preostaloMs, ulaz.maxSek);
  const prikazana = uskladiPrikazanuSekundu({ izracunata, prikazana: ulaz.prikazana });
  return { preostaloMs, izracunata, prikazana };
}

/** Sesijsko sidro (ne novo sidro po komponenti). */
export function novoSidroOdbrojavanja(): SidroSata {
  return osigurajSidroSesije();
}
