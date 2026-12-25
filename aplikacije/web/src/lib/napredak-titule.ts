/** Napredak titule Piskaralo do 10 javnih partija (N2+N3+N4). */
import { BROJ_PARTIJA_ZA_KALIBRACIJU } from 'zajednicko';

export function normalizirajBrojJavnihPartija(vrijednost: unknown): number | null {
  if (typeof vrijednost !== 'number' || !Number.isFinite(vrijednost) || vrijednost < 0) {
    return null;
  }
  return Math.floor(vrijednost);
}

/** Profil: `odigraneJavne`, inače `dnk.odigrano`. Nepouzdan broj → null. */
export function odigraneJavneZaTitulu(ulaz: {
  odigraneJavne?: number;
  dnkOdigrano?: number;
}): number | null {
  const izProfila = normalizirajBrojJavnihPartija(ulaz.odigraneJavne);
  if (izProfila !== null) return izProfila;
  return normalizirajBrojJavnihPartija(ulaz.dnkOdigrano);
}

export function preostaloDoTitule(odigraneJavne: unknown): number | null {
  const n = normalizirajBrojJavnihPartija(odigraneJavne);
  if (n === null) return null;
  return Math.max(0, BROJ_PARTIJA_ZA_KALIBRACIJU - n);
}

/** Hrvatska deklinacija: 1 igra, 2–4 igre, 5+ igara (uz iznimke 11–14). */
export function oblikIgara(n: number): 'igra' | 'igre' | 'igara' {
  const zadnjeDvije = Math.abs(n) % 100;
  const zadnja = Math.abs(n) % 10;
  if (zadnja === 1 && zadnjeDvije !== 11) return 'igra';
  if (zadnja >= 2 && zadnja <= 4 && (zadnjeDvije < 12 || zadnjeDvije > 14)) return 'igre';
  return 'igara';
}

export function tekstNapretkaTitule(odigraneJavne: unknown): string | null {
  const n = normalizirajBrojJavnihPartija(odigraneJavne);
  if (n === null || n >= BROJ_PARTIJA_ZA_KALIBRACIJU) return null;
  const preostalo = BROJ_PARTIJA_ZA_KALIBRACIJU - n;
  return `Sada si Piskaralo, fali ti još ${preostalo} ${oblikIgara(preostalo)} da otključaš titulu`;
}

export function prikaziNapredakTituleNaZavrsetku(ulaz: {
  fazaRezultati: boolean;
  jeTutorial: boolean;
  jeTrening: boolean;
  jePrivatna: boolean;
  jeIzazov: boolean;
  odigrano: unknown;
}): boolean {
  if (!ulaz.fazaRezultati || ulaz.jeTutorial || ulaz.jeTrening || ulaz.jePrivatna || ulaz.jeIzazov) {
    return false;
  }
  return tekstNapretkaTitule(ulaz.odigrano) !== null;
}
