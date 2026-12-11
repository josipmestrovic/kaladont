/** Pamćenje potvrđeno završenih partija u sesiji (#192). */

const KLJUC_SESSION = 'kaladont-zavrsene-partije-v1';
const MAX_SPREMLJENIH = 40;

/** FIFO redoslijed umetanja — Set zadržava umetanje, ali trim treba eksplicitan red. */
const zavrseneRedoslijed: string[] = [];
const zavrsene = new Set<string>();
let ucitanoIzSession = false;

function ogranicizavrseneNaMax(): void {
  while (zavrseneRedoslijed.length > MAX_SPREMLJENIH) {
    const stari = zavrseneRedoslijed.shift();
    if (stari) zavrsene.delete(stari);
  }
}

function ucitajIzSessionAkoTreba(): void {
  if (ucitanoIzSession) return;
  ucitanoIzSession = true;
  if (typeof sessionStorage === 'undefined') return;
  try {
    const sirovo = sessionStorage.getItem(KLJUC_SESSION);
    if (!sirovo) return;
    const lista = JSON.parse(sirovo) as unknown;
    if (!Array.isArray(lista)) return;
    for (const id of lista) {
      if (typeof id !== 'string' || id.length === 0 || zavrsene.has(id)) continue;
      zavrsene.add(id);
      zavrseneRedoslijed.push(id);
    }
    ogranicizavrseneNaMax();
  } catch {
    /* ignore */
  }
}

function spremiUSession(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(KLJUC_SESSION, JSON.stringify(zavrseneRedoslijed.slice(-MAX_SPREMLJENIH)));
  } catch {
    /* ignore */
  }
}

/** Potvrđen kraj (socket `partija:kraj` ili lokalni e2e emit). */
export function oznaciPartijuZavrsenom(partijaId: string): void {
  if (!partijaId) return;
  ucitajIzSessionAkoTreba();
  if (zavrsene.has(partijaId)) return;
  zavrsene.add(partijaId);
  zavrseneRedoslijed.push(partijaId);
  ogranicizavrseneNaMax();
  spremiUSession();
}

export function jePartijaPoznatoZavrsena(partijaId: string | undefined | null): boolean {
  if (!partijaId) return false;
  ucitajIzSessionAkoTreba();
  return zavrsene.has(partijaId);
}

/** Samo za testove — ne koristiti u produkcijskom UI-ju. */
export function resetirajZavrsenePartijeZaTestove(): void {
  zavrsene.clear();
  zavrseneRedoslijed.length = 0;
  ucitanoIzSession = true;
}

/** Broj zapisa u memoriji (testovi). */
export function brojZavrsenihPartijaZaTestove(): number {
  ucitajIzSessionAkoTreba();
  return zavrsene.size;
}

export type PrikazRutePartije = 'rezultati' | 'zavrsni_tijek' | 'zavrsena_info' | 'aktivna' | 'nepoznato';

/**
 * Što prikazati na `/partija/[id]`.
 * - rezultati / zavrsni_tijek: valjani kraj u storeu za ISTU rutu (#187)
 * - zavrsena_info: potvrđeno završeno, nema rezultata za nastavak (#192)
 * - aktivna: živa partija na ovoj ruti
 * - nepoznato: čekamo sync / prvo učitavanje
 */
export function odlukaPrikazaRutePartije(ulaz: {
  rutaPartijaId: string | undefined;
  stanjePartijaId: string | null;
  krajPartijaId: string | null | undefined;
  prikaziRezultate: boolean;
  poznatoZavrsena: boolean;
  /** Autoritativni NEMA_PARTIJE — napusti beskonačno „Učitavanje…”. */
  partijaNedostupna?: boolean;
}): PrikazRutePartije {
  const ruta = ulaz.rutaPartijaId;
  if (!ruta) return 'nepoznato';

  // Rezultati / tijek samo ako kraj pripada ovoj ruti — ne tuđoj aktivnoj partiji.
  if (ulaz.krajPartijaId === ruta) {
    return ulaz.prikaziRezultate ? 'rezultati' : 'zavrsni_tijek';
  }

  if (ulaz.poznatoZavrsena) return 'zavrsena_info';

  // Cold-open / nestala partija: autoritativni sync, ne klijentska heuristika.
  if (ulaz.partijaNedostupna) return 'zavrsena_info';

  if (ulaz.stanjePartijaId === ruta) return 'aktivna';

  return 'nepoznato';
}

/**
 * Što smijemo napraviti pri izlazu s pregleda završene partije.
 * Nikad ne dirati store ni emitirati izadji ako je u storeu druga (aktivna) partija.
 */
export function akcijaNakonPregledaZavrsenePartije(ulaz: {
  zavrsenaPartijaId: string | undefined | null;
  stanjePartijaId: string | null;
}): {
  oznaciId: string;
  ocistiLokalno: boolean;
  emitirajIzadji: boolean;
} | null {
  const id = ulaz.zavrsenaPartijaId;
  if (!id) return null;
  const storeJeOvaPartija = ulaz.stanjePartijaId === id;
  return {
    oznaciId: id,
    ocistiLokalno: storeJeOvaPartija,
    emitirajIzadji: storeJeOvaPartija,
  };
}

/**
 * #187: prazan sync (NEMA_PARTIJE) ne smije dignuti „Igra više nije dostupna”
 * kad već imamo lokalni kraj ili sesijski zapis završene partije.
 */
export function trebaPostavitiPartijuNedostupnu(ulaz: {
  syncPartijaId: string;
  lokalniKrajPartijaId?: string | null;
  /** Ako je zadano, ne čitaj session; inače koristi jePartijaPoznatoZavrsena. */
  poznatoZavrsena?: boolean;
}): boolean {
  if (!ulaz.syncPartijaId) return true;
  if (ulaz.lokalniKrajPartijaId === ulaz.syncPartijaId) return false;
  const poznato =
    ulaz.poznatoZavrsena !== undefined
      ? ulaz.poznatoZavrsena
      : jePartijaPoznatoZavrsena(ulaz.syncPartijaId);
  if (poznato) return false;
  return true;
}

/**
 * #200: privremeni izlet u Obavijesti ne smije obrisati `stanje.kraj` tijekom posjeta.
 * #293: isto vrijedi za profil — Back s profila mora vratiti završni ekran s rezultatima.
 * #208: Back s Obavijesti ne vraća na rezultate — to rješava politika-povratka (naslovnica).
 * Ostali odlasci zadržavaju postojeće čišćenje.
 */
export function trebaOcistitiStorePriNavigaciji(ulaz: {
  odredistePathname: string | null | undefined;
}): boolean {
  if (!ulaz.odredistePathname) return true;
  if (ulaz.odredistePathname === '/obavijesti') return false;
  return ulaz.odredistePathname !== '/profil' && !ulaz.odredistePathname.startsWith('/profil/');
}

/**
 * #187: klijentska heuristika (npr. 3 s neslaganja ruta↔store) ne smije
 * proglasiti partiju nedostupnom — to radi samo autoritativni sync ACK
 * (`postaviSpremnostPartije('nedostupna')` / NEMA_PARTIJE).
 */
export function smijeHeuristikaRuteProglasitiNedostupnom(ulaz: {
  ocekivaniId: string | undefined;
  stanjePartijaId: string | null;
  socketSpremno: boolean;
  /** Sync još traje ili se tek očekuje nakon reconnecta. */
  syncUTijekuIliOcekivan?: boolean;
}): boolean {
  void ulaz;
  return false;
}
