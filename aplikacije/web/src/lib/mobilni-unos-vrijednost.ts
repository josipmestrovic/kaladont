/**
 * Kontrolirano prihvaćanje vrijednosti mobilnog unosa (#222 C02).
 * Jedino mjesto koje odlučuje smije li nastavak ući u aplikacijsko stanje.
 */

export type ImeKontekst = {
  partijaId: string;
  turnToken: string;
};

/** NFC + hr lowercase — ista pravila kao postojeći normalizirajUnos. */
export function normalizirajNastavak(tekst: string): string {
  return tekst.normalize('NFC').toLocaleLowerCase('hr-HR');
}

/**
 * Prihvati kandidat nastavka ili vrati null (odbijeno).
 * maxlength broji Unicode code pointove (kao maxlength atribut uz Array.from).
 */
export function prihvatiIzmjenuNastavka(ulaz: {
  mozeUrediti: boolean;
  kandidat: string;
  maxlength: number;
  imeUTijeku?: boolean;
}): string | null {
  if (!ulaz.mozeUrediti) return null;
  // Tijekom IME kompozicije ne upisujem međustanje u app stanje.
  if (ulaz.imeUTijeku) return null;
  const normaliziran = normalizirajNastavak(ulaz.kandidat);
  const max = Math.max(0, ulaz.maxlength);
  const znakovi = Array.from(normaliziran);
  if (znakovi.length > max) {
    return znakovi.slice(0, max).join('');
  }
  return normaliziran;
}

export function smijeZapocetiIme(ulaz: {
  mozeUrediti: boolean;
  partijaId: string | null | undefined;
  turnToken: string | null | undefined;
}): ImeKontekst | null {
  if (!ulaz.mozeUrediti) return null;
  const partijaId = ulaz.partijaId?.trim() || null;
  const turnToken = ulaz.turnToken?.trim() || null;
  if (!partijaId || !turnToken) return null;
  return { partijaId, turnToken };
}

/** Zakašnjeli compositionend nakon promjene poteza/partije. */
export function imeKontekstVrijedi(
  kontekst: ImeKontekst | null | undefined,
  partijaId: string | null | undefined,
  turnToken: string | null | undefined,
): boolean {
  if (!kontekst) return false;
  const p = partijaId?.trim() || null;
  const t = turnToken?.trim() || null;
  return kontekst.partijaId === p && kontekst.turnToken === t;
}

export function izracunajRestoreSelekciju(ulaz: {
  staraVrijednost: string;
  novaVrijednost: string;
  selectionStart: number | null;
  selectionEnd: number | null;
}): { start: number; end: number } {
  const start = ulaz.selectionStart ?? ulaz.novaVrijednost.length;
  const end = ulaz.selectionEnd ?? start;
  // Ako se duljina promijenila normalizacijom, pomakni granice proporcionalno u codepointima.
  const stari = Array.from(ulaz.staraVrijednost);
  const novi = Array.from(ulaz.novaVrijednost);
  const mapiraj = (indeks: number) => {
    const pre = Array.from(ulaz.staraVrijednost.slice(0, Math.max(0, indeks))).length;
    return novi.slice(0, Math.min(pre, novi.length)).join('').length;
  };
  if (ulaz.staraVrijednost === ulaz.novaVrijednost) {
    return {
      start: Math.min(start, ulaz.novaVrijednost.length),
      end: Math.min(end, ulaz.novaVrijednost.length),
    };
  }
  void stari;
  return {
    start: mapiraj(start),
    end: mapiraj(end),
  };
}
