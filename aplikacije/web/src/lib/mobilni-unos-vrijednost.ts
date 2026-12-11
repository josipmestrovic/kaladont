/**
 * Kontrolirano prihvaćanje vrijednosti mobilnog unosa (#222 C02/C03).
 * Jedino mjesto koje odlučuje smije li nastavak ući u aplikacijsko stanje.
 *
 * IME ograničenja (KT1 na uređajima — nije potpuna identifikacija browser događaja):
 * - iOS često ne šalje keydown za znakove; residual + inputType su fallback.
 * - Usporedba residual vrijednosti nije potpuna korelacija događaja.
 * - IME Enter potvrda = Enter uz isComposing (keyCode 229 bez isComposing ≠ potvrda).
 * - Zastavica IME Entera živi dok traje isti fizički pritisak (keydown→keyup) ili dok
 *   je ne skine legitimni Enter keydown / pouzdani gest / odlukaSlanja.
 * - Prihvaćanje residual unosa (uređivanje drafta) NIJE dokaz nove geste slanja —
 *   `blokirajSljedeciSubmit` ostaje dok ga ne skine Enter keydown / gest / gumb.
 */

export type ImeKontekst = {
  partijaId: string;
  turnToken: string;
};

/** Residual odbijene IME sesije — zadnja DOM vrijednost (bez internog ID-a). */
export type ImeResidual = {
  vrijednost: string;
};

/** NFC + hr lowercase — ista pravila kao postojeći normalizirajUnos. */
export function normalizirajNastavak(tekst: string): string {
  return tekst.normalize('NFC').toLocaleLowerCase('hr-HR');
}

export function sastaviRijecUnosa(prefiks: string, nastavak: string): string {
  return `${normalizirajNastavak(prefiks)}${normalizirajNastavak(nastavak)}`.trim();
}

export function odlukaZastitePrefiksaPriUnosu(ulaz: {
  prefiks: string;
  vrijednost: string;
  selectionStart: number | null;
  selectionEnd: number | null;
  inputType: string;
  cancelable: boolean;
}): {
  preventDefault: boolean;
  diraPrefiks: boolean;
  zamjenjujeCijeluVrijednost: boolean;
  /** Selekcija prelazi granicu prefiksa — uredi nastavak (kao OSK), ne samo pomakni highlight. */
  urediPrekoGranice: boolean;
} {
  const start = ulaz.selectionStart ?? 0;
  const end = ulaz.selectionEnd ?? start;
  const zamjenjujeCijeluVrijednost =
    start === 0 && end === ulaz.vrijednost.length && ulaz.inputType.startsWith('insert');
  const brisePrefiksNaGranici =
    ulaz.inputType === 'deleteContentBackward' &&
    start === end &&
    start <= ulaz.prefiks.length;
  const diraPrefiks = start < ulaz.prefiks.length || brisePrefiksNaGranici;
  const urediPrekoGranice = start < ulaz.prefiks.length && end > ulaz.prefiks.length;

  return {
    preventDefault: ulaz.cancelable && diraPrefiks && !zamjenjujeCijeluVrijednost,
    diraPrefiks,
    zamjenjujeCijeluVrijednost,
    urediPrekoGranice,
  };
}

/**
 * beforeinput: `null` = brisanje, string = umetanje/paste, `undefined` = nepoznat tip.
 */
export function umetanjeIzBeforeInput(ulaz: {
  inputType: string;
  data: string | null;
  dataTransferText?: string | null;
}): string | null | undefined {
  const tip = ulaz.inputType;
  if (
    tip === 'deleteContentBackward' ||
    tip === 'deleteContentForward' ||
    tip === 'deleteByCut' ||
    tip === 'deleteByDrag' ||
    tip === 'deleteContent'
  ) {
    return null;
  }
  if (tip.startsWith('insert')) {
    return ulaz.data ?? ulaz.dataTransferText ?? '';
  }
  return undefined;
}

/**
 * Selekcija preko zaključanog prefiksa: isti efekt kao OSK — dira samo nastavak.
 * Jednoznakovni unos ide kroz `primijeniUredivanjeNastavka`; paste može biti dulji.
 */
