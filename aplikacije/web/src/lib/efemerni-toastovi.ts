/**
 * Jednokratni klijentski mikro-toastovi. Bez baze i bez serverskog upisa.
 * Zastava se piše tek kad je toast stvarno prikazan.
 */
import { jeSljedeciKalendarskiDan, lokalniDatumIso } from 'zajednicko';

export const KLJUC_EFEMERNIH_TOASTOVA = 'kaladont_efemerni_toastovi_v1';
export const TRAJANJE_EFEMERNOG_TOASTA_MS = 4000;

export type IdEfemernogToasta =
  | 'prvi_potez'
  | 'prva_pobjeda'
  | 'tri_zaredom'
  | 'pet_partija'
  | 'prva_eliminacija'
  | 'drugi_dan';

export const TEKSTOVI_EFEMERNIH_TOASTOVA: Record<IdEfemernogToasta, string> = {
  prvi_potez: 'Bravo za prvi odigrani potez!',
  prva_pobjeda: 'Prva pobjeda — kaladontski start!',
  tri_zaredom: 'Tri riječi zaredom — lanac je tvoj!',
  pet_partija: 'Pet partija iza tebe — postaješ redoviti igrač!',
  prva_eliminacija: 'Prva eliminacija — oštro oko!',
  drugi_dan: 'Drugi dan zaredom — streak je započeo!',
};

export const REDOSLIJED_EFEMERNIH_TOASTOVA: readonly IdEfemernogToasta[] = [
  'prvi_potez',
  'tri_zaredom',
  'prva_eliminacija',
  'prva_pobjeda',
  'pet_partija',
  'drugi_dan',
];

export type PohranaEfemernihToastova = {
  prikazani: Partial<Record<IdEfemernogToasta, true>>;
  zadnjiDanIgre?: string;
  /** Prihvaćeni, još neprikazani toastovi; preživljavaju reset partije. */
  naCekanju?: IdEfemernogToasta[];
  /** Toastovi koji još čekaju potpun profil; veteran-gate i dalje vrijedi. */
  cekaProfil?: IdEfemernogToasta[];
};

export type PohranaKlijenta = Pick<Storage, 'getItem' | 'setItem'> | null;

export type VeteranSnimka = {
  spreman: boolean;
  odigraneJavne?: number;
  pobjedeJavne?: number;
  eliminacijeJavne?: number;
  nizPrihvacenihRijeci?: number;
};

/** Ishod aktualne javne partije; treba kad profil stigne tek nakon spremanja. */
export type KorekcijaAktualnePartije = {
  ukljucenaUProfil: boolean;
  pobjeda: boolean;
  eliminacije: number;
  najduziNiz: number;
};

const PRAZNA_POHRANA: PohranaEfemernihToastova = { prikazani: {} };

let memorijskaPohrana: PohranaEfemernihToastova = { prikazani: {} };
/** True kad je zadnji zapis ostao samo u memoriji jer `setItem` nije uspio. */
let pisanjeUMemoriju = false;

export function praznaPohranaEfemernih(): PohranaEfemernihToastova {
  return { prikazani: {} };
}

function kopijaPohrane(pohrana: PohranaEfemernihToastova): PohranaEfemernihToastova {
  return {
    prikazani: { ...pohrana.prikazani },
    zadnjiDanIgre: pohrana.zadnjiDanIgre,
    naCekanju: pohrana.naCekanju ? [...pohrana.naCekanju] : undefined,
    cekaProfil: pohrana.cekaProfil ? [...pohrana.cekaProfil] : undefined,
  };
}

function procitajNaCekanju(vrijednost: unknown): IdEfemernogToasta[] | undefined {
  if (!Array.isArray(vrijednost)) return undefined;
  const ids = vrijednost.filter(jeIdEfemernogToasta);
  return ids.length > 0 ? ids : undefined;
}

export function kontekstDopustaEfemerniToast(
  kontekst: string | null | undefined,
): boolean {
  return (
    kontekst === 'javna' ||
    kontekst === 'privatna' ||
    kontekst === 'trening' ||
    kontekst === 'izazov'
  );
}

function jeIdEfemernogToasta(vrijednost: unknown): vrijednost is IdEfemernogToasta {
  return (
    vrijednost === 'prvi_potez' ||
    vrijednost === 'prva_pobjeda' ||
    vrijednost === 'tri_zaredom' ||
    vrijednost === 'pet_partija' ||
    vrijednost === 'prva_eliminacija' ||
    vrijednost === 'drugi_dan'
  );
}

