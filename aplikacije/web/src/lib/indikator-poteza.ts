/** Prikaz indikatora poteza samo u živoj aktivnoj fazi partije. */

export const TEKST_TI_SI_NA_REDU = 'TI SI NA REDU';
export const TEKST_NA_REDU = 'Na redu!';
export const TEKST_TVOJ_RED = 'TVOJ RED';

export function jeAktivnaFazaGameplaya(ulaz: {
  prikazRutePartije: string | null | undefined;
  gameplayZavrsen: boolean;
}): boolean {
  return ulaz.prikazRutePartije === 'aktivna' && ulaz.gameplayZavrsen === false;
}

export function tekstDesktopLabeleSjedala(ulaz: {
  aktivnaFaza: boolean;
  aktivno: boolean;
  jeLokalni: boolean;
  eliminiran: boolean;
  pobjednik: boolean;
}): string {
  if (ulaz.eliminiran) return 'Ispao';
  if (ulaz.pobjednik) return 'Pobjednik';
  if (ulaz.aktivno && ulaz.aktivnaFaza && ulaz.jeLokalni) return TEKST_TI_SI_NA_REDU;
  return TEKST_NA_REDU;
}

export function tekstMobilneLabeleLokalnogSjedala(ulaz: {
  aktivnaFaza: boolean;
  aktivno: boolean;
  jeLokalni: boolean;
}): string | null {
  if (ulaz.aktivnaFaza && ulaz.aktivno && ulaz.jeLokalni) return TEKST_TI_SI_NA_REDU;
  return null;
}

export function tekstMobilnogOverlayReda(aktivnaFaza: boolean): string {
  return aktivnaFaza ? TEKST_TI_SI_NA_REDU : TEKST_TVOJ_RED;
}

export function timerJePojacanNaLokalnomAvataru(ulaz: {
  aktivnaFaza: boolean;
  lokalniNaPotezu: boolean;
  sjedaloJeLokalno: boolean;
}): boolean {
  return ulaz.aktivnaFaza && ulaz.lokalniNaPotezu && ulaz.sjedaloJeLokalno;
}
