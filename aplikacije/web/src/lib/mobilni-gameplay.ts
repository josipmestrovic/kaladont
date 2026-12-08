/**
 * Čiste odluke mobilnog gameplaya (#222 C01–C04).
 * Ne posjeduje store, kontroler ni socket — prima izvedene činjenice.
 */

export type MobilniGameplayLayout = 'kompaktni' | 'none';

export interface ZakljucaniBrojSjedala {
  partijaId: string;
  broj: number;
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
 * Svaki potvrđeni mobilni prikaz s poznatim brojem sjedala je kompaktni stol.
 */
export function odaberiMobilniGameplayLayout(ulaz: {
  jeMobilni: boolean | null | undefined;
  pocetniBrojSjedala: number | null | undefined;
}): MobilniGameplayLayout {
  if (ulaz.jeMobilni !== true) return 'none';
  const broj = normalizirajPocetniBrojSjedala(ulaz.pocetniBrojSjedala);
  if (broj === null) return 'none';
  return 'kompaktni';
}

export type StatusMobilnogUnosa = 'aktivan' | 'cekas-red' | 'povezivanje' | 'ispao' | 'neaktivan';

/**
 * Vidljivost je odvojena (montaža u prikazu igre). Ovdje: uređivanje, slanje i sivilo.
 * Sivo je zadano. Pending slanje ne sivi sklop — `siv` prati samo zabranu uređivanja.
 * Veza ima prednost nad eliminacijom; „Čekaš svoj red” samo uz tuđi aktivni potez.
 */
export function stanjeMobilnogSklopa(ulaz: {
  vezaSpremna: boolean;
  eliminiran: boolean;
  mozeUrediti: boolean;
  mozePoslati: boolean;
  cekaTudiPotez: boolean;
}): {
  uredjivanje: boolean;
  slanje: boolean;
  siv: boolean;
  status: StatusMobilnogUnosa;
} {
  const uredjivanje = ulaz.mozeUrediti;
  const slanje = uredjivanje && ulaz.mozePoslati;
  const siv = !uredjivanje;
  let status: StatusMobilnogUnosa;
  if (!ulaz.vezaSpremna) status = 'povezivanje';
  else if (ulaz.eliminiran) status = 'ispao';
  else if (!uredjivanje && ulaz.cekaTudiPotez) status = 'cekas-red';
  else if (!uredjivanje) status = 'neaktivan';
  else status = 'aktivan';
  return { uredjivanje, slanje, siv, status };
}

export type OdlukaDocka = 'rezerva' | 'tipkovnica' | 'info' | 'sivo';

/**
 * Što mobilni dock pokazuje. Samo iz stanja, ne iz teksta poruke.
 * Reconnect ne ulazi ovdje: info sloj ostaje, a „Povezivanje…” je samo izgled.
 */
export function odlukaDocka(ulaz: {
  eliminiran: boolean;
  mozeUrediti: boolean;
  jaDokazujem: boolean;
  jePocetniPrijelaz: boolean;
  sustavBiraRijec: boolean;
  gameplayZavrsen: boolean;
  zavrsniSazetak: boolean;
  fazaDokaza: boolean;
}): OdlukaDocka {
  if (ulaz.eliminiran) return 'rezerva';
  if (ulaz.mozeUrediti || ulaz.jaDokazujem) return 'tipkovnica';
  const info = ulaz.jePocetniPrijelaz
    || (ulaz.sustavBiraRijec && !ulaz.gameplayZavrsen)
    || ulaz.zavrsniSazetak
    || (ulaz.fazaDokaza && !ulaz.jaDokazujem && !ulaz.gameplayZavrsen);
  if (info) return 'info';
  return 'sivo';
}

/** Monotona revizija drafta — nikad ne resetira na 0 tijekom rute. */
export function sljedeciDraftRev(trenutni: number): number {
  return Math.max(0, trenutni) + 1;
}

/**
 * Treba li bumpati draftRev zbog nove prihvaćene vrijednosti nastavka.
 * Ista NFC vrijednost → bez bumpa.
 */
export function trebaBumpDraftRev(ulaz: {
  staraVrijednost: string;
  novaVrijednost: string;
}): boolean {
  return ulaz.staraVrijednost.normalize('NFC') !== ulaz.novaVrijednost.normalize('NFC');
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
  dijalogOtvoren?: boolean;
}): boolean {
  if (ulaz.dijalogOtvoren) return false;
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
  dijalogOtvoren?: boolean;
  /** Kutni X predaje i uz tajmer; stari pozivi i dalje traže isključen timer. */
  dozvoliUzTimer?: boolean;
}): boolean {
  if (ulaz.dijalogOtvoren) return false;
  if (!ulaz.dozvoliUzTimer && !xPredajaVidljiv(ulaz)) return false;
  if (!jeVlastitiDopusteniPotez(ulaz)) return false;
  if (ulaz.slanjeUTijeku || !ulaz.mozePokrenuti) return false;
  return true;
}

/**
 * ACK `prihvacen` smije očistiti draft samo ako draftRev još pripada toj naredbi.
 * Ne uspoređuj aktualni turnToken — prihvaćanje legitimno pomakne red.
 */
export function smijeOcistitiDraftPoAck(ulaz: {
  ishod: 'prihvacen' | 'odbijen' | 'ignoriran';
  potvrdaRequestId: string;
  zahtjevRequestId: string | null | undefined;
  zahtjevDraftRev: number | null | undefined;
  aktualniDraftRev: number;
  draftOciscenZaRequestId: string | null | undefined;
  aktualnaPartijaId: string | null | undefined;
  zahtjevPartijaId: string | null | undefined;
}): boolean {
  if (ulaz.ishod !== 'prihvacen') return false;
  if (!ulaz.zahtjevRequestId || ulaz.zahtjevRequestId !== ulaz.potvrdaRequestId) return false;
  if (ulaz.draftOciscenZaRequestId === ulaz.potvrdaRequestId) return false;
  const partija = ulaz.aktualnaPartijaId?.trim() || null;
  const zPartija = ulaz.zahtjevPartijaId?.trim() || null;
  if (!partija || !zPartija || partija !== zPartija) return false;
  if (ulaz.zahtjevDraftRev == null) return false;
  return ulaz.aktualniDraftRev === ulaz.zahtjevDraftRev;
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