export function procitajPohranuEfemernih(
  storage: PohranaKlijenta,
): PohranaEfemernihToastova {
  if (!storage) return kopijaPohrane(memorijskaPohrana);
  try {
    const sirovo = storage.getItem(KLJUC_EFEMERNIH_TOASTOVA);
    if (!sirovo) {
      return pisanjeUMemoriju ? kopijaPohrane(memorijskaPohrana) : praznaPohranaEfemernih();
    }
    const parsed = JSON.parse(sirovo) as unknown;
    if (!parsed || typeof parsed !== 'object') {
      return pisanjeUMemoriju ? kopijaPohrane(memorijskaPohrana) : praznaPohranaEfemernih();
    }
    const zapis = parsed as {
      prikazani?: unknown;
      zadnjiDanIgre?: unknown;
      naCekanju?: unknown;
      cekaProfil?: unknown;
    };
    const prikazani: Partial<Record<IdEfemernogToasta, true>> = {};
    if (zapis.prikazani && typeof zapis.prikazani === 'object') {
      for (const [kljuc, vrijednost] of Object.entries(zapis.prikazani)) {
        if (jeIdEfemernogToasta(kljuc) && vrijednost === true) prikazani[kljuc] = true;
      }
    }
    const zadnjiDanIgre =
      typeof zapis.zadnjiDanIgre === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(zapis.zadnjiDanIgre)
        ? zapis.zadnjiDanIgre
        : undefined;
    return {
      prikazani,
      zadnjiDanIgre,
      naCekanju: procitajNaCekanju(zapis.naCekanju),
      cekaProfil: procitajNaCekanju(zapis.cekaProfil),
    };
  } catch {
    return kopijaPohrane(memorijskaPohrana);
  }
}

export function zapisiPohranuEfemernih(
  storage: PohranaKlijenta,
  pohrana: PohranaEfemernihToastova,
): void {
  memorijskaPohrana = kopijaPohrane(pohrana);
  if (!storage) {
    pisanjeUMemoriju = true;
    return;
  }
  try {
    storage.setItem(KLJUC_EFEMERNIH_TOASTOVA, JSON.stringify(pohrana));
    pisanjeUMemoriju = false;
  } catch {
    pisanjeUMemoriju = true;
  }
}

function filtrirajNeprikazane(
  ids: readonly IdEfemernogToasta[],
  pohrana: PohranaEfemernihToastova,
): IdEfemernogToasta[] {
  return REDOSLIJED_EFEMERNIH_TOASTOVA.filter(
    (id) => ids.includes(id) && pohrana.prikazani[id] !== true,
  );
}

export function zapamtiCekajuceEfemerneToastove(
  storage: PohranaKlijenta,
  ids: readonly IdEfemernogToasta[],
  cekaProfil: readonly IdEfemernogToasta[] = [],
): void {
  const pohrana = procitajPohranuEfemernih(storage);
  const jedinstveni = filtrirajNeprikazane(ids, pohrana);
  const cekajuProfil = filtrirajNeprikazane(cekaProfil, pohrana).filter(
    (id) => !jedinstveni.includes(id),
  );
  zapisiPohranuEfemernih(storage, {
    ...pohrana,
    naCekanju: jedinstveni.length > 0 ? jedinstveni : undefined,
    cekaProfil: cekajuProfil.length > 0 ? cekajuProfil : undefined,
  });
}

export function procitajCekajuceEfemerneToastove(
  storage: PohranaKlijenta,
): IdEfemernogToasta[] {
  const pohrana = procitajPohranuEfemernih(storage);
  return (pohrana.naCekanju ?? []).filter((id) => pohrana.prikazani[id] !== true);
}

export function procitajCekajuceProfilToastove(
  storage: PohranaKlijenta,
): IdEfemernogToasta[] {
  const pohrana = procitajPohranuEfemernih(storage);
  return (pohrana.cekaProfil ?? []).filter((id) => pohrana.prikazani[id] !== true);
}

export function toastJeVecPrikazan(
  pohrana: PohranaEfemernihToastova,
  id: IdEfemernogToasta,
): boolean {
  return pohrana.prikazani[id] === true;
}

export function oznaciToastPrikazanim(
  storage: PohranaKlijenta,
  id: IdEfemernogToasta,
): PohranaEfemernihToastova {
  const pohrana = procitajPohranuEfemernih(storage);
  if (pohrana.prikazani[id]) return pohrana;
  const sljedeca = {
    ...pohrana,
    prikazani: { ...pohrana.prikazani, [id]: true as const },
    naCekanju: (pohrana.naCekanju ?? []).filter((stavka) => stavka !== id),
    cekaProfil: (pohrana.cekaProfil ?? []).filter((stavka) => stavka !== id),
  };
  zapisiPohranuEfemernih(storage, sljedeca);
  return sljedeca;
}

export function veteranTrebaCekatiProfil(id: IdEfemernogToasta): boolean {
  return id !== 'drugi_dan';
}

