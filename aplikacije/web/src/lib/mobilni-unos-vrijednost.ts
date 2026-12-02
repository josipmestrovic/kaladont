/**
 * Kontrolirano prihvaćanje vrijednosti mobilnog unosa (#222 C02/C03).
 * Jedino mjesto koje odlučuje smije li nastavak ući u aplikacijsko stanje.
 *
 * IME ograničenja (KT1 na uređajima):
 * - iOS često ne šalje keydown za znakove; residual + inputType su fallback.
 * - Usporedba residual vrijednosti nije potpuna korelacija browser događaja.
 * - IME Enter potvrda = Enter uz isComposing (keyCode 229 bez isComposing ≠ potvrda).
 * - Zastavica IME Entera živi samo dok traje isti fizički pritisak (keydown→keyup).
 */

export type ImeKontekst = {
  id: number;
  partijaId: string;
  turnToken: string;
};

/** Residual odbijene IME sesije — vezan uz id te sesije. */
export type ImeResidual = {
  sesijaId: number;
  vrijednost: string;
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
  if (ulaz.imeUTijeku) return null;
  const normaliziran = normalizirajNastavak(ulaz.kandidat);
  const max = Math.max(0, ulaz.maxlength);
  const znakovi = Array.from(normaliziran);
  if (znakovi.length > max) {
    return znakovi.slice(0, max).join('');
  }
  return normaliziran;
}

let sljedeciImeSesijaId = 1;

/** Samo za testove. */
export function resetirajImeSesijaIdZaTest(sljedeci = 1): void {
  sljedeciImeSesijaId = sljedeci;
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
  return { id: sljedeciImeSesijaId++, partijaId, turnToken };
}

/**
 * Zakašnjeli compositionend nakon promjene poteza/partije.
 * Identitet sesije (id) veže se uz residual pri odbacivanju — vidi ImeResidual.
 */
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

const LEGITIMNI_INPUT_TIPOVI = new Set([
  'insertText',
  'insertReplacementText',
  'insertFromPaste',
  'insertFromDrop',
  'deleteContentBackward',
  'deleteContentForward',
  'deleteByCut',
  'deleteByDrag',
  'deleteContent',
]);

/**
 * Odluka za input nakon (moguće) odbijene IME sesije.
 * Token-diff sam po sebi NE skida odbacivanje — residual / nova sesija / gest.
 * Nepoznat/prazan inputType je konzervativan (ne skida zaštitu).
 */
export function odlukaUlazaNakonImeSesije(ulaz: {
  imeUTijeku: boolean;
  odbaciRep: boolean;
  mozeUrediti: boolean;
  kandidat: string;
  residual: ImeResidual | null;
  inputType?: string | null;
  isComposing?: boolean;
}): { primijeni: boolean; zadrziOdbacivanje: boolean; ocistiResidual: boolean } {
  if (ulaz.imeUTijeku || ulaz.isComposing) {
    return {
      primijeni: false,
      zadrziOdbacivanje: ulaz.odbaciRep,
      ocistiResidual: false,
    };
  }
  if (!ulaz.odbaciRep) {
    return { primijeni: true, zadrziOdbacivanje: false, ocistiResidual: false };
  }
  const residual = ulaz.residual;
  // Residual / isti sadržaj stare kompozicije — i dalje odbaci.
  if (residual != null && ulaz.kandidat === residual.vrijednost) {
    return { primijeni: false, zadrziOdbacivanje: true, ocistiResidual: false };
  }
  const tip = ulaz.inputType ?? '';
  // Nepoznat tip (uklj. prazan) — konzervativno zadrži odbacivanje.
  if (!tip || !LEGITIMNI_INPUT_TIPOVI.has(tip)) {
    return { primijeni: false, zadrziOdbacivanje: true, ocistiResidual: false };
  }
  if (ulaz.mozeUrediti && ulaz.kandidat !== (residual?.vrijednost ?? null)) {
    return { primijeni: true, zadrziOdbacivanje: false, ocistiResidual: true };
  }
  return { primijeni: false, zadrziOdbacivanje: true, ocistiResidual: false };
}

export function odlukaBeforeInputNakonOdbaceneIme(ulaz: {
  mozeUrediti: boolean;
  cancelable: boolean;
  /**
   * Non-composing beforeinput može biti dio IME commit sekvence
   * (Enter → compositionend → beforeinput → submit) — ne skidaj IME-Enter ovdje.
   */
  zadnjiEnterBioImePotvrda?: boolean;
  isComposing?: boolean;
}): { preventDefault: boolean; skiniImeEnter: boolean } {
  void ulaz.zadnjiEnterBioImePotvrda;
  void ulaz.isComposing;
  if (!ulaz.mozeUrediti && ulaz.cancelable) {
    return { preventDefault: true, skiniImeEnter: false };
  }
  return { preventDefault: false, skiniImeEnter: false };
}

