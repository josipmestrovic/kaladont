/**
 * Čiste odluke mobilnog gameplaya (#222 C01).
 * Ne posjeduje store, kontroler ni socket — prima izvedene činjenice.
 */

export type MobilniGameplayLayout = 'kompaktni' | 'fokus5plus' | 'none';

export interface ZakljucaniBrojSjedala {
  partijaId: string;
  broj: number;
}

/** Potpun početni broj sjedala (uključujući kasnije ispale); inače null. */
export function normalizirajPocetniBrojSjedala(
  brojSjedala: number | null | undefined,
): number | null {
  if (brojSjedala == null) return null;
  if (!Number.isFinite(brojSjedala) || brojSjedala <= 0) return null;
  return Math.trunc(brojSjedala);
}

/**
 * Zaključaj početni broj sjedala po partiji.
 * Ista partija zadržava zaključani broj (5→3); nova partija resetira.
 * Nepotpuna snimka ne smije zaključati broj.
 */
export function azurirajZakljucaniBrojSjedala(ulaz: {
  partijaId: string | null | undefined;
  brojSjedala: number | null | undefined;
  zakljucano: ZakljucaniBrojSjedala | null | undefined;
}): ZakljucaniBrojSjedala | null {
  const partijaId = ulaz.partijaId?.trim() || null;
  if (!partijaId) return null;

  if (ulaz.zakljucano && ulaz.zakljucano.partijaId === partijaId) {
    return ulaz.zakljucano;
  }

  const broj = normalizirajPocetniBrojSjedala(ulaz.brojSjedala);
  if (broj === null) return null;
  return { partijaId, broj };
}

/**
 * Odabir mobilnog layouta.
 * SSR / nepoznat breakpoint / nepoznat broj → 'none' (bez mobilnih interakcija).
 * Privatna s ≥5 početnih sudionika → fokus5plus; inače kompaktni.
 */
export function odaberiMobilniGameplayLayout(ulaz: {
  jeMobilni: boolean | null | undefined;
  jePrivatna: boolean;
  pocetniBrojSjedala: number | null | undefined;
}): MobilniGameplayLayout {
  if (ulaz.jeMobilni !== true) return 'none';
  const broj = normalizirajPocetniBrojSjedala(ulaz.pocetniBrojSjedala);
  if (broj === null) return 'none';
  if (ulaz.jePrivatna && broj >= 5) return 'fokus5plus';
  return 'kompaktni';
}

export function mozeUreditiUnos(ulaz: {
  jeNaPotezu: boolean;
  vezaSpremna: boolean;
}): boolean {
  return ulaz.jeNaPotezu && ulaz.vezaSpremna;
}

export function mozePoslatiRijec(ulaz: {
  jeNaPotezu: boolean;
  vezaSpremna: boolean;
  slanjeUTijeku: boolean;
  mozePokrenuti: boolean;
  /** Normalizirana puna riječ (prefiks + nastavak); null/prazno = nema slanja. */
  rijecZaSlanje: string | null | undefined;
  duljinaPrefiksa: number;
  stickyOdbijenaRijec?: string | null;
  imeUTijeku?: boolean;
}): boolean {
  if (!ulaz.jeNaPotezu || !ulaz.vezaSpremna) return false;
  if (ulaz.slanjeUTijeku || !ulaz.mozePokrenuti) return false;
  if (ulaz.imeUTijeku) return false;

  const rijec = ulaz.rijecZaSlanje?.normalize('NFC').trim() ?? '';
  if (!rijec) return false;
  const duljinaPrefiksa = Math.max(0, ulaz.duljinaPrefiksa);
  // Prefiks-only (duljina === prefiks) je valjana riječ — RS-05/RS-06.
  if (rijec.length < duljinaPrefiksa) return false;

  const sticky = ulaz.stickyOdbijenaRijec?.normalize('NFC').trim() || null;
  if (sticky && rijec === sticky) return false;

  return true;
}

/** X predaje vidljiv isključivo uz autoritativno isključen timer. */
export function xPredajaVidljiv(ulaz: {
  trajanjePotezaSek: number | null | undefined;
}): boolean {
  return ulaz.trajanjePotezaSek === 0;
}

export function mozePredatiX(ulaz: {
  jeNaPotezu: boolean;
  vezaSpremna: boolean;
  slanjeUTijeku: boolean;
  trajanjePotezaSek: number | null | undefined;
  mozePokrenuti: boolean;
}): boolean {
  if (!xPredajaVidljiv(ulaz)) return false;
  if (!ulaz.jeNaPotezu || !ulaz.vezaSpremna) return false;
  if (ulaz.slanjeUTijeku || !ulaz.mozePokrenuti) return false;
  return true;
}
