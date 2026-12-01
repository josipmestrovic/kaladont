import { derived, writable } from 'svelte/store';

const KLJUC_POZADINE = 'kaladont_animirana_pozadina_v1';
const KLJUC_SUCELJA = 'kaladont_animacije_sucelja_v1';
const ATRIBUT_SUCELJA = 'data-animacije-sucelja';
const VRIJEDNOST_ISKLJUCENE = 'iskljucene';

/** Zadano uključeno; reduced motion ima prednost u UI sloju (padajuće riječi). */
export const animiranaPozadinaUkljucena = writable(true);

/** Spremljeni korisnički odabir animacija sučelja (neovisno o reduced motion). */
export const animacijeSuceljaUkljucene = writable(true);

/** OS prefers-reduced-motion; sinkronizira root layout. */
export const smanjenoKretanje = writable(false);

/** Efektivna dozvola: korisnički odabir && !reduced motion. */
export const animacijeSuceljaDopustene = derived(
  [animacijeSuceljaUkljucene, smanjenoKretanje],
  ([$odabir, $reduced]) => $odabir && !$reduced,
);

/** Ručni odabir kada localStorage nije dostupan — re-init ne smije pregaziti. */
let sesijskaPreferencijaBezPohrane: boolean | null = null;

function primijeniAtributSucelja(ukljucene: boolean): void {
  if (typeof document === 'undefined') return;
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
  if (typeof window === 'undefined') return;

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
  primijeniAtributSucelja(ukljucene);
  animacijeSuceljaUkljucene.set(ukljucene);

  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KLJUC_SUCELJA, String(ukljucene));
    sesijskaPreferencijaBezPohrane = null;
  } catch {
    sesijskaPreferencijaBezPohrane = ukljucene;
  }
}

export function postaviSmanjenoKretanje(reduced: boolean): void {
  smanjenoKretanje.set(reduced);
}

/** Samo za Vitest — vraća module u početno stanje. */
export function __resetirajAnimacijeZaTestove(): void {
  sesijskaPreferencijaBezPohrane = null;
  animiranaPozadinaUkljucena.set(true);
  animacijeSuceljaUkljucene.set(true);
  smanjenoKretanje.set(false);
  if (typeof document !== 'undefined') {
    document.documentElement.removeAttribute(ATRIBUT_SUCELJA);
  }
}
