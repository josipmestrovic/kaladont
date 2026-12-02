/** Čista logika roka poteza (#142 F); preostalo dijeli klijentski sat (#177). */

import { preostaloDoIso } from './klijentski-sat.js';

export function normalizirajIstekPotezaIso(vrijednost: string | null | undefined): string | null {
  if (vrijednost == null) return null;
  if (vrijednost === '') return null;
  return vrijednost;
}

/** Valjan ISO rok za mobilni timer-prikaz (trim + Date.parse). Ne mijenja normalizirajIstekPotezaIso. */
export function jeValjaniIstekIsoZaMobilniPrikaz(iso: string | null | undefined): boolean {
  if (iso == null) return false;
  const trimano = iso.trim();
  if (trimano === '') return false;
  return Number.isFinite(Date.parse(trimano));
}

export function timerAktivanIzSnimke(ulaz: {
  timerAktivan?: boolean;
  istekPotezaIso: string | null | undefined;
  trajanjePotezaSek?: number | null;
  faza?: string | null;
}): boolean {
  if (typeof ulaz.timerAktivan === 'boolean') return ulaz.timerAktivan;
  if (ulaz.faza === 'sustav_bira' || ulaz.faza === 'zavrsena') return false;
  if (ulaz.trajanjePotezaSek === 0) return false;
  return normalizirajIstekPotezaIso(ulaz.istekPotezaIso) !== null;
}

/**
 * #178: prihvaćena riječ bez igrivog poteza (mrtva/Kaladont/dokaz).
 * Eksplicitni `predajePotez` ima prednost; bez polja ostaje stara heuristika (#142 F).
 */
export function jePrijelazBezPoteza(ulaz: {
  predajePotez?: boolean;
  timerAktivan: boolean;
  trajanjePotezaSek: number;
  istekPotezaIso: string | null;
}): boolean {
  if (typeof ulaz.predajePotez === 'boolean') return !ulaz.predajePotez;
  return !ulaz.timerAktivan && ulaz.trajanjePotezaSek !== 0 && ulaz.istekPotezaIso === null;
}

/** Preostalo ms iz apsolutnog roka i pomaka sata; 0 ne znači eliminaciju. */
export function preostaloMsPoteza(ulaz: {
  istekIso: string;
  pomakSataMs: number;
  sadaMonotonicMs: number;
  bazaMonotonicMs: number;
  bazaWallMs: number;
}): number {
  return preostaloDoIso(ulaz);
}
