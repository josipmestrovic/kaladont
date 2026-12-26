import {
  TRAJANJE_EFEMERNOG_TOASTA_MS,
  TEKSTOVI_EFEMERNIH_TOASTOVA,
  dodajURedEfemernih,
  PAUZA_NAKON_TOASTA_NAGRADE_MS,
  efemerniToastBlokiran,
  kandidatiNakonPrihvata,
  kandidatiNakonZavrsetka,
  kandidatPrveEliminacije,
  oznaciToastPrikazanim,
  korekcijaIzKontekstaCekanja,
  procitajCekajuceEfemerneToastove,
  procitajCekajuceProfilToastove,
  procitajKontekstCekanjaProfila,
  procitajPohranuEfemernih,
  storageEfemernihToastova,
  toastJeVecPrikazan,
  veteranIzProfila,
  veteranTrebaCekatiProfil,
  veteranSmijePreskociti,
  zapamtiCekajuceEfemerneToastove,
  zapamtiKontekstCekanjaProfila,
  zapisiPohranuEfemernih,
  type IdEfemernogToasta,
  type KontekstCekanjaProfila,
  type KorekcijaAktualnePartije,
  type VeteranSnimka,
} from './efemerni-toastovi.js';

let aktivniId = $state<IdEfemernogToasta | null>(null);
let red = $state<IdEfemernogToasta[]>([]);
let cekajuciProfil = $state<IdEfemernogToasta[]>([]);
let timer: ReturnType<typeof setTimeout> | null = null;
let sakrivenZbogKriticne = $state(false);
let preostaloPrikazaMs = TRAJANJE_EFEMERNOG_TOASTA_MS;
let pocetakPrikazaMs = 0;
let veteran: VeteranSnimka = { spreman: false };
let korekcijaPartije: KorekcijaAktualnePartije | null = null;
/** Dok stranica ne javi aktualne blokade, toast se ne prikazuje. */
let blokiran = true;
let pauzaNakonNagrade = false;
let timerPauzeNakonNagrade: ReturnType<typeof setTimeout> | null = null;
let prethodnaNagradaVidljiva = false;
let zadnjaBlokada: {
  firstTimeHint: boolean;
  toastNagradeVidljiv: boolean;
  uMobilnomFokusu: boolean;
  greskaVidljiva: boolean;
  kriticnaVidljiva?: boolean;
} | null = null;