export function profilUkljucujeAktualnuJavnuPartiju(ulaz: {
  javna: boolean;
  odigraneJavne: number | undefined;
  odigranoNakonPartije: unknown;
}): boolean {
  return (
    ulaz.javna &&
    typeof ulaz.odigraneJavne === 'number' &&
    typeof ulaz.odigranoNakonPartije === 'number' &&
    Number.isFinite(ulaz.odigranoNakonPartije) &&
    ulaz.odigraneJavne === ulaz.odigranoNakonPartije
  );
}

function nenegativanBroj(vrijednost: number | undefined): number {
  return typeof vrijednost === 'number' && Number.isFinite(vrijednost) && vrijednost > 0
    ? vrijednost
    : 0;
}

/**
 * Ako je profil već uračunao aktualnu javnu partiju, veteran-gate za prve
 * toastove mora gledati stanje prije te partije. `pet_partija` ostaje na
 * sirovom broju jer prag već dopušta točno 5.
 */
export function veteranBezAktualnePartije(
  veteran: VeteranSnimka,
  korekcija: KorekcijaAktualnePartije | null | undefined,
): VeteranSnimka {
  if (!veteran.spreman || !korekcija?.ukljucenaUProfil) return veteran;
  const nizProfila = nenegativanBroj(veteran.nizPrihvacenihRijeci);
  const nizPartije = nenegativanBroj(korekcija.najduziNiz);
  return {
    ...veteran,
    odigraneJavne: Math.max(0, nenegativanBroj(veteran.odigraneJavne) - 1),
    pobjedeJavne: Math.max(0, nenegativanBroj(veteran.pobjedeJavne) - (korekcija.pobjeda ? 1 : 0)),
    eliminacijeJavne: Math.max(
      0,
      nenegativanBroj(veteran.eliminacijeJavne) - nenegativanBroj(korekcija.eliminacije),
    ),
    // Ako profil nije strogo iznad niza ove partije, niz je mogao nastati baš sada.
    nizPrihvacenihRijeci: nizProfila > nizPartije ? nizProfila : Math.min(nizProfila, 2),
  };
}

/** Već prihvaćen red na čekanju ne smije veteran-gate ugasiti bez prikaza. */
export function veteranSmijePreskociti(
  id: IdEfemernogToasta,
  veteran: VeteranSnimka,
  naCekanju: readonly IdEfemernogToasta[] | undefined,
  korekcija?: KorekcijaAktualnePartije | null,
): boolean {
  if (naCekanju?.includes(id)) return false;
  return veteranVecOstvario(id, veteran, korekcija);
}

export function veteranVecOstvario(
  id: IdEfemernogToasta,
  veteran: VeteranSnimka,
  korekcija?: KorekcijaAktualnePartije | null,
): boolean {
  if (!veteran.spreman) return false;
  const zaPrve = veteranBezAktualnePartije(veteran, korekcija);
  switch (id) {
    case 'prvi_potez':
      return (zaPrve.odigraneJavne ?? 0) > 0;
    case 'prva_pobjeda':
      return (zaPrve.pobjedeJavne ?? 0) > 0;
    case 'tri_zaredom':
      // Nakon reloada na rezultatima niz ove partije može biti nepoznat.
      if (korekcija?.ukljucenaUProfil && nenegativanBroj(korekcija.najduziNiz) === 0) {
        return false;
      }
      return (zaPrve.nizPrihvacenihRijeci ?? 0) >= 3;
    case 'pet_partija':
      // Strogo više od 5: nakon 5. javne profil može već biti 5, a toast još nije prikazan.
      return (veteran.odigraneJavne ?? 0) > 5;
    case 'prva_eliminacija':
      return (zaPrve.eliminacijeJavne ?? 0) > 0;
    case 'drugi_dan':
      return false;
  }
}

export function veteranIzProfila(
  profil: unknown,
  potpun: boolean,
): VeteranSnimka {
  if (!potpun || !profil || typeof profil !== 'object') return { spreman: false };
  const zapis = profil as {
    odigraneJavne?: unknown;
    pobjedeJavne?: unknown;
    eliminacijeJavne?: unknown;
    dnk?: { metrike?: { nizPrihvacenihRijeci?: unknown } };
  };
  return {
    spreman: true,
    odigraneJavne: typeof zapis.odigraneJavne === 'number' ? zapis.odigraneJavne : undefined,
    pobjedeJavne: typeof zapis.pobjedeJavne === 'number' ? zapis.pobjedeJavne : undefined,
    eliminacijeJavne:
      typeof zapis.eliminacijeJavne === 'number' ? zapis.eliminacijeJavne : undefined,
    nizPrihvacenihRijeci:
      typeof zapis.dnk?.metrike?.nizPrihvacenihRijeci === 'number'
        ? zapis.dnk.metrike.nizPrihvacenihRijeci
        : undefined,
  };
}

