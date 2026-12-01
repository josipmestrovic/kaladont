/**
 * Završni UI prijelaz — odvojen od konačnog `stanje.kraj` (XP/settlement).
 */

import type { PlasmanPartije } from 'zajednicko';

/** Minimalno autoritativno stanje završetka prije DB / partija:kraj. */
export type ZavrsniPrijelaz = {
  partijaId: string;
  prikazRezultataOdIso: string;
  plasmani: PlasmanPartije[];
};

/** Kraj igre slijedi odmah (javni plasman 2 ili serverski partijaZavrsava). */
export function jeZavrsnaEliminacija(p: {
  plasman: number;
  partijaZavrsava?: boolean;
}): boolean {
  return p.plasman === 2 || p.partijaZavrsava === true;
}

/** Gameplay je nepovratno završen — bez zone poteza / promatrača / Nove runde. */
export function jeGameplayZavrsen(opcije: {
  partijaZavrsava: boolean;
  zavrsniPrijelaz: ZavrsniPrijelaz | null | undefined;
  imaKraj: boolean;
  statusSpremanja: 'nije_zavrsena' | 'spremanje_rezultata' | 'rezultati_spremljeni';
}): boolean {
  return (
    opcije.partijaZavrsava
    || Boolean(opcije.zavrsniPrijelaz)
    || opcije.imaKraj
    || opcije.statusSpremanja !== 'nije_zavrsena'
  );
}

/**
 * Jedan završni sažetak dok konačni rezultati nisu otkriveni.
 * Zahtijeva prijelaz ili kraj (plasmani/rok) — ne samo partijaZavrsava —
 * da se izbjegne flash „Nitko nije pobijedio” / elim copy prije snimke.
 */
export function trebaZavrsniSazetak(opcije: {
  partijaZavrsava: boolean;
  zavrsniPrijelaz: ZavrsniPrijelaz | null | undefined;
  imaKraj: boolean;
  prikaziRezultate: boolean;
}): boolean {
  if (opcije.prikaziRezultate) return false;
  return Boolean(opcije.zavrsniPrijelaz) || opcije.imaKraj;
}

/** Promatrač traka samo dok igra stvarno traje za ostale. */
export function smijePrikazatiPromatraca(opcije: {
  jeEliminiran: boolean;
  imaKraj: boolean;
  partijaZavrsava: boolean;
  zavrsniPrijelaz: ZavrsniPrijelaz | null | undefined;
  statusSpremanja: 'nije_zavrsena' | 'spremanje_rezultata' | 'rezultati_spremljeni';
  ponistena: boolean;
}): boolean {
  return (
    opcije.jeEliminiran
    && !opcije.ponistena
    && !jeGameplayZavrsen({
      partijaZavrsava: opcije.partijaZavrsava,
      zavrsniPrijelaz: opcije.zavrsniPrijelaz,
      imaKraj: opcije.imaKraj,
      statusSpremanja: opcije.statusSpremanja,
    })
  );
}

/**
 * „Spremanje rezultata…” samo recovery bez terminalnog sažetka
 * (npr. reconnect uz dugo/neuspjelo spremanje).
 */
export function smijePrikazatiSpremanje(opcije: {
  imaKraj: boolean;
  zavrsniPrijelaz: ZavrsniPrijelaz | null | undefined;
  partijaZavrsava: boolean;
  statusSpremanja: 'nije_zavrsena' | 'spremanje_rezultata' | 'rezultati_spremljeni';
}): boolean {
  if (opcije.statusSpremanja !== 'spremanje_rezultata') return false;
  if (opcije.imaKraj || opcije.zavrsniPrijelaz || opcije.partijaZavrsava) return false;
  return true;
}

/** Zaključaj prvi autoritativni rok — kasniji kraj/izazovTerminal ne smiju ga mijenjati. */
export function zakljucajPrikazRezultataDeadline(
  postojeci: string | null | undefined,
  kandidat: string | null | undefined,
): string | null {
  if (postojeci) return postojeci;
  const trim = kandidat?.trim();
  return trim ? trim : null;
}

/**
 * Preferiraj rani `prikazRezultataOdIso`; `resultsVisibleAtIso` samo ako rok još nije zaključan.
 */
export function odaberiDeadlineRezultata(opcije: {
  zakljucaniDeadlineIso: string | null | undefined;
  prikazRezultataOdIso: string | null | undefined;
  resultsVisibleAtIso: string | null | undefined;
}): string | null {
  return zakljucajPrikazRezultataDeadline(
    opcije.zakljucaniDeadlineIso,
    opcije.prikazRezultataOdIso ?? opcije.resultsVisibleAtIso,
  );
}

/** Konačni rezultatski ekran tek kad rok + kraj + spremanje. */
export function smijeOtkritiKonacneRezultate(opcije: {
  rokIstekao: boolean;
  imaKraj: boolean;
  statusSpremanja: 'nije_zavrsena' | 'spremanje_rezultata' | 'rezultati_spremljeni';
}): boolean {
  return (
    opcije.rokIstekao
    && opcije.imaKraj
    && opcije.statusSpremanja === 'rezultati_spremljeni'
  );
}

/** Snimka → završni prijelaz (ne `stanje.kraj`). */
export function izgradiZavrsniPrijelazIzSnimke(p: {
  partijaId: string;
  zavrsena?: boolean;
  prikazRezultataOdIso?: string | null;
  privremeniPlasmani?: PlasmanPartije[] | null;
}): ZavrsniPrijelaz | null {
  if (!p.zavrsena) return null;
  const rok = p.prikazRezultataOdIso?.trim();
  if (!rok || !p.privremeniPlasmani?.length) return null;
  return {
    partijaId: p.partijaId,
    prikazRezultataOdIso: rok,
    plasmani: p.privremeniPlasmani,
  };
}

/** Serverska odluka o `partijaZavrsava` (usklađeno s motorom). */
export function izracunajPartijaZavrsava(opcije: {
  brojAktivnihNakonElim: number;
  raniStopBezCovjeka: boolean;
  preskociNastavak?: boolean;
}): boolean {
  if (opcije.brojAktivnihNakonElim <= 1) return true;
  // Rani stop Trening/Izazov samo kad motor stvarno zaključuje u eliminiraj (ne dokaz-preskok).
  if (opcije.raniStopBezCovjeka && !opcije.preskociNastavak) return true;
  return false;
}
