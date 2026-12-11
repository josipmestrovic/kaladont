/**
 * Odluke mobilne navigacije / napuštanja partije (#222 C03).
 * Tipkovnica nije history state.
 */

import { izvuciPartijaIdIzPutanje } from './politika-povratka.js';

export type PendingOdrediste = {
  pathname: string;
  search: string;
  hash: string;
};

export function normalizirajPendingOdrediste(url: {
  pathname: string;
  search?: string;
  hash?: string;
}): PendingOdrediste {
  return {
    pathname: url.pathname,
    search: url.search ?? '',
    hash: url.hash ?? '',
  };
}

export function putanjaPendingOdredista(p: PendingOdrediste): string {
  return `${p.pathname}${p.search}${p.hash}`;
}

/**
 * Treba li in-app navigacija potvrdu napuštanja aktivne partije?
 * Ista /partija/[id] → ne; druga partija ili bilo koja druga ruta → da.
 */
export function trebaPotvrduNapustanjaNavigacije(ulaz: {
  aktivnoSudjelovanje: boolean;
  aktualnaPartijaId: string | null | undefined;
  odredistePathname: string;
}): boolean {
  if (!ulaz.aktivnoSudjelovanje) return false;
  const odredisteId = izvuciPartijaIdIzPutanje(ulaz.odredistePathname);
  const akt = ulaz.aktualnaPartijaId?.trim() || null;
  if (odredisteId && akt && odredisteId === akt) return false;
  return true;
}

export type OdlukaPopstateIgre =
  | 'ignoriraj'
  | 'rezultati_naslovnica'
  | 'rezultati_privatna_soba'
  | 'otvori_napusti_dijalog'
  | 'zadrzi_dijalog';

/**
 * Popstate na 'igra' entryju — drugi Back nikad ne potvrđuje Da.
 * Plitki 'rezultati' unos (#192) inače šalje svaki Back na naslovnicu i preskače
 * povratak u lobby privatne sobe (#293).
 */
export function odlukaPopstateIgre(ulaz: {
  ignorirajSljedeci: boolean;
  zastitaRutaId: string | null | undefined;
  aktualnaRutaId: string | null | undefined;
  zastita: 'nema' | 'igra' | 'rezultati';
  napustiDijalogOtvoren: boolean;
  rezultatiPregled: boolean;
  /** Završni ekran privatne sobe: Back ide u `/soba/:kod`, ne na naslovnicu. */
  privatnaSoba?: boolean;
}): OdlukaPopstateIgre {
  if (ulaz.ignorirajSljedeci) return 'ignoriraj';
  if (ulaz.zastitaRutaId !== ulaz.aktualnaRutaId) return 'ignoriraj';
  if (ulaz.zastita === 'rezultati' || ulaz.rezultatiPregled) {
    return ulaz.privatnaSoba ? 'rezultati_privatna_soba' : 'rezultati_naslovnica';
  }
  if (ulaz.zastita !== 'igra') return 'ignoriraj';
  if (ulaz.napustiDijalogOtvoren) return 'zadrzi_dijalog';
  return 'otvori_napusti_dijalog';
}

/**
 * Treba li zatvoriti dijalog predaje (X / „Ne znam”)?
 * - `mobilni_stamp`: zatvori na mismatch/null stamp ili elim/terminal.
 * - `desktop`: kao prije C03 — elim / terminal / sustav bira / !jeNaPotezu.
 *   Stamp se na desktopu ne postavlja; null stamp NIKAD sam ne zatvara dijalog.
 */
export function trebaZatvoritiDijalogPredaje(ulaz: {
  dijalogOtvoren: boolean;
  nacin: 'mobilni_stamp' | 'desktop';
  stampPartijaId?: string | null | undefined;
  stampTurnToken?: string | null | undefined;
  aktualnaPartijaId?: string | null | undefined;
  aktualniTurnToken?: string | null | undefined;
  eliminiran: boolean;
  terminal: boolean;
  sustavBiraRijec?: boolean;
  jeNaPotezu?: boolean;
}): boolean {
  if (!ulaz.dijalogOtvoren) return false;
  if (ulaz.eliminiran || ulaz.terminal) return true;
  if (ulaz.nacin === 'desktop') {
    return Boolean(ulaz.sustavBiraRijec) || ulaz.jeNaPotezu === false;
  }
  const sp = ulaz.stampPartijaId?.trim() || null;
  const st = ulaz.stampTurnToken?.trim() || null;
  const ap = ulaz.aktualnaPartijaId?.trim() || null;
  const at = ulaz.aktualniTurnToken?.trim() || null;
  if (!sp || !st || !ap || !at) return true;
  return sp !== ap || st !== at;
}

/** Leave dijalog ostaje dok ga igrač ne zatvori, i dok odbrojavaju rezultati i nakon ispada. */
export function trebaZatvoritiDijalogNapustanja(ulaz: {
  dijalogOtvoren: boolean;
  eliminiran: boolean;
  terminal: boolean;
}): boolean {
  void ulaz.dijalogOtvoren;
  void ulaz.eliminiran;
  void ulaz.terminal;
  return false;
}

/**
 * beforeNavigate za type=popstate (#222 KT1).
 * - Ista putanja = shallow Back/Forward (pushState zaštita) → window handler.
 * - Druga putanja = stvarna history navigacija → potvrda ako je aktivni sudionik.
 */
export function odlukaBeforeNavigatePopstate(ulaz: {
  fromPathname: string | null | undefined;
  toPathname: string | null | undefined;
  aktivnoSudjelovanje: boolean;
  aktualnaPartijaId: string | null | undefined;
  eliminiran: boolean;
  terminal: boolean;
}): 'prepusti_window_handleru' | 'potvrdi_napustanje' | 'dopusti' {
  const from = ulaz.fromPathname ?? '';
  const to = ulaz.toPathname ?? '';
  if (!to || from === to) return 'prepusti_window_handleru';
  if (ulaz.terminal || ulaz.eliminiran || !ulaz.aktivnoSudjelovanje) return 'dopusti';
  if (
    trebaPotvrduNapustanjaNavigacije({
      aktivnoSudjelovanje: true,
      aktualnaPartijaId: ulaz.aktualnaPartijaId,
      odredistePathname: to,
    })
  ) {
    return 'potvrdi_napustanje';
  }
  return 'dopusti';
}
