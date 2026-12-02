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

/**
 * Mapiranje selekcije nakon NFC/lowercase — isto pravilo kao `normalizirajUnos`
 * u gameplay ruti: normaliziraj prefiks do kursora pa uzmi duljinu.
 */
export function izracunajRestoreSelekciju(ulaz: {
  staraVrijednost: string;
  novaVrijednost: string;
  selectionStart: number | null;
  selectionEnd: number | null;
}): { start: number; end: number } {
  const start = ulaz.selectionStart ?? ulaz.novaVrijednost.length;
  const end = ulaz.selectionEnd ?? start;
  if (ulaz.staraVrijednost === ulaz.novaVrijednost) {
    return {
      start: Math.min(Math.max(0, start), ulaz.novaVrijednost.length),
      end: Math.min(Math.max(0, end), ulaz.novaVrijednost.length),
    };
  }
  const mapiraj = (indeks: number) =>
    normalizirajNastavak(ulaz.staraVrijednost.slice(0, Math.max(0, indeks))).length;
  return {
    start: Math.min(mapiraj(start), ulaz.novaVrijednost.length),
    end: Math.min(mapiraj(end), ulaz.novaVrijednost.length),
  };
}

/**
 * Zakašnjeli input nakon nevaljane IME sesije ne smije upisati tekst.
 * Odbacivanje skida samo pouzdani gest (npr. pointerdown), ne beforeinput.
 */
export function odlukaUlazaNakonImeSesije(ulaz: {
  imeUTijeku: boolean;
  odbaciUlazDoGestikulacije: boolean;
}): { primijeni: boolean; zadrziOdbacivanje: boolean } {
  if (ulaz.imeUTijeku) {
    return { primijeni: false, zadrziOdbacivanje: ulaz.odbaciUlazDoGestikulacije };
  }
  if (ulaz.odbaciUlazDoGestikulacije) {
    return { primijeni: false, zadrziOdbacivanje: true };
  }
  return { primijeni: true, zadrziOdbacivanje: false };
}

/**
 * beforeinput nakon nevaljane kompozicije nije nužno nova korisnička gesta
 * (može biti ostatak IME commit niza) — ne skidaj odbacivanje.
 */
export function odlukaBeforeInputNakonOdbaceneIme(ulaz: {
  mozeUrediti: boolean;
  cancelable: boolean;
}): { preventDefault: boolean } {
  if (!ulaz.mozeUrediti && ulaz.cancelable) {
    return { preventDefault: true };
  }
  return { preventDefault: false };
}

/** Pointerdown (ili drugi pouzdani gest) smije skinuti IME odbacivanje/blokadu. */
export function odlukaPouzdanogGestaZaImeReset(ulaz: {
  odbaciUlazDoGestikulacije: boolean;
  blokirajSljedeciSubmit: boolean;
  potrosiSubmitNakonKompozicije: boolean;
}): {
  skiniOdbacivanje: boolean;
  skiniBlokaduSubmit: boolean;
  skiniPotrosiKompoziciju: boolean;
} {
  return {
    skiniOdbacivanje: ulaz.odbaciUlazDoGestikulacije,
    skiniBlokaduSubmit: ulaz.blokirajSljedeciSubmit,
    skiniPotrosiKompoziciju: ulaz.potrosiSubmitNakonKompozicije,
  };
}

/**
 * Submit nakon IME:
 * - nevaljana kompozicija → blokiraj
 * - Enter koji zatvara valjanu kompoziciju → potroši bez slanja (tekst ostaje u draftu)
 */
export function odlukaSubmitNakonImeSesije(ulaz: {
  mozePoslati: boolean;
  imeUTijeku: boolean;
  blokirajSljedeciSubmit: boolean;
  potrosiSubmitNakonKompozicije: boolean;
}): { submit: boolean; potrosiBlokadu: boolean; potrosiKompoziciju: boolean } {
  if (ulaz.blokirajSljedeciSubmit) {
    return { submit: false, potrosiBlokadu: true, potrosiKompoziciju: false };
  }
  if (ulaz.potrosiSubmitNakonKompozicije) {
    return { submit: false, potrosiBlokadu: false, potrosiKompoziciju: true };
  }
  if (ulaz.imeUTijeku || !ulaz.mozePoslati) {
    return { submit: false, potrosiBlokadu: false, potrosiKompoziciju: false };
  }
  return { submit: true, potrosiBlokadu: false, potrosiKompoziciju: false };
}