export function kandidatiNakonPrihvata(ulaz: {
  kontekst: string | null | undefined;
  mojPotez: boolean;
  streak: number;
}): IdEfemernogToasta[] {
  if (!kontekstDopustaEfemerniToast(ulaz.kontekst) || !ulaz.mojPotez) return [];
  const ids: IdEfemernogToasta[] = ['prvi_potez'];
  if (ulaz.streak >= 3) ids.push('tri_zaredom');
  return ids;
}

export function kandidatPrveEliminacije(ulaz: {
  kontekst: string | null | undefined;
  bodZa: string | null | undefined;
  mojIgracId: string | null | undefined;
}): IdEfemernogToasta[] {
  if (!kontekstDopustaEfemerniToast(ulaz.kontekst)) return [];
  if (!ulaz.mojIgracId || ulaz.bodZa !== ulaz.mojIgracId) return [];
  return ['prva_eliminacija'];
}

export function ishodDanaIgre(
  zadnjiDanIgre: string | undefined,
  danas: string,
): { toastDrugiDan: boolean; sljedeciZadnjiDan: string } {
  if (!zadnjiDanIgre) return { toastDrugiDan: false, sljedeciZadnjiDan: danas };
  if (zadnjiDanIgre === danas) return { toastDrugiDan: false, sljedeciZadnjiDan: danas };
  if (jeSljedeciKalendarskiDan(zadnjiDanIgre, danas)) {
    return { toastDrugiDan: true, sljedeciZadnjiDan: danas };
  }
  return { toastDrugiDan: false, sljedeciZadnjiDan: danas };
}

export function kandidatiNakonZavrsetka(ulaz: {
  kontekst: string | null | undefined;
  uzivo: boolean;
  pobjeda: boolean;
  odigranoJavno: unknown;
  pohrana: PohranaEfemernihToastova;
  sada?: Date;
}): { toastovi: IdEfemernogToasta[]; pohrana: PohranaEfemernihToastova } {
  if (!ulaz.uzivo || !kontekstDopustaEfemerniToast(ulaz.kontekst)) {
    return { toastovi: [], pohrana: ulaz.pohrana };
  }
  const toastovi: IdEfemernogToasta[] = [];
  if (ulaz.pobjeda) toastovi.push('prva_pobjeda');
  if (
    ulaz.kontekst === 'javna' &&
    typeof ulaz.odigranoJavno === 'number' &&
    Number.isFinite(ulaz.odigranoJavno) &&
    ulaz.odigranoJavno >= 5
  ) {
    toastovi.push('pet_partija');
  }
  const danas = lokalniDatumIso(ulaz.sada ?? new Date());
  const dan = ishodDanaIgre(ulaz.pohrana.zadnjiDanIgre, danas);
  if (dan.toastDrugiDan) toastovi.push('drugi_dan');
  return {
    toastovi,
    pohrana: { ...ulaz.pohrana, zadnjiDanIgre: dan.sljedeciZadnjiDan },
  };
}

export function efemerniToastBlokiran(ulaz: {
  firstTimeHint: boolean;
  toastNagradeVidljiv: boolean;
  uMobilnomFokusu: boolean;
  greskaVidljiva: boolean;
  dostignuceVidljivo: boolean;
}): boolean {
  return (
    ulaz.firstTimeHint ||
    ulaz.toastNagradeVidljiv ||
    ulaz.uMobilnomFokusu ||
    ulaz.greskaVidljiva ||
    ulaz.dostignuceVidljivo
  );
}

export function dodajURedEfemernih(
  red: readonly IdEfemernogToasta[],
  kandidati: readonly IdEfemernogToasta[],
  aktivni: IdEfemernogToasta | null,
): IdEfemernogToasta[] {
  const vidjeni = new Set<IdEfemernogToasta>(red);
  if (aktivni) vidjeni.add(aktivni);
  const sljedeci = [...red];
  for (const id of REDOSLIJED_EFEMERNIH_TOASTOVA) {
    if (!kandidati.includes(id) || vidjeni.has(id)) continue;
    sljedeci.push(id);
    vidjeni.add(id);
  }
  return sljedeci;
}

export function storageEfemernihToastova(): PohranaKlijenta {
  try {
    if (typeof localStorage === 'undefined') return null;
    localStorage.getItem(KLJUC_EFEMERNIH_TOASTOVA);
    return localStorage;
  } catch {
    return null;
  }
}

export function kljucEliminacijeZaEfemerni(elim: {
  dogadajId?: string | null;
  igracId: string;
  plasman: number;
}): string {
  const id = elim.dogadajId?.trim();
  return id || `${elim.igracId}:${elim.plasman}`;
}

export function resetirajMemorijuEfemernihZaTest(): void {
  memorijskaPohrana = { ...PRAZNA_POHRANA, prikazani: {} };
  pisanjeUMemoriju = false;
}
