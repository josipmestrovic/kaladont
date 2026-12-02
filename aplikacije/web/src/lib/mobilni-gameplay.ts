/**
 * Čiste odluke mobilnog gameplaya (#222 C01/C02).
 * Ne posjeduje store, kontroler ni socket — prima izvedene činjenice.
 */

export type MobilniGameplayLayout = 'kompaktni' | 'fokus5plus' | 'none';

export interface ZakljucaniBrojSjedala {
  partijaId: string;
  broj: number;
}

export interface MobilniSendStamp {
  requestId: string;
  rijec: string;
  partijaId: string;
  /** Token u trenutku slanja naredbe — ne miješati s PrihvacenPotez.turnToken. */
  turnToken: string;
}

/** Potpun početni broj sjedala (uključujući kasnije ispale); inače null. */
export function normalizirajPocetniBrojSjedala(
  brojSjedala: number | null | undefined,
): number | null {
  if (brojSjedala == null) return null;
  if (!Number.isInteger(brojSjedala) || brojSjedala < 2) return null;
  return brojSjedala;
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

/** Zajednički kontekst vlastitog dozvoljenog poteza (bez null===null). */
export function jeVlastitiDopusteniPotez(ulaz: {
  rutaPartijaId: string | null | undefined;
  storePartijaId: string | null | undefined;
  mojIgracId: string | null | undefined;
  naPotezuId: string | null | undefined;
  turnToken: string | null | undefined;
  eliminiran: boolean;
  sustavBiraRijec: boolean;
  terminal: boolean;
  vezaSpremna: boolean;
}): boolean {
  const ruta = ulaz.rutaPartijaId?.trim() || null;
  const store = ulaz.storePartijaId?.trim() || null;
  const moj = ulaz.mojIgracId?.trim() || null;
  const naRedu = ulaz.naPotezuId?.trim() || null;
  const token = ulaz.turnToken?.trim() || null;
  if (!ruta || !store || ruta !== store) return false;
  if (!moj || !naRedu || moj !== naRedu) return false;
  if (!token) return false;
  if (ulaz.eliminiran || ulaz.sustavBiraRijec || ulaz.terminal) return false;
  if (!ulaz.vezaSpremna) return false;
  return true;
}

export function mozeUreditiUnos(ulaz: {
  rutaPartijaId: string | null | undefined;
  storePartijaId: string | null | undefined;
  mojIgracId: string | null | undefined;
  naPotezuId: string | null | undefined;
  turnToken: string | null | undefined;
  eliminiran: boolean;
  sustavBiraRijec: boolean;
  terminal: boolean;
  vezaSpremna: boolean;
}): boolean {
  return jeVlastitiDopusteniPotez(ulaz);
}

export function mozePoslatiRijec(ulaz: {
  rutaPartijaId: string | null | undefined;
  storePartijaId: string | null | undefined;
  mojIgracId: string | null | undefined;
  naPotezuId: string | null | undefined;
  turnToken: string | null | undefined;
  eliminiran: boolean;
  sustavBiraRijec: boolean;
  terminal: boolean;
  vezaSpremna: boolean;
  slanjeUTijeku: boolean;
  mozePokrenuti: boolean;
  /** Normalizirana puna riječ (prefiks + nastavak); null/prazno = nema slanja. */
  rijecZaSlanje: string | null | undefined;
  duljinaPrefiksa: number;
  stickyOdbijenaRijec?: string | null;
  imeUTijeku?: boolean;
}): boolean {
  if (!jeVlastitiDopusteniPotez(ulaz)) return false;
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
  rutaPartijaId: string | null | undefined;
  storePartijaId: string | null | undefined;
  mojIgracId: string | null | undefined;
  naPotezuId: string | null | undefined;
  turnToken: string | null | undefined;
  eliminiran: boolean;
  sustavBiraRijec: boolean;
  terminal: boolean;
  vezaSpremna: boolean;
  slanjeUTijeku: boolean;
  trajanjePotezaSek: number | null | undefined;
  mozePokrenuti: boolean;
}): boolean {
  if (!xPredajaVidljiv(ulaz)) return false;
  if (!jeVlastitiDopusteniPotez(ulaz)) return false;
  if (ulaz.slanjeUTijeku || !ulaz.mozePokrenuti) return false;
  return true;
}

/**
 * Je li draft još u kontekstu stamp-a (partija + originalni turnToken slanja)?
 * Transportni requestId nije dovoljan — novi potez može imati isti pending ACK/event.
 */
export function draftPripadaStampKontekstu(ulaz: {
  stamp: MobilniSendStamp | null | undefined;
  aktualnaPartijaId: string | null | undefined;
  aktualniTurnToken: string | null | undefined;
}): boolean {
  if (!ulaz.stamp) return false;
  const partija = ulaz.aktualnaPartijaId?.trim() || null;
  const token = ulaz.aktualniTurnToken?.trim() || null;
  if (!partija || !token) return false;
  return ulaz.stamp.partijaId === partija && ulaz.stamp.turnToken === token;
}