/** Pointerdown / printabilni keydown skidaju residual zaštitu. */
export function odlukaPouzdanogGestaZaImeReset(ulaz: {
  odbaciRep: boolean;
  blokirajSljedeciSubmit: boolean;
  zadnjiEnterBioImePotvrda: boolean;
}): {
  skiniOdbacivanje: boolean;
  skiniBlokaduSubmit: boolean;
  skiniImeEnter: boolean;
} {
  return {
    skiniOdbacivanje: ulaz.odbaciRep,
    skiniBlokaduSubmit: ulaz.blokirajSljedeciSubmit,
    skiniImeEnter: ulaz.zadnjiEnterBioImePotvrda,
  };
}

/**
 * Je li Enter tipka IME potvrda (ne legitimno slanje)?
 * Samo isComposing — keyCode 229 bez kompozicije je nepoznato, ne potvrda.
 */
export function jeImePotvrdaEnter(ulaz: {
  isComposing: boolean;
  key: string;
  keyCode?: number;
}): boolean {
  if (ulaz.key !== 'Enter') return false;
  return ulaz.isComposing === true;
}

/** keyup Enter skida IME-Enter zastavicu istog fizičkog pritiska. */
export function odlukaKeyupZaImeEnter(ulaz: {
  key: string;
  zadnjiEnterBioImePotvrda: boolean;
}): { skiniImeEnter: boolean } {
  if (ulaz.key !== 'Enter') return { skiniImeEnter: false };
  return { skiniImeEnter: ulaz.zadnjiEnterBioImePotvrda };
}

/**
 * Non-composing input NAKON IME Entera često je commit istih sekvenci
 * (compositionend → input → implicitni submit) — ne skidaj zastavicu ovdje.
 * Skidanje: keyup Enter, pouzdani gest, ili potrošnja u odlukaSlanjaNakonIme.
 *
 * Browser napomena (ručno na uređaju): neki IME ne šalju keyup za Enter;
 * tada gest (pointerdown / tipka) mora skinuti zastavicu prije legitimnog submita.
 */
export function odlukaInputZaImeEnterZastavicu(ulaz: {
  zadnjiEnterBioImePotvrda: boolean;
  isComposing: boolean;
}): { skiniImeEnter: boolean } {
  void ulaz.zadnjiEnterBioImePotvrda;
  void ulaz.isComposing;
  return { skiniImeEnter: false };
}

/**
 * Odluka slanja:
 * - izricitaAktivacijaGumba: type=button Enter klik (ne form submitter nagađanje)
 * - sistemski Enter / form submit: poštuj IME flagove samo dok je pritisak još aktivan
 * - dok je kompozicija aktivna, ni gumb ne šalje
 */
export function odlukaSlanjaNakonIme(ulaz: {
  mozePoslati: boolean;
  imeUTijeku: boolean;
  blokirajSljedeciSubmit: boolean;
  zadnjiEnterBioImePotvrda: boolean;
  izricitaAktivacijaGumba: boolean;
}): {
  posalji: boolean;
  potrosiBlokadu: boolean;
  potrosiImeEnter: boolean;
} {
  if (ulaz.imeUTijeku) {
    return { posalji: false, potrosiBlokadu: false, potrosiImeEnter: false };
  }
  if (ulaz.izricitaAktivacijaGumba) {
    if (!ulaz.mozePoslati) {
      return { posalji: false, potrosiBlokadu: false, potrosiImeEnter: true };
    }
    return { posalji: true, potrosiBlokadu: true, potrosiImeEnter: true };
  }
  if (ulaz.blokirajSljedeciSubmit) {
    return { posalji: false, potrosiBlokadu: true, potrosiImeEnter: true };
  }
  if (ulaz.zadnjiEnterBioImePotvrda) {
    return { posalji: false, potrosiBlokadu: false, potrosiImeEnter: true };
  }
  if (!ulaz.mozePoslati) {
    return { posalji: false, potrosiBlokadu: false, potrosiImeEnter: false };
  }
  return { posalji: true, potrosiBlokadu: false, potrosiImeEnter: false };
}

/** Printabilni / brisani tipkovnički unos (bez IME) smije skinuti residual. */
export function jeLegitimniTipkovnickiZnak(ulaz: {
  key: string;
  isComposing: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}): boolean {
  if (ulaz.isComposing || ulaz.ctrlKey || ulaz.metaKey || ulaz.altKey) return false;
  if (ulaz.key === 'Backspace' || ulaz.key === 'Delete') return true;
  return ulaz.key.length === 1;
}
