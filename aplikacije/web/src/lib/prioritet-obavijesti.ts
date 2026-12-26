/**
 * Prioritet igračkih obavijesti (#349): kritične > nagrade > info.
 * Dok je kritični kanal vidljiv, nagrade i info čekaju.
 */
import type { StanjeVeze } from './stanje-veze.svelte.js';

export const Z_INDEX_STATUS_OBAVIJESTI = 1300;

const KRITICNA_STANJA_VEZE: readonly StanjeVeze[] = [
  'prekid',
  'ponovno_spajanje',
  'sesija_istekla',
  'druga_kartica',
];

export function vezaJeKriticna(ulaz: {
  stanje: StanjeVeze;
  partijaNedostupna?: boolean;
  obavijestIstekaSesije?: boolean;
}): boolean {
  if (ulaz.partijaNedostupna) return true;
  if (ulaz.obavijestIstekaSesije) return true;
  return KRITICNA_STANJA_VEZE.includes(ulaz.stanje);
}

export function kriticnaObavijestAktivna(ulaz: {
  vezaKriticna: boolean;
  identitetPromijenjen?: boolean;
  mobilnaGreskaVidljiva?: boolean;
}): boolean {
  return Boolean(ulaz.vezaKriticna || ulaz.identitetPromijenjen || ulaz.mobilnaGreskaVidljiva);
}

/** Nagrade i info ne izlaze na ekran dok traje kritična obavijest. */
export function nagradaIliInfoSmijeBitiVidljiva(kriticnaAktivna: boolean): boolean {
  return !kriticnaAktivna;
}

export function ariaLiveZaVezu(ulaz: {
  stanje: StanjeVeze;
  istekSesije: boolean;
  partijaNedostupna: boolean;
}): 'assertive' | 'polite' {
  if (ulaz.istekSesije || ulaz.partijaNedostupna) return 'assertive';
  if (ulaz.stanje === 'prekid' || ulaz.stanje === 'sesija_istekla' || ulaz.stanje === 'druga_kartica') {
    return 'assertive';
  }
  return 'polite';
}