/** ACK-first clear: requestId + draft još pripada stamp kontekstu. */
export function smijeOcistitiMobilniDraftPoAck(ulaz: {
  ishod: 'prihvacen' | 'odbijen' | 'ignoriran';
  potvrdaRequestId: string;
  stamp: MobilniSendStamp | null | undefined;
  draftOciscenZaRequestId: string | null | undefined;
  aktualnaPartijaId: string | null | undefined;
  aktualniTurnToken: string | null | undefined;
}): boolean {
  if (ulaz.ishod !== 'prihvacen') return false;
  if (!ulaz.stamp) return false;
  if (ulaz.stamp.requestId !== ulaz.potvrdaRequestId) return false;
  if (ulaz.draftOciscenZaRequestId === ulaz.potvrdaRequestId) return false;
  // Zakašnjeli ACK starog poteza smije razriješiti zahtjev, ne brisati novi draft.
  if (
    !draftPripadaStampKontekstu({
      stamp: ulaz.stamp,
      aktualnaPartijaId: ulaz.aktualnaPartijaId,
      aktualniTurnToken: ulaz.aktualniTurnToken,
    })
  ) {
    return false;
  }
  return true;
}

/**
 * Odluka za mobilni `potez:prihvacen` event.
 * Ne koristi PrihvacenPotez.turnToken (token sljedećeg reda).
 * Transport se smije razriješiti uz aktivni requestId; brisanje drafta samo dok
 * draft još pripada stamp kontekstu. Puna korelacija naredbi → C04.
 */
export function odlukaMobilnogPrihvacenogEventa(ulaz: {
  jeVlastiti: boolean;
  prihvacenaRijec: string;
  stamp: MobilniSendStamp | null | undefined;
  draftOciscenZaRequestId: string | null | undefined;
  aktivniRequestId: string | null | undefined;
  aktivniVrsta: 'rijec' | 'ne-znam' | null | undefined;
  aktivniRijec: string | null | undefined;
  /** Samo još aktivni (ne već prihvaćen/odbijen) smije se završiti eventom. */
  aktivniStatus: string | null | undefined;
  aktualnaPartijaId: string | null | undefined;
  aktualniTurnToken: string | null | undefined;
}): { zavrsiRequestId: string | null; ocistiDraft: boolean } {
  const negativan = { zavrsiRequestId: null, ocistiDraft: false };
  if (!ulaz.jeVlastiti || !ulaz.stamp) return negativan;

  const rijec = ulaz.prihvacenaRijec.normalize('NFC').trim();
  if (!rijec || rijec !== ulaz.stamp.rijec) return negativan;

  const statusAktivan =
    ulaz.aktivniStatus === 'slanje' ||
    ulaz.aktivniStatus === 'nepoznat_ishod' ||
    ulaz.aktivniStatus === 'sinkronizacija';
  const aktivniPoklapa =
    statusAktivan &&
    ulaz.aktivniRequestId === ulaz.stamp.requestId &&
    ulaz.aktivniVrsta === 'rijec' &&
    (ulaz.aktivniRijec?.normalize('NFC').trim() ?? '') === ulaz.stamp.rijec;

  // requestId+riječ nisu potpuna korelacija (C04); ovdje samo razriješi in-flight transport.
  if (!aktivniPoklapa) return negativan;

  const zavrsiRequestId = ulaz.stamp.requestId;
  const vecOciscen = ulaz.draftOciscenZaRequestId === ulaz.stamp.requestId;
  const ocistiDraft =
    !vecOciscen &&
    draftPripadaStampKontekstu({
      stamp: ulaz.stamp,
      aktualnaPartijaId: ulaz.aktualnaPartijaId,
      aktualniTurnToken: ulaz.aktualniTurnToken,
    });

  return { zavrsiRequestId, ocistiDraft };
}

/** True ako event smije obrisati draft — zahtijeva korelirani aktivni zahtjev. */
export function smijeOcistitiMobilniDraftPoEventu(
  ulaz: Parameters<typeof odlukaMobilnogPrihvacenogEventa>[0],
): boolean {
  return odlukaMobilnogPrihvacenogEventa(ulaz).ocistiDraft;
}

/** Potvrda predaje: stamp mora odgovarati aktualnoj partiji i tokenu. */
export function smijePotvrditiPredaju(ulaz: {
  stampPartijaId: string | null | undefined;
  stampTurnToken: string | null | undefined;
  aktualnaPartijaId: string | null | undefined;
  aktualniTurnToken: string | null | undefined;
}): boolean {
  const stampP = ulaz.stampPartijaId?.trim() || null;
  const stampT = ulaz.stampTurnToken?.trim() || null;
  const aktP = ulaz.aktualnaPartijaId?.trim() || null;
  const aktT = ulaz.aktualniTurnToken?.trim() || null;
  if (!stampP || !stampT || !aktP || !aktT) return false;
  return stampP === aktP && stampT === aktT;
}
