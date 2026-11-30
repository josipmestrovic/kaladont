/**
 * Jednokratna namjera ulaska u Brzu igru (#208).
 * Razlikuje CTA / Igraj opet od povijesnog Backa na `/red`.
 */

const KLJUC_AKTIVNI_POKUSAJ = 'kaladont-aktivni-red-v1';

let namjeraUlaska = false;
/** In-memory mirror — radi i kad sessionStorage nije dostupan (Vitest). */
let aktivniPokusajMemorija = false;

function procitajAktivniPokusajIzSession(): boolean {
  if (typeof sessionStorage === 'undefined') return aktivniPokusajMemorija;
  try {
    return sessionStorage.getItem(KLJUC_AKTIVNI_POKUSAJ) === '1';
  } catch {
    return aktivniPokusajMemorija;
  }
}

function zapisiAktivniPokusajUSession(aktivan: boolean): void {
  aktivniPokusajMemorija = aktivan;
  if (typeof sessionStorage === 'undefined') return;
  try {
    if (aktivan) sessionStorage.setItem(KLJUC_AKTIVNI_POKUSAJ, '1');
    else sessionStorage.removeItem(KLJUC_AKTIVNI_POKUSAJ);
  } catch {
    /* ignore */
  }
}

/** Pozovi neposredno prije namjernog goto/linka na `/red`. */
export function postaviNamjeruUlaskaURed(): void {
  namjeraUlaska = true;
}

/** Jednokratno potroši namjeru (mount `/red`). */
export function potrosiNamjeruUlaskaURed(): boolean {
  if (!namjeraUlaska) return false;
  namjeraUlaska = false;
  return true;
}

export function imaNamjeruUlaskaURed(): boolean {
  return namjeraUlaska;
}

/** Aktivni pokušaj u redu — preživljava refresh (sessionStorage + memorija). */
export function oznaciAktivniPokusajReda(): void {
  zapisiAktivniPokusajUSession(true);
}

export function ocistiAktivniPokusajReda(): void {
  zapisiAktivniPokusajUSession(false);
}

export function imaAktivniPokusajReda(): boolean {
  return procitajAktivniPokusajIzSession();
}

/** Smije li mount `/red` emitirati `red:udji`. */
export function smijeUcitiURed(ulaz: {
  imaNamjeru: boolean;
  imaAktivniPokusaj: boolean;
}): boolean {
  return ulaz.imaNamjeru || ulaz.imaAktivniPokusaj;
}

/** Samo za testove. */
export function resetirajNamjeruUlaskaURedZaTestove(): void {
  namjeraUlaska = false;
  zapisiAktivniPokusajUSession(false);
}
