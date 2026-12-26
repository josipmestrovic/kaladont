/** Raspored spawna i pauze bočnih riječi — čista logika za testove i komponentu. */
import { INTERVAL_BOCNIH_RIJECI_MS } from './padajuce-rijeci-tempo.js';

export const PRAG_DUGE_PAUZE_MS = 8000;
export const MIN_RAZMAK_ULAZA_PX = 120;

export interface SatKolone {
  satMs: number;
  zadnjiZidniMs: number;
  pauzirano: boolean;
  pauzaPocelaZidniMs: number | null;
}

export function stvoriSatKolone(sadaZidniMs: number): SatKolone {
  return {
    satMs: 0,
    zadnjiZidniMs: sadaZidniMs,
    pauzirano: false,
    pauzaPocelaZidniMs: null,
  };
}

export function osvjeziSat(sat: SatKolone, sadaZidniMs: number): number {
  if (!sat.pauzirano) {
    sat.satMs += Math.max(0, sadaZidniMs - sat.zadnjiZidniMs);
  }
  sat.zadnjiZidniMs = sadaZidniMs;
  return sat.satMs;
}

export function pauzirajSat(sat: SatKolone, sadaZidniMs: number): void {
  osvjeziSat(sat, sadaZidniMs);
  sat.pauzirano = true;
  sat.pauzaPocelaZidniMs = sadaZidniMs;
}

export function nastaviSat(sat: SatKolone, sadaZidniMs: number): number {
  const trajanjePauzeMs =
    sat.pauzaPocelaZidniMs === null ? 0 : Math.max(0, sadaZidniMs - sat.pauzaPocelaZidniMs);
  sat.pauzirano = false;
  sat.pauzaPocelaZidniMs = null;
  sat.zadnjiZidniMs = sadaZidniMs;
  return trajanjePauzeMs;
}

export function trebaResetiratiKolonu(trajanjePauzeMs: number): boolean {
  return trajanjePauzeMs >= PRAG_DUGE_PAUZE_MS;
}

export function odgodaNakonPauze(
  preostaloMs: number,
  intervalMs: number = INTERVAL_BOCNIH_RIJECI_MS,
): number {
  return Math.max(preostaloMs, intervalMs);
}

export function smijeSpawnati(
  satMs: number,
  zadnjiSpawnSatMs: number,
  intervalMs: number = INTERVAL_BOCNIH_RIJECI_MS,
): boolean {
  return satMs - zadnjiSpawnSatMs >= intervalMs;
}

export function ulazSlobodan(
  polozajiY: readonly number[],
  minRazmakPx: number = MIN_RAZMAK_ULAZA_PX,
): boolean {
  return polozajiY.every((y) => y >= minRazmakPx);
}

export function procijenjeniY(
  starostMs: number,
  brzinaPxPoSekundi: number,
  pocetniY = -40,
): number {
  return pocetniY + (starostMs / 1000) * brzinaPxPoSekundi;
}
