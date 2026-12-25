import {
  TRAJANJE_EFEMERNOG_TOASTA_MS,
  TEKSTOVI_EFEMERNIH_TOASTOVA,
  dodajURedEfemernih,
  efemerniToastBlokiran,
  kandidatiNakonPrihvata,
  kandidatiNakonZavrsetka,
  kandidatPrveEliminacije,
  oznaciToastPrikazanim,
  procitajPohranuEfemernih,
  storageEfemernihToastova,
  toastJeVecPrikazan,
  veteranIzProfila,
  veteranTrebaCekatiProfil,
  veteranVecOstvario,
  zapisiPohranuEfemernih,
  type IdEfemernogToasta,
  type VeteranSnimka,
} from './efemerni-toastovi.js';

let aktivniId = $state<IdEfemernogToasta | null>(null);
let red = $state<IdEfemernogToasta[]>([]);
let cekajuciProfil = $state<IdEfemernogToasta[]>([]);
let timer: ReturnType<typeof setTimeout> | null = null;
let veteran: VeteranSnimka = { spreman: false };
let blokiran = false;

export function dohvatiEfemerniToast() {
  return {
    get poruka() {
      return aktivniId ? TEKSTOVI_EFEMERNIH_TOASTOVA[aktivniId] : null;
    },
    get id() {
      return aktivniId;
    },
  };
}

function ocistiTimer(): void {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
}

function prikaziSljedeciAkoSlobodno(): void {
  if (aktivniId || blokiran || red.length === 0) return;
  const sljedeci = red[0]!;
  red = red.slice(1);
  aktivniId = sljedeci;
  ocistiTimer();
  timer = setTimeout(() => {
    zatvoriEfemerniToast();
  }, TRAJANJE_EFEMERNOG_TOASTA_MS);
}

export function postaviVeteranSnimku(profil: unknown, potpun: boolean): void {
  veteran = veteranIzProfila(profil, potpun);
  if (!veteran.spreman || cekajuciProfil.length === 0) return;
  const ponovno = cekajuciProfil;
  cekajuciProfil = [];
  predloziEfemerneToastove(ponovno);
}

export function postaviBlokaduEfemernogToasta(ulaz: {
  firstTimeHint: boolean;
  toastNagradeVidljiv: boolean;
  uMobilnomFokusu: boolean;
  greskaVidljiva: boolean;
  dostignuceVidljivo: boolean;
}): void {
  blokiran = efemerniToastBlokiran(ulaz);
  if (!blokiran) prikaziSljedeciAkoSlobodno();
}

export function predloziEfemerneToastove(kandidati: readonly IdEfemernogToasta[]): void {
  if (kandidati.length === 0) return;
  const storage = storageEfemernihToastova();
  const pohrana = procitajPohranuEfemernih(storage);
  const zaRed: IdEfemernogToasta[] = [];
  const josCeka: IdEfemernogToasta[] = [];
  for (const id of kandidati) {
    if (toastJeVecPrikazan(pohrana, id)) continue;
    if (veteranTrebaCekatiProfil(id) && !veteran.spreman) {
      if (!cekajuciProfil.includes(id) && !josCeka.includes(id)) josCeka.push(id);
      continue;
    }
    if (veteranVecOstvario(id, veteran)) {
      oznaciToastPrikazanim(storage, id);
      continue;
    }
    zaRed.push(id);
  }
  if (josCeka.length > 0) cekajuciProfil = [...cekajuciProfil, ...josCeka];
  red = dodajURedEfemernih(red, zaRed, aktivniId);
  prikaziSljedeciAkoSlobodno();
}

export function zabiljeziEfemerniPrihvat(ulaz: {
  kontekst: string | null | undefined;
  mojPotez: boolean;
  streak: number;
}): void {
  predloziEfemerneToastove(kandidatiNakonPrihvata(ulaz));
}

export function zabiljeziEfemernuEliminaciju(ulaz: {
  kontekst: string | null | undefined;
  bodZa: string | null | undefined;
  mojIgracId: string | null | undefined;
}): void {
  predloziEfemerneToastove(kandidatPrveEliminacije(ulaz));
}

export function zabiljeziEfemerniZavrsetak(ulaz: {
  kontekst: string | null | undefined;
  uzivo: boolean;
  pobjeda: boolean;
  odigranoJavno: unknown;
  sada?: Date;
}): void {
  const storage = storageEfemernihToastova();
  const pohrana = procitajPohranuEfemernih(storage);
  const ishod = kandidatiNakonZavrsetka({ ...ulaz, pohrana });
  zapisiPohranuEfemernih(storage, ishod.pohrana);
  predloziEfemerneToastove(ishod.toastovi);
}

export function zatvoriEfemerniToast(): void {
  ocistiTimer();
  if (aktivniId) {
    oznaciToastPrikazanim(storageEfemernihToastova(), aktivniId);
    aktivniId = null;
  }
  prikaziSljedeciAkoSlobodno();
}

export function resetirajEfemerneToastoveZaPartiju(): void {
  ocistiTimer();
  aktivniId = null;
  red = [];
  cekajuciProfil = [];
}