export function primijeniIzmjenuPrekoGranicePrefiksa(ulaz: {
  prefiks: string;
  nastavak: string;
  selectionStart: number | null;
  selectionEnd: number | null;
  umetanje: string | null;
  mozeUrediti: boolean;
  maxlength: number;
}): RezultatUredivanjaNastavka | null {
  if (!ulaz.mozeUrediti) return null;
  const prefiks = normalizirajNastavak(ulaz.prefiks);
  const nastavak = normalizirajNastavak(ulaz.nastavak);
  const puna = `${prefiks}${nastavak}`;
  let start = ograniceniIndeks(ulaz.selectionStart, puna.length, puna.length);
  let end = ograniceniIndeks(ulaz.selectionEnd, puna.length, start);
  if (start > end) [start, end] = [end, start];
  const granica = prefiks.length;
  if (!(start < granica && end > granica)) return null;

  // Prazan insert* (paste/autocorrect bez teksta) — no-op, ne pretvaraj u brisanje.
  if (ulaz.umetanje === '') return null;
  const umetak =
    ulaz.umetanje == null ? null : normalizirajNastavak(ulaz.umetanje);
  if (umetak === '') return null;
  if (umetak == null || Array.from(umetak).length <= 1) {
    return primijeniUredivanjeNastavka({
      prefiks,
      nastavak,
      selectionStart: start,
      selectionEnd: end,
      umetanje: umetak,
      mozeUrediti: true,
      maxlength: ulaz.maxlength,
    });
  }

  start = granica;
  const sljedecaPuna = `${puna.slice(0, start)}${umetak}${puna.slice(end)}`;
  if (!sljedecaPuna.startsWith(prefiks)) return null;
  const prihvaceno = prihvatiIzmjenuNastavka({
    mozeUrediti: true,
    kandidat: sljedecaPuna.slice(prefiks.length),
    maxlength: ulaz.maxlength,
  });
  if (prihvaceno == null) return null;
  const kursor = Math.min(start + umetak.length, granica + prihvaceno.length);
  return { nastavak: prihvaceno, selectionStart: kursor, selectionEnd: kursor };
}

