/**
 * Kad je deploy ostavio staru verziju u pregledniku, sljedeća navigacija
 * ide punim učitavanjem. Isti dokument (npr. pushState) ne prekida igru.
 */
export function hrefPuneVerzije(ulaz: {
  novaVerzija: boolean;
  willUnload: boolean;
  odrediste: string | undefined;
  trenutno: string | undefined;
}): string | null {
  if (!ulaz.novaVerzija || ulaz.willUnload || !ulaz.odrediste) return null;
  if (ulaz.trenutno && bezOznake(ulaz.odrediste) === bezOznake(ulaz.trenutno)) return null;
  return ulaz.odrediste;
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
