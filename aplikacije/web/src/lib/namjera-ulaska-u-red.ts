/**
 * Namjera / aktivni pokušaj ulaska u Brzu igru (#208).
 * Layout blokira popstate na `/red`; cold-open i refresh smiju ući u red.
 * Aktivni pokušaj u sessionStorage preživljava refresh prije prvog ACK-a.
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

/**
 * Pozovi neposredno prije namjernog goto/linka na `/red`.
 * Odmah označi aktivni pokušaj — refresh prije ACK-a ne smije izgubiti kontekst.
 */
export function postaviNamjeruUlaskaURed(): void {
  namjeraUlaska = true;
  zapisiAktivniPokusajUSession(true);
}

/** Jednokratno potroši in-memory namjeru (mount `/red`). */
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

/**
 * Smije li mount `/red` emitirati `red:udji`.
 * Cold-open (tip enter/goto) dopušta join i bez flaga — layout već blokira popstate.
 * Flagovi štite refresh i CTA prije ACK-a.
 */
export function smijeUcitiURed(ulaz: {
  imaNamjeru: boolean;
  imaAktivniPokusaj: boolean;
  /** true = puni cold-open / SPA goto (ne popstate). */
  dopustiColdOpen?: boolean;
}): boolean {
  if (ulaz.imaNamjeru || ulaz.imaAktivniPokusaj) return true;
  return ulaz.dopustiColdOpen === true;
}

/** Samo za testove. */
export function resetirajNamjeruUlaskaURedZaTestove(): void {
  namjeraUlaska = false;
  zapisiAktivniPokusajUSession(false);
}