export function izdvojiNastavakIzVrijednostiUnosa(ulaz: {
  prefiks: string;
  prethodniNastavak: string;
  kandidat: string;
  prethodnaVrijednost: string;
  selectionStart: number | null;
  selectionEnd: number | null;
  diraPrefiks: boolean;
  zamjenjujeCijeluVrijednost: boolean;
}): { nastavak: string; pomakSelekcije: number } {
  const prefiks = normalizirajNastavak(ulaz.prefiks);
  if (!prefiks) {
    return { nastavak: normalizirajNastavak(ulaz.kandidat), pomakSelekcije: 0 };
  }

  const kandidat = normalizirajNastavak(ulaz.kandidat);
  if (kandidat.startsWith(prefiks)) {
    return {
      nastavak: kandidat.slice(prefiks.length),
      pomakSelekcije: 0,
    };
  }

  const prethodnaVrijednost = normalizirajNastavak(ulaz.prethodnaVrijednost);
  const prethodniNastavak = normalizirajNastavak(ulaz.prethodniNastavak);
  const zamjenaDiraPrefiks =
    ulaz.diraPrefiks && !ulaz.zamjenjujeCijeluVrijednost;

  if (!ulaz.zamjenjujeCijeluVrijednost) {
    for (let brojZnakova = 1; brojZnakova <= prefiks.length; brojZnakova += 1) {
      if (prethodnaVrijednost.slice(brojZnakova) === kandidat) {
        return { nastavak: prethodniNastavak, pomakSelekcije: brojZnakova };
      }
    }
  }
  if (
    !ulaz.zamjenjujeCijeluVrijednost &&
    prethodniNastavak &&
    kandidat.endsWith(prethodniNastavak)
  ) {
    return { nastavak: prethodniNastavak, pomakSelekcije: prefiks.length };
  }

  if (zamjenaDiraPrefiks) {
    return { nastavak: prethodniNastavak, pomakSelekcije: prefiks.length };
  }

  return { nastavak: kandidat, pomakSelekcije: prefiks.length };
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

/**
 * Zakašnjeli compositionend nakon promjene poteza/partije —
 * usporedba partijaId + turnToken (bez fikcionalnog sesijaId).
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
 * `ocistiResidual` dopušta uređivanje drafta — ne skida `blokirajSljedeciSubmit`.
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

/** beforeinput: spriječi uređivanje kad nije dopušteno; ne dira IME-Enter zastavice. */
export function odlukaBeforeInputNakonOdbaceneIme(ulaz: {
  mozeUrediti: boolean;
  cancelable: boolean;
}): { preventDefault: boolean } {
  if (!ulaz.mozeUrediti && ulaz.cancelable) {
    return { preventDefault: true };
  }
  return { preventDefault: false };
}

/** Pointerdown / printabilni keydown skidaju residual zaštitu i submit zastavice. */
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
 * Legitimni Enter keydown (bez kompozicije, bez repeat) razriješava zastarjele
 * submit zastavice prije form submita — odvojeno od residual prihvaćanja (insertText).
 * Repeat Enter ne smije zaobići zaštitu.
 */
export function odlukaKeydownZaImeSubmitZastavice(ulaz: {
  key: string;
  isComposing: boolean;
  repeat: boolean;
  blokirajSljedeciSubmit: boolean;
  zadnjiEnterBioImePotvrda: boolean;
}): { skiniBlokaduSubmit: boolean; skiniImeEnter: boolean } {
  if (ulaz.key !== 'Enter' || ulaz.isComposing || ulaz.repeat) {
    return { skiniBlokaduSubmit: false, skiniImeEnter: false };
  }
  return {
    skiniBlokaduSubmit: ulaz.blokirajSljedeciSubmit,
    skiniImeEnter: ulaz.zadnjiEnterBioImePotvrda,
  };
}

/**
 * Odluka slanja:
 * - izricitaAktivacijaGumba: type=button Enter klik (ne form submitter nagađanje)
 * - sistemski Enter / form submit: poštuj IME flagove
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

export type RezultatUredivanjaNastavka = {
  nastavak: string;
  selectionStart: number;
  selectionEnd: number;
};

function ograniceniIndeks(indeks: number | null, duljina: number, zadano: number): number {
  if (indeks == null || !Number.isFinite(indeks)) return zadano;
  return Math.min(duljina, Math.max(0, Math.trunc(indeks)));
}

/**
 * Umetanje ili Backspace na logičkoj selekciji pune vrijednosti (prefiks + nastavak).
 * Briše jedan zapisani znak (`nj` → `n`), ne grafem. Zaključani prefiks se ne dira.
 * Vraća null kad uređivanje nije dopušteno ili bi potez ostao na prefiksu.
 * Pozivatelj odmah sprema rezultat prije sljedeće tipke, bez čekanja DOM-a.
 */
export function primijeniUredivanjeNastavka(ulaz: {
  prefiks: string;
  nastavak: string;
  selectionStart: number | null;
  selectionEnd: number | null;
  /** null = Backspace. Inače točno jedan znak. */
  umetanje: string | null;
  mozeUrediti: boolean;
  maxlength: number;
}): RezultatUredivanjaNastavka | null {
  if (!ulaz.mozeUrediti) return null;
  const prefiks = normalizirajNastavak(ulaz.prefiks);
  const nastavak = normalizirajNastavak(ulaz.nastavak);
  const puna = `${prefiks}${nastavak}`;
  let start = ograniceniIndeks(ulaz.selectionStart, puna.length, puna.length);
  let end = ograniceniIndeks(ulaz.selectionEnd, puna.length, start);
  if (start > end) [start, end] = [end, start];
  const granica = prefiks.length;

  if (end <= granica) {
    if (ulaz.umetanje == null) return null;
    start = granica;
    end = granica;
  } else if (start < granica) {
    start = granica;
  }

  const prije = puna.slice(0, start);
  const poslije = puna.slice(end);
  let sljedecaPuna: string;
  let noviKursor: number;
  if (ulaz.umetanje == null) {
    if (start !== end) {
      sljedecaPuna = `${prije}${poslije}`;
      noviKursor = start;
    } else if (start <= granica) {
      return null;
    } else {
      const prijeZnakova = Array.from(prije);
      prijeZnakova.pop();
      const noviPrije = prijeZnakova.join('');
      if (noviPrije.length < granica) return null;
      sljedecaPuna = `${noviPrije}${poslije}`;
      noviKursor = noviPrije.length;
    }
  } else {
    const znak = normalizirajNastavak(ulaz.umetanje);
    if (Array.from(znak).length !== 1) return null;
    sljedecaPuna = `${prije}${znak}${poslije}`;
    noviKursor = prije.length + znak.length;
  }

  if (!sljedecaPuna.startsWith(prefiks)) return null;
  const kandidat = sljedecaPuna.slice(prefiks.length);
  const prihvaceno = prihvatiIzmjenuNastavka({
    mozeUrediti: true,
    kandidat,
    maxlength: ulaz.maxlength,
  });
  if (prihvaceno == null) return null;
  const duljinaPuna = prefiks.length + prihvaceno.length;
  const kursor = Math.min(Math.max(granica, noviKursor), duljinaPuna);
  return { nastavak: prihvaceno, selectionStart: kursor, selectionEnd: kursor };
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
