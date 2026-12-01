import { derived, writable } from 'svelte/store';

const KLJUC_POZADINE = 'kaladont_animirana_pozadina_v1';
const KLJUC_SUCELJA = 'kaladont_animacije_sucelja_v1';
const ATRIBUT_SUCELJA = 'data-animacije-sucelja';
const VRIJEDNOST_ISKLJUCENE = 'iskljucene';

function jeBrowser(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

/** Zadano uključeno; reduced motion ima prednost u UI sloju (padajuće riječi). */
export const animiranaPozadinaUkljucena = writable(true);

/** Spremljeni korisnički odabir animacija sučelja (neovisno o reduced motion). */
export const animacijeSuceljaUkljucene = writable(true);

/** OS prefers-reduced-motion; sinkronizira root layout. */
export const smanjenoKretanje = writable(false);

/**
 * True tek nakon klijentske inicijalizacije postavke i prvog synca reduced motiona.
 * JS potrošači ne smiju pokretati efekte dok je false.
 */
export const animacijeSuceljaSpremne = writable(false);

/** Efektivna dozvola: spremno && korisnički odabir && !reduced motion. */
export const animacijeSuceljaDopustene = derived(
  [animacijeSuceljaSpremne, animacijeSuceljaUkljucene, smanjenoKretanje],
  ([$spremne, $odabir, $reduced]) => $spremne && $odabir && !$reduced,
);

/** Ručni odabir kada localStorage nije dostupan — re-init ne smije pregaziti. */
let sesijskaPreferencijaBezPohrane: boolean | null = null;

function primijeniAtributSucelja(ukljucene: boolean): void {
  if (!jeBrowser()) return;
  const root = document.documentElement;
  if (ukljucene) root.removeAttribute(ATRIBUT_SUCELJA);
  else root.setAttribute(ATRIBUT_SUCELJA, VRIJEDNOST_ISKLJUCENE);
}

function procitajBooleanIzPohrane(kljuc: string, zadano: boolean): boolean {
  try {
    const spremljeno = window.localStorage.getItem(kljuc);
    if (spremljeno === 'false') return false;
    if (spremljeno === 'true') return true;
  } catch {
    // Zadana vrijednost kad preglednik zabrani lokalnu pohranu.
  }
  return zadano;
}

export function inicijalizirajAnimacijuPozadine(): void {
  if (typeof window === 'undefined') return;
  animiranaPozadinaUkljucena.set(procitajBooleanIzPohrane(KLJUC_POZADINE, true));
}

export function postaviAnimiranuPozadinu(ukljucena: boolean): void {
  animiranaPozadinaUkljucena.set(ukljucena);

  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KLJUC_POZADINE, String(ukljucena));
  } catch {
    // Promjena vrijedi do zatvaranja stranice i bez dostupne lokalne pohrane.
  }
}

export function inicijalizirajAnimacijeSucelja(): void {
  if (!jeBrowser()) return;

  if (sesijskaPreferencijaBezPohrane !== null) {
    primijeniAtributSucelja(sesijskaPreferencijaBezPohrane);
    animacijeSuceljaUkljucene.set(sesijskaPreferencijaBezPohrane);
    return;
  }

  const ukljucene = procitajBooleanIzPohrane(KLJUC_SUCELJA, true);
  primijeniAtributSucelja(ukljucene);
  animacijeSuceljaUkljucene.set(ukljucene);
}

export function postaviAnimacijeSucelja(ukljucene: boolean): void {
  if (!jeBrowser()) return;

  primijeniAtributSucelja(ukljucene);
  animacijeSuceljaUkljucene.set(ukljucene);

  try {
    window.localStorage.setItem(KLJUC_SUCELJA, String(ukljucene));
    sesijskaPreferencijaBezPohrane = null;
  } catch {
    sesijskaPreferencijaBezPohrane = ukljucene;
  }
}

export function postaviSmanjenoKretanje(reduced: boolean): void {
  if (!jeBrowser()) return;
  smanjenoKretanje.set(reduced);
}

/** Poziva root layout nakon init postavke i prvog synca prefers-reduced-motion. */
export function oznaciAnimacijeSuceljaSpremnima(): void {
  if (!jeBrowser()) return;
  animacijeSuceljaSpremne.set(true);
}

/** Samo za Vitest — vraća module u početno stanje. */
export function __resetirajAnimacijeZaTestove(): void {
  sesijskaPreferencijaBezPohrane = null;
  animiranaPozadinaUkljucena.set(true);
  animacijeSuceljaUkljucene.set(true);
  smanjenoKretanje.set(false);
  animacijeSuceljaSpremne.set(false);
  if (typeof document !== 'undefined') {
    document.documentElement.removeAttribute(ATRIBUT_SUCELJA);
  }
}
