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
  | 'otvori_napusti_dijalog'
  | 'zadrzi_dijalog';

/** Popstate na 'igra' entryju — drugi Back nikad ne potvrđuje Da. */
export function odlukaPopstateIgre(ulaz: {
  ignorirajSljedeci: boolean;
  zastitaRutaId: string | null | undefined;
  aktualnaRutaId: string | null | undefined;
  zastita: 'nema' | 'igra' | 'rezultati';
  napustiDijalogOtvoren: boolean;
  rezultatiPregled: boolean;
}): OdlukaPopstateIgre {
  if (ulaz.ignorirajSljedeci) return 'ignoriraj';
  if (ulaz.zastitaRutaId !== ulaz.aktualnaRutaId) return 'ignoriraj';
  if (ulaz.zastita === 'rezultati' || ulaz.rezultatiPregled) return 'rezultati_naslovnica';
  if (ulaz.zastita !== 'igra') return 'ignoriraj';
  if (ulaz.napustiDijalogOtvoren) return 'zadrzi_dijalog';
  return 'otvori_napusti_dijalog';
}

/** Treba li zatvoriti dijalog predaje (X) zbog promjene reda/tokena? */
export function trebaZatvoritiDijalogPredaje(ulaz: {
  dijalogOtvoren: boolean;
  stampPartijaId: string | null | undefined;
  stampTurnToken: string | null | undefined;
  aktualnaPartijaId: string | null | undefined;
  aktualniTurnToken: string | null | undefined;
  eliminiran: boolean;
  terminal: boolean;
}): boolean {
  if (!ulaz.dijalogOtvoren) return false;
  if (ulaz.eliminiran || ulaz.terminal) return true;
  const sp = ulaz.stampPartijaId?.trim() || null;
  const st = ulaz.stampTurnToken?.trim() || null;
  const ap = ulaz.aktualnaPartijaId?.trim() || null;
  const at = ulaz.aktualniTurnToken?.trim() || null;
  if (!sp || !st || !ap || !at) return true;
  return sp !== ap || st !== at;
}

/** Leave dijalog ostaje kroz promjenu poteza; gasi se na terminal/elim. */
export function trebaZatvoritiDijalogNapustanja(ulaz: {
  dijalogOtvoren: boolean;
  eliminiran: boolean;
  terminal: boolean;
}): boolean {
  if (!ulaz.dijalogOtvoren) return false;
  return ulaz.eliminiran || ulaz.terminal;
}