export function dohvatiEfemerniToast() {
  return {
    get poruka() {
      if (sakrivenZbogKriticne) return null;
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

function spremiRedNaCekanju(): void {
  zapamtiCekajuceEfemerneToastove(storageEfemernihToastova(), [...red], [...cekajuciProfil]);
}

function prikaziSljedeciAkoSlobodno(): void {
  if (aktivniId || blokiran || red.length === 0) return;
  const sljedeci = red[0]!;
  red = red.slice(1);
  aktivniId = sljedeci;
  sakrivenZbogKriticne = false;
  preostaloPrikazaMs = TRAJANJE_EFEMERNOG_TOASTA_MS;
  pocetakPrikazaMs = Date.now();
  oznaciToastPrikazanim(storageEfemernihToastova(), sljedeci);
  spremiRedNaCekanju();
  ocistiTimer();
  timer = setTimeout(() => {
    zatvoriEfemerniToast();
  }, TRAJANJE_EFEMERNOG_TOASTA_MS);
}

function pauzirajAktivniZbogKriticne(): void {
  if (!aktivniId || sakrivenZbogKriticne) return;
  sakrivenZbogKriticne = true;
  preostaloPrikazaMs = Math.max(0, preostaloPrikazaMs - (Date.now() - pocetakPrikazaMs));
  ocistiTimer();
}

function nastaviAktivniNakonKriticne(): void {
  if (!sakrivenZbogKriticne) return;
  sakrivenZbogKriticne = false;
  if (!aktivniId) return;
  if (preostaloPrikazaMs <= 0) {
    zatvoriEfemerniToast();
    return;
  }
  pocetakPrikazaMs = Date.now();
  ocistiTimer();
  timer = setTimeout(() => {
    zatvoriEfemerniToast();
  }, preostaloPrikazaMs);
}

export function postaviKontekstCekanjaProfila(kontekst: KontekstCekanjaProfila): void {
  zapamtiKontekstCekanjaProfila(storageEfemernihToastova(), kontekst);
}

export function postaviVeteranSnimku(
  profil: unknown,
  potpun: boolean,
  korekcija: KorekcijaAktualnePartije | null = null,
  partijaId: string | null = null,
): void {
  veteran = veteranIzProfila(profil, potpun);
  const spremljeni = procitajKontekstCekanjaProfila(storageEfemernihToastova());
  const korekcijaCekanja =
    spremljeni && partijaId && spremljeni.partijaId !== partijaId
      ? korekcijaIzKontekstaCekanja(spremljeni, veteran.odigraneJavne)
      : null;
  // Nedovršeni stari kontekst ne smije preuzeti korekciju kasnije javne partije.
  const stariKontekstSmije =
    Boolean(korekcijaCekanja?.ukljucenaUProfil) &&
    !(spremljeni && !spremljeni.zavrsena && korekcija?.ukljucenaUProfil);
  korekcijaPartije = veteran.spreman ? (stariKontekstSmije ? korekcijaCekanja : korekcija) : null;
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
  kriticnaVidljiva?: boolean;
}): void {
  zadnjaBlokada = ulaz;
  if (prethodnaNagradaVidljiva && !ulaz.toastNagradeVidljiv) {
    pauzaNakonNagrade = true;
    if (timerPauzeNakonNagrade !== null) clearTimeout(timerPauzeNakonNagrade);
    timerPauzeNakonNagrade = setTimeout(() => {
      timerPauzeNakonNagrade = null;
      pauzaNakonNagrade = false;
      if (!zadnjaBlokada) return;
      blokiran = efemerniToastBlokiran({ ...zadnjaBlokada, pauzaNakonNagrade: false });
      if (!blokiran) prikaziSljedeciAkoSlobodno();
    }, PAUZA_NAKON_TOASTA_NAGRADE_MS);
  }
  prethodnaNagradaVidljiva = ulaz.toastNagradeVidljiv;
  blokiran = efemerniToastBlokiran({ ...ulaz, pauzaNakonNagrade });
  if (ulaz.kriticnaVidljiva) pauzirajAktivniZbogKriticne();
  else nastaviAktivniNakonKriticne();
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
    if (veteranSmijePreskociti(id, veteran, pohrana.naCekanju, korekcijaPartije)) {
      oznaciToastPrikazanim(storage, id);
      continue;
    }
    zaRed.push(id);
  }
  if (josCeka.length > 0) cekajuciProfil = [...cekajuciProfil, ...josCeka];
  red = dodajURedEfemernih(red, zaRed, aktivniId);
  spremiRedNaCekanju();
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
  aktivniId = null;
  sakrivenZbogKriticne = false;
  spremiRedNaCekanju();
  prikaziSljedeciAkoSlobodno();
}

export function obnoviCekajuceEfemerneToastove(): void {
  const storage = storageEfemernihToastova();
  const prihvaceni = procitajCekajuceEfemerneToastove(storage);
  const cekajuProfil = procitajCekajuceProfilToastove(storage);
  if (prihvaceni.length > 0) {
    red = dodajURedEfemernih(red, prihvaceni, aktivniId);
  }
  if (cekajuProfil.length > 0) {
    predloziEfemerneToastove(cekajuProfil);
    return;
  }
  if (prihvaceni.length === 0) return;
  spremiRedNaCekanju();
  prikaziSljedeciAkoSlobodno();
}

export function resetirajEfemerneToastoveZaPartiju(): void {
  ocistiTimer();
  if (timerPauzeNakonNagrade !== null) {
    clearTimeout(timerPauzeNakonNagrade);
    timerPauzeNakonNagrade = null;
  }
  pauzaNakonNagrade = false;
  prethodnaNagradaVidljiva = false;
  zadnjaBlokada = null;
  sakrivenZbogKriticne = false;
  preostaloPrikazaMs = TRAJANJE_EFEMERNOG_TOASTA_MS;
  // Nova partija još nije javila blokade; ne prikazuj dok ih stranica ne postavi.
  blokiran = true;
  veteran = { spreman: false };
  korekcijaPartije = null;
  if (aktivniId) {
    oznaciToastPrikazanim(storageEfemernihToastova(), aktivniId);
  }
  const preostaliRed = [...red];
  const preostaliProfil = [...cekajuciProfil];
  aktivniId = null;
  red = [];
  cekajuciProfil = [];
  zapamtiCekajuceEfemerneToastove(storageEfemernihToastova(), preostaliRed, preostaliProfil);
  obnoviCekajuceEfemerneToastove();
}
