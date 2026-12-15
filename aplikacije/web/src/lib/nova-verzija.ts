export type NacinPuneVerzije = 'href' | 'reload';

/**
 * Kad je deploy ostavio staru verziju u pregledniku, sljedeća navigacija
 * ide punim učitavanjem. Isti dokument (npr. pushState) ne prekida igru.
 * Popstate je URL već promijenio, pa dodjela `location.href` ne učitava ponovo.
 */
export function nacinPuneVerzije(ulaz: {
  novaVerzija: boolean;
  willUnload: boolean;
  tip: string;
  odrediste: string | undefined;
  trenutno: string | undefined;
}): NacinPuneVerzije | null {
  if (!ulaz.novaVerzija || ulaz.willUnload || !ulaz.odrediste) return null;
  if (ulaz.trenutno && bezOznake(ulaz.odrediste) === bezOznake(ulaz.trenutno)) return null;
  return ulaz.tip === 'popstate' ? 'reload' : 'href';
}

/** Puni reload ide tek nakon što zaštita izlaska i povratak na naslovnicu kažu da navigacija stoji. */
export function smijePunoUcitati(ulaz: {
  nacin: NacinPuneVerzije | null;
  otkazano: boolean;
  povratakNaNaslovnicu: boolean;
}): boolean {
  if (!ulaz.nacin || ulaz.otkazano) return false;
  if (ulaz.nacin === 'reload' && ulaz.povratakNaNaslovnicu) return false;
  return true;
}

function bezOznake(href: string): string {
  try {
    const url = new URL(href);
    url.hash = '';
    return url.href;
  } catch {
    return href.split('#')[0] ?? href;
  }
}
