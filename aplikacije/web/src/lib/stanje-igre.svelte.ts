/**
 * Globalno reaktivno stanje igre - slušatelji se registriraju jednom (u root layoutu)
 * jer partija:pocetak stiže dok je korisnik još na /red, prije nego /partija/[id] postoji.
 * HINT PR14: faza/dokaz/pravila dolaze sa snimke — UI ne sudi iz broja avatara.
 */
import type {
  BrzaPoruka,
  DokazZatrazen,
  Eliminacija,
  FazaPoteza,
  KrajPartije,
  NagradaZaRijec,
  NovoDostignuceTijekomPartije,
  ObracunIskustvaTijekomPartije,
  OtkljucavanjeRijeci,
  PocetakPartije,
  PravilnikPartije,
  SnimkaDokaza,
  StavkaIskustva,
  StanjePartije,
  TreningNeaktivnost,
} from 'zajednicko';
import { odrediEfektPrihvacenogPoteza } from 'zajednicko';
import { prikazImenaIgraca } from './prikaz-imena.js';
import { kljucZvukaReda, odlukaZvukaReda } from './odluka-zvuka-reda.js';
import { pustiAudio, zaustaviSveZvukove, type AudioDogadaj } from './audio-manager.js';
import { pocetniGoalProgressIzazova } from './izazovi-klijent.js';
import { resetirajNagradeEfekte, zabiljeziAplauzKaladonta } from './nagrade-efekti.js';
import { dohvatiSocket, oznaciPartijuDostupnom } from './socket.js';
import { oznaciPartijuZavrsenom } from './zavrsene-partije.js';
import {
  izgradiZavrsniPrijelazIzSnimke,
  jeZavrsnaEliminacija,
  type ZavrsniPrijelaz,
  zakljucajPrikazRezultataDeadline,
} from './zavrsni-prijelaz.js';
import { resetirajSatPartije } from './klijentski-sat.js';
import { resetirajOdbrojavanjeZvukoveZaPartiju } from './odbrojavanje-prikaz.js';
import { odlukaPrijemaPocetkaPartije } from './pocetak-partije.js';
import { oslobodiPripremuPocetka, potvrdiOdbrojavanjePocetka } from './priprema-pocetka.js';
import {
  biljeziPasivniServerVrijeme,
  oznaciSatZaOsvjezavanje,
  sinkronizirajPartiju,
} from './sinkronizacija-partije.js';
import { dijagnostikaAktivna, zabiljeziKlijentskoOdbrojavanje } from './dijagnostika-odbrojavanja.js';
import { jePrijelazBezPoteza, normalizirajIstekPotezaIso, timerAktivanIzSnimke } from './timer-poteza.js';
import {
  dogadajPripadaAktivnojPartiji,
  trebamJednokratniEfekt,
  trebaPrimijenitiSnimku,
} from './verzija-stanja-partije.js';
import { jePotiskivanjeProlaznihEfekata } from './prolazni-efekti-gameplay.js';
import { osvjeziNajavuNaIstojVerziji, smijePrimijenitiSustavBiraNajavu } from './najava-prvog-igraca.js';
import { zakrpaNaknadnogKreditaEliminacije } from './odluka-toastova-nagrade.js';
import { tutorialOdradenIzPohrane } from './tutorial-stanje.js';
import {
  jePotvrdjeniPocetakStvarneIgre,
  pripremiDogadjajIgreZapocete,
  pripremiTutorialPrvuIgru,
} from './umami-sesija-igre.js';
import { zabiljeziUmamiDogadjaj } from './umami.js';

interface StanjeIgre {
  partijaId: string | null;
  mojIgracId: string | null;
  sjedala: PocetakPartije['sjedala'];
  turnToken: string | null;
  verzijaStanja: number;
  naPotezuId: string | null;
  trazenaSlova: string | null;
  istekPotezaIso: string | null;
  serverVrijemeIso: string;
  /** Kada partija kreće — čekaonica odbrojava do ovog trenutka; null kad nema najavljene partije. */
  pocetakPartijeIso: string | null;
  runda: number;
  brojIskoristenih: number;
  eliminacije: Eliminacija[];
  zadnjaEliminacija: Eliminacija | null;
  poruka: string | null;
  kraj: KrajPartije | null;
  ponistenaPoruka: string | null;
  statusSpremanja: 'nije_zavrsena' | 'spremanje_rezultata' | 'rezultati_spremljeni';
  /** Terminalna elim / rani stop — bez Nove runde / promatrača. */
  partijaZavrsava: boolean;
  /**
   * Autoritativni završni prijelaz (rok + plasmani) prije konačnog `kraj`.
   * Ne miješati s `kraj` (XP/settlement nakon DB).
   */
  zavrsniPrijelaz: ZavrsniPrijelaz | null;
  /** Zaključani rok odbrojavanja — ne restartaj na kraj/izazovTerminal. */
  zakljucaniPrikazRezultataOdIso: string | null;
  rezultatiPrikazaniPartijaId: string | null;
  obracunIskustva: ObracunIskustvaTijekomPartije | null;
  sustavBiraRijec: boolean;
  istekIzboraIso: string | null;
  /** #188: tko će biti na potezu nakon otvaranja runde (najava). */
  sljedeciNaPotezuId: string | null;
  /** Trening/Izazov Client Ready (#177). */
  fazaPocetka: 'priprema' | 'odbrojavanje' | null;
  zadnjaRijec: string | null;
  zadnjaRijecIgracId: string | null;
  zadnjaRijecVrsta: 'rijec' | 'sustav_rijec' | null;
  mod: import('zajednicko').ModPartije | null;
  /** Izvršni pravilnik stola; null dok nije poznat. */
  pravila: PravilnikPartije | null;
  spojeniDvoboj: boolean;
  /** PR14: obican_potez | dokaz_nastavka | sustav_bira | zavrsena */
  faza: FazaPoteza | null;
  /** Aktivni dokaz; null izvan faze dokaz_nastavka. */
  dokaz: SnimkaDokaza | null;
  /** Kratka banner poruka nakon ishoda dokaza (uspjeh/neuspjeh). */
  ishodDokazaPoruka: string | null;
  kontekst: 'javna' | 'privatna' | 'trening' | 'izazov' | 'tutorial' | null;
  treningNeaktivnost: Omit<TreningNeaktivnost, 'partijaId'> | null;
  tutorialPauza: import('zajednicko').TutorialPauzaRazlog | null;
  tutorialPrilikaRijec: string | null;
  jePrivatna: boolean;
  kodSobe: string | null;
  trajanjePotezaSek: number | null;
  /** PR05: serverski napredak ciljeva (samo kontekst izazov). */
  goalProgress: import('zajednicko').GoalProgressIzazova | null;
  /** PR05: terminalni ishod pokušaja (reconnect / nakon kraja). */
  izazovTerminal: NonNullable<import('zajednicko').StanjePartije['izazovTerminal']> | null;
  /** Zadnji challengeId za CTA na rezultatu. */
  izazovChallengeId: import('zajednicko').IdIzazova | null;
  /** Autoritativni metadata kampanje (panel uvjeta). */
  izazovMeta: import('zajednicko').IzazovPartijaMeta | null;
  zadnjaNagrada: NagradaZaRijec | null;
  oznakaPrihvacenogPoteza: number;
  trenutniStreak: number;
  stavkeIskustva: StavkaIskustva[];
  oznakaStavkiIskustva: number;
  novaDostignucaTijekomPartije: NovoDostignuceTijekomPartije['dostignuca'];
  oznakaNovaDostignuca: number;
  otkljucavanjeRijeci: OtkljucavanjeRijeci | null;
  oznakaOtkljucavanjaRijeci: number;
  intenzitetKonfetaIskustva: 'mali' | 'srednji' | 'veliki' | null;
  oznakaKonfetaIskustva: number;
}

const stanje = $state<StanjeIgre>({
  partijaId: null,
  mojIgracId: null,
  sjedala: [],
  turnToken: null,
  verzijaStanja: 0,
  naPotezuId: null,
  trazenaSlova: null,
  istekPotezaIso: null,
  serverVrijemeIso: new Date().toISOString(),
  pocetakPartijeIso: null,
  runda: 0,
  brojIskoristenih: 0,
  eliminacije: [],
  zadnjaEliminacija: null,
  poruka: null,
  kraj: null,
  ponistenaPoruka: null,
  statusSpremanja: 'nije_zavrsena',
  partijaZavrsava: false,
  zavrsniPrijelaz: null,
  zakljucaniPrikazRezultataOdIso: null,
  rezultatiPrikazaniPartijaId: null,
  obracunIskustva: null,
  sustavBiraRijec: false,
  istekIzboraIso: null,
  sljedeciNaPotezuId: null,
  fazaPocetka: null,
  zadnjaRijec: null,
  zadnjaRijecIgracId: null,
  zadnjaRijecVrsta: null,
  mod: null,
  pravila: null,
  spojeniDvoboj: false,
  faza: null,
  dokaz: null,
  ishodDokazaPoruka: null,
  kontekst: null,
  treningNeaktivnost: null,
  tutorialPauza: null,
  tutorialPrilikaRijec: null,
  jePrivatna: false,
  kodSobe: null,
  trajanjePotezaSek: null,
  goalProgress: null,
  izazovTerminal: null,
  izazovChallengeId: null,
  izazovMeta: null,
  zadnjaNagrada: null,
  oznakaPrihvacenogPoteza: 0,
  trenutniStreak: 0,
  stavkeIskustva: [],
  oznakaStavkiIskustva: 0,
  novaDostignucaTijekomPartije: [],
  oznakaNovaDostignuca: 0,
  otkljucavanjeRijeci: null,
  oznakaOtkljucavanjaRijeci: 0,
  intenzitetKonfetaIskustva: null,
  oznakaKonfetaIskustva: 0,
});

let pokrenuto = false;
/** True nakon dobrovoljnog izlaska dok ne stigne nova partija:pocetak — blokira SFX i stale socket evente. */
let napustioPartiju = false;
/** Dedupe: runda-otvorena (runda 1) može stići više puta; pocetak-partije samo jednom po partiji. */
let odsviranPocetakZaPartijuId: string | null = null;
/** Jedan tvoj-red / promjena-reda po paru partija + turnToken. */
let zadnjiKljucZvukaReda: string | null = null;
/** HINT PR14 reconnect: ne sviraj elim SFX ponovo za isti izazovId. */
let zadnjiDokazIzazovId: string | null = null;
let brojOdbijenihNaPotezu = 0;
let timerIshodDokaza: ReturnType<typeof setTimeout> | null = null;
let timerZadrziDokaz: ReturnType<typeof setTimeout> | null = null;
/** Klijentski hold: min. prikaz „dokazuje…” prije ishoda (brzi botovi). */
let dokazPrikazanOdMs: number | null = null;
const MIN_PRIKAZ_DOKAZA_MS = 2_500;
const MIN_PRIKAZ_ISHODA_MS = 2_000;
let timerStavkiIskustva: ReturnType<typeof setTimeout> | null = null;
let timerNagradePoteza: ReturnType<typeof setTimeout> | null = null;
let timerNovaDostignuca: ReturnType<typeof setTimeout> | null = null;
let timerKonfetaIskustva: ReturnType<typeof setTimeout> | null = null;
/** #142 C: dedup jednokratnih efekata (zvuk/XP/konfete) po dogadajId. */
const vidjeniDogadajiEfekata = new Set<string>();

function ocistiDokazHold(): void {
  if (timerZadrziDokaz) clearTimeout(timerZadrziDokaz);
  timerZadrziDokaz = null;
  dokazPrikazanOdMs = null;
}

/** Zadrži UI dokazivanja min. MIN_PRIKAZ_DOKAZA_MS, zatim izvrši zatvaranje + ishod. */
function zatvoriDokazNakonHold(zatvori: () => void): void {
  const otvorenMs = dokazPrikazanOdMs ?? Date.now();
  const preostalo = Math.max(0, MIN_PRIKAZ_DOKAZA_MS - (Date.now() - otvorenMs));
  if (timerZadrziDokaz) clearTimeout(timerZadrziDokaz);
  if (preostalo === 0) {
    dokazPrikazanOdMs = null;
    zatvori();
    return;
  }
  timerZadrziDokaz = setTimeout(() => {
    timerZadrziDokaz = null;
    dokazPrikazanOdMs = null;
    zatvori();
  }, preostalo);
}

function pokreniKonfete(intenzitet: 'mali' | 'srednji' | 'veliki', trajanjeMs = 3_200): void {
  // C07: mobilni gameplay — bez konfeta odigranih riječi (uključujući Kaladont); zvuk ostaje.
  if (jePotiskivanjeProlaznihEfekata()) return;
  stanje.intenzitetKonfetaIskustva = intenzitet;
  stanje.oznakaKonfetaIskustva += 1;
  if (timerKonfetaIskustva) clearTimeout(timerKonfetaIskustva);
  timerKonfetaIskustva = setTimeout(() => {
    stanje.intenzitetKonfetaIskustva = null;
    timerKonfetaIskustva = null;
  }, trajanjeMs);
}

/** C07: očisti aktivne gameplay konfete i timeout pri ulasku u potiskivanje (bez replaya). */
export function ocistiGameplayKonfete(): void {
  if (timerKonfetaIskustva) clearTimeout(timerKonfetaIskustva);
  timerKonfetaIskustva = null;
  stanje.intenzitetKonfetaIskustva = null;
}

function prikaziStavkeIskustva(stavke: readonly StavkaIskustva[]): void {
  stanje.stavkeIskustva = [...stavke];
  stanje.oznakaStavkiIskustva += 1;
  if (timerStavkiIskustva) clearTimeout(timerStavkiIskustva);
  if (stavke.length === 0) {
    timerStavkiIskustva = null;
    return;
  }
  if (timerNagradePoteza) clearTimeout(timerNagradePoteza);
  timerNagradePoteza = setTimeout(() => {
    stanje.stavkeIskustva = [];
    stanje.otkljucavanjeRijeci = null;
    timerStavkiIskustva = null;
    timerNagradePoteza = null;
  }, 5_000);
  timerStavkiIskustva = timerNagradePoteza;
}

function prikaziNovaDostignuca(dostignuca: NovoDostignuceTijekomPartije['dostignuca']): void {
  stanje.novaDostignucaTijekomPartije = [...dostignuca];
  stanje.oznakaNovaDostignuca += 1;
  if (timerNovaDostignuca) clearTimeout(timerNovaDostignuca);
  timerNovaDostignuca = setTimeout(() => {
    stanje.novaDostignucaTijekomPartije = [];
    timerNovaDostignuca = null;
  }, 5_000);
}

function pustiOdbijanje(): void {
  brojOdbijenihNaPotezu += 1;
  const redniBroj = brojOdbijenihNaPotezu <= 2 ? 1 : brojOdbijenihNaPotezu <= 4 ? 2 : 3;
  pustiAudio(`potez-odbijen-${redniBroj}` as AudioDogadaj);
}

function primijeniFazuIzSnimke(p: Pick<StanjePartije, 'faza' | 'dokaz' | 'sustavBiraRijec' | 'zavrsena'>): void {
  if (p.faza) {
    stanje.faza = p.faza;
  } else if (p.zavrsena) {
    stanje.faza = 'zavrsena';
  } else if (p.sustavBiraRijec) {
    stanje.faza = 'sustav_bira';
  } else if (p.dokaz) {
    stanje.faza = 'dokaz_nastavka';
  } else {
    stanje.faza = 'obican_potez';
  }
  const noviDokaz = p.dokaz ?? null;
  if (noviDokaz?.izazovId && noviDokaz.izazovId !== zadnjiDokazIzazovId) {
    dokazPrikazanOdMs = Date.now();
  }
  stanje.dokaz = noviDokaz;
  if (noviDokaz?.izazovId) zadnjiDokazIzazovId = noviDokaz.izazovId;
}

function primijeniStanjePartije(p: StanjePartije): void {
  if (napustioPartiju) return;
  const odluka = trebaPrimijenitiSnimku({
    aktivnaPartijaId: stanje.partijaId,
    snimkaPartijaId: p.partijaId,
    lokalnaVerzija: stanje.verzijaStanja,
    snimkaVerzija: p.verzijaStanja,
  });
  if (odluka === 'odbaci_stranu') return;
  const novaVerzija = p.verzijaStanja ?? 0;
  if (odluka === 'odbaci_staru') {
    // Starija snimka ne pregazi noviju (C01); sat se smije osvježiti.
    stanje.serverVrijemeIso = p.serverVrijemeIso;
    return;
  }
  if (odluka === 'ista_verzija') {
    // C05: ista verzija ne smije dirati turnToken/prefiks (unos); osvježi sat i terminal.
    // #188: eliminacija + snimka mogu dijeliti verziju — ipak osvježi najavu.
    stanje.serverVrijemeIso = p.serverVrijemeIso;
    biljeziPasivniServerVrijeme(p.serverVrijemeIso);
    stanje.statusSpremanja = p.statusSpremanja;
    osvjeziNajavuNaIstojVerziji(stanje, p);
    if (p.zavrsena) primijeniFazuIzSnimke(p);
    if (p.goalProgress) stanje.goalProgress = p.goalProgress;
    if (p.izazovTerminal) {
      stanje.izazovTerminal = p.izazovTerminal;
      if (p.izazovTerminal.resultsVisibleAtIso) {
        stanje.zakljucaniPrikazRezultataOdIso = zakljucajPrikazRezultataDeadline(
          stanje.zakljucaniPrikazRezultataOdIso,
          p.izazovTerminal.resultsVisibleAtIso,
        );
      }
    }
    if (p.treningNeaktivnost !== undefined) stanje.treningNeaktivnost = p.treningNeaktivnost ?? null;
    if (p.tutorialPauza !== undefined) stanje.tutorialPauza = p.tutorialPauza ?? null;
    if (p.tutorialPrilikaRijec !== undefined) stanje.tutorialPrilikaRijec = p.tutorialPrilikaRijec ?? null;
    const zakrpaKredita = zakrpaNaknadnogKreditaEliminacije(stanje.eliminacije, p.eliminacije);
    if (zakrpaKredita) {
      stanje.eliminacije = zakrpaKredita;
      stanje.zadnjaEliminacija = zakrpaKredita.at(-1) ?? null;
    }
    const prijelazIste = izgradiZavrsniPrijelazIzSnimke(p);
    if (prijelazIste && !stanje.zavrsniPrijelaz) {
      stanje.zavrsniPrijelaz = prijelazIste;
      stanje.partijaZavrsava = true;
      stanje.zakljucaniPrikazRezultataOdIso = zakljucajPrikazRezultataDeadline(
        stanje.zakljucaniPrikazRezultataOdIso,
        prijelazIste.prikazRezultataOdIso,
      );
      oznaciPartijuZavrsenom(p.partijaId);
    }
    oznaciPartijuDostupnom();
    return;
  }
  oznaciPartijuDostupnom();
  biljeziPasivniServerVrijeme(p.serverVrijemeIso);
  // HINT PR14/Bugbot: uspješan dokaz kad je čekač već otišao dolazi samo kao
  // partija:stanje (zakrpljeni bodZa), bez nove partija:eliminacija — banner ovdje.
  const prethodniDokaz = stanje.dokaz;
  const stariBodZaCekatelja =
    prethodniDokaz?.cekateljVecIspao === true
      ? (stanje.eliminacije.find((e) => e.igracId === prethodniDokaz.cekateljId)?.bodZa ?? null)
      : undefined;
  stanje.partijaId = p.partijaId;
  // Ne briši početni rok preuranjenim snapshotom runde 0 — reconnect mora obnoviti odbrojavanje.
  if (p.runda === 0 && p.istekIzboraIso) {
    stanje.pocetakPartijeIso = p.istekIzboraIso;
  } else if (p.runda > 0) {
    stanje.pocetakPartijeIso = null;
  }
  stanje.mojIgracId = p.mojIgracId;
  stanje.sjedala = p.sjedala;
  stanje.turnToken = p.turnToken ?? null;
  if (novaVerzija > 0) stanje.verzijaStanja = novaVerzija;
  stanje.naPotezuId = p.naPotezuId;
  stanje.trazenaSlova = p.trazenaSlova;
  stanje.istekPotezaIso = normalizirajIstekPotezaIso(p.istekPotezaIso);
  stanje.serverVrijemeIso = p.serverVrijemeIso;
  stanje.runda = p.runda;
  stanje.brojIskoristenih = p.brojIskoristenih;
  stanje.eliminacije = p.eliminacije;
  stanje.zadnjaEliminacija = p.eliminacije.at(-1) ?? null;
  if (p.zavrsena || p.eliminacije.some((e) => e.partijaZavrsava)) {
    stanje.partijaZavrsava = true;
  }
  const noviPrijelaz = izgradiZavrsniPrijelazIzSnimke(p);
  if (noviPrijelaz) {
    stanje.zavrsniPrijelaz = noviPrijelaz;
    stanje.partijaZavrsava = true;
    stanje.zakljucaniPrikazRezultataOdIso = zakljucajPrikazRezultataDeadline(
      stanje.zakljucaniPrikazRezultataOdIso,
      noviPrijelaz.prikazRezultataOdIso,
    );
    oznaciPartijuZavrsenom(p.partijaId);
  } else if (p.prikazRezultataOdIso) {
    stanje.zakljucaniPrikazRezultataOdIso = zakljucajPrikazRezultataDeadline(
      stanje.zakljucaniPrikazRezultataOdIso,
      p.prikazRezultataOdIso,
    );
  }
  if (p.izazovTerminal?.resultsVisibleAtIso) {
    stanje.zakljucaniPrikazRezultataOdIso = zakljucajPrikazRezultataDeadline(
      stanje.zakljucaniPrikazRezultataOdIso,
      p.izazovTerminal.resultsVisibleAtIso,
    );
  }
  // Završena partija: snimka ne smije vratiti „Nova runda” (izborUToku).
  stanje.sustavBiraRijec = p.zavrsena || stanje.partijaZavrsava ? false : p.sustavBiraRijec;
  stanje.istekIzboraIso = p.istekIzboraIso;
  // Nedostajuće polje briše staru najavu — ne zadržavaj id iz prethodne runde/partije.
  stanje.sljedeciNaPotezuId = p.sustavBiraRijec
    ? (p.sljedeciNaPotezuId ?? null)
    : null;
  if (p.fazaPocetka) {
    stanje.fazaPocetka = p.fazaPocetka;
  } else if (p.runda === 0 && !p.istekIzboraIso && (p.kontekst === 'trening' || p.kontekst === 'izazov' || p.kontekst === 'tutorial')) {
    stanje.fazaPocetka = 'priprema';
  } else if (p.runda === 0 && p.istekIzboraIso) {
    stanje.fazaPocetka = 'odbrojavanje';
  }
  stanje.zadnjaRijec = p.zadnjaRijec;
  stanje.zadnjaRijecIgracId = p.zadnjaRijecIgracId;
  stanje.zadnjaRijecVrsta = p.zadnjaRijecVrsta;
  stanje.statusSpremanja = p.statusSpremanja;
  stanje.treningNeaktivnost = p.treningNeaktivnost ?? null;
  stanje.tutorialPauza = p.tutorialPauza ?? null;
  stanje.tutorialPrilikaRijec = p.tutorialPrilikaRijec ?? null;
  stanje.zadnjaNagrada = null;
  stanje.mod = p.mod ?? null;
  stanje.pravila = p.pravila ?? null;
  stanje.spojeniDvoboj = Boolean(p.spojeniDvoboj);
  primijeniFazuIzSnimke(p);
  stanje.kontekst = p.kontekst ?? (p.jePrivatna ? 'privatna' : 'javna');
  stanje.jePrivatna = Boolean(p.jePrivatna);
  stanje.kodSobe = p.kodSobe ?? null;
  stanje.trajanjePotezaSek = p.trajanjePotezaSek ?? null;
  // Reconnect tijekom pripreme: ponovno pošalji partija:spreman ako rok još nije objavljen.
  if (
    stanje.fazaPocetka === 'priprema'
    && !stanje.pocetakPartijeIso
    && !p.istekIzboraIso
    && (stanje.kontekst === 'trening' || stanje.kontekst === 'izazov' || stanje.kontekst === 'tutorial')
    && p.partijaId
  ) {
    oslobodiPripremuPocetka(p.partijaId);
  } else if (stanje.fazaPocetka === 'odbrojavanje' && p.partijaId && p.istekIzboraIso) {
    potvrdiOdbrojavanjePocetka(p.partijaId);
  }
  // Ako timer nije aktivan, rok mora biti null (ne prazan string / lažni prijelaz).
  if (!timerAktivanIzSnimke({
    timerAktivan: p.timerAktivan,
    istekPotezaIso: stanje.istekPotezaIso,
    trajanjePotezaSek: stanje.trajanjePotezaSek,
    faza: stanje.faza,
  })) {
    stanje.istekPotezaIso = null;
  }
  if (stanje.kontekst === 'izazov') {
    if (p.izazov) {
      stanje.izazovMeta = p.izazov;
      stanje.izazovChallengeId = p.izazov.challengeId;
    }
    if (p.goalProgress !== undefined) {
      const challengeId = p.izazov?.challengeId ?? stanje.izazovMeta?.challengeId;
      stanje.goalProgress =
        p.goalProgress ??
        (challengeId ? pocetniGoalProgressIzazova(challengeId) : null);
    }
    if (p.izazovTerminal !== undefined) {
      stanje.izazovTerminal = p.izazovTerminal ?? null;
      if (p.izazovTerminal?.resultsVisibleAtIso) {
        stanje.zakljucaniPrikazRezultataOdIso = zakljucajPrikazRezultataDeadline(
          stanje.zakljucaniPrikazRezultataOdIso,
          p.izazovTerminal.resultsVisibleAtIso,
        );
      }
    }
  } else {
    stanje.goalProgress = null;
    stanje.izazovTerminal = null;
    stanje.izazovMeta = null;
  }

  if (
    prethodniDokaz?.cekateljVecIspao === true &&
    stariBodZaCekatelja == null &&
    !p.dokaz
  ) {
    const elim = p.eliminacije.find(
      (e) => e.igracId === prethodniDokaz.cekateljId && e.bodZa === prethodniDokaz.autorId,
    );
    if (elim) {
      // Kredit-snimka je PRIJE sustav-bira ili zakljuciPartiju (ako ≤1 aktivan).
      const porukaIshoda = `${nadimakIgraca(prethodniDokaz.autorId)} je dokazao nastavak.`;
      // #142 E: ne zaključuj lokalno iz broja sjedala.
      const zavrsavaSe = p.zavrsena === true;
      stanje.dokaz = prethodniDokaz;
      stanje.faza = 'dokaz_nastavka';
      stanje.sustavBiraRijec = false;
      zatvoriDokazNakonHold(() => {
        stanje.dokaz = null;
        if (zavrsavaSe || stanje.partijaZavrsava || stanje.kraj) {
          stanje.faza = 'zavrsena';
          stanje.sustavBiraRijec = false;
          stanje.partijaZavrsava = true;
          // Happy path: rani partija:kraj već postavlja sažetak — bez Spremanje flasha.
          if (!stanje.kraj && stanje.statusSpremanja === 'nije_zavrsena') {
            stanje.statusSpremanja = 'spremanje_rezultata';
          }
        } else {
          stanje.faza = 'sustav_bira';
          stanje.sustavBiraRijec = true;
        }
        zapisiIshodDokaza(porukaIshoda);
      });
      if (elim.bodZa === stanje.mojIgracId && elim.iskustvo) {
        prikaziStavkeIskustva([elim.iskustvo]);
      }
    }
  } else if (prethodniDokaz && !p.dokaz && dokazPrikazanOdMs !== null && !p.zavrsena) {
    // Brzi bot / reconnect: zadrži snimku za hold. Ne poništavaj postojeći timer
    // (eliminacija već zakazala zatvaranje s ishod porukom).
    stanje.dokaz = prethodniDokaz;
    stanje.faza = 'dokaz_nastavka';
    stanje.sustavBiraRijec = false;
    if (!timerZadrziDokaz) {
      const sljedecaFaza = p.sustavBiraRijec ? ('sustav_bira' as const) : ('obican_potez' as const);
      const sustavBira = p.sustavBiraRijec;
      zatvoriDokazNakonHold(() => {
        stanje.dokaz = null;
        stanje.faza = sljedecaFaza;
        stanje.sustavBiraRijec = sustavBira;
      });
    }
  }
}

function primijeniDokazZatrazen(p: DokazZatrazen): void {
  if (napustioPartiju) return;
  if (p.partijaId !== stanje.partijaId) return;
  // Kasni dokaz nakon terminalne eliminacije ne smije vratiti gameplay UI.
  if (
    stanje.partijaZavrsava
    || stanje.zavrsniPrijelaz
    || stanje.kraj
    || stanje.statusSpremanja !== 'nije_zavrsena'
    || stanje.faza === 'zavrsena'
  ) {
    return;
  }
  // HINT: reconnect može ponoviti isti izazov — bez dvostrukog SFX/poruke.
  if (zadnjiDokazIzazovId === p.izazovId && stanje.faza === 'dokaz_nastavka') {
  stanje.turnToken = p.turnToken;
  stanje.naPotezuId = p.naPotezuId;
  stanje.istekPotezaIso = p.istekPotezaIso;
  stanje.serverVrijemeIso = p.serverVrijemeIso;
  stanje.trazenaSlova = p.trazenaSlova;
  if (p.trajanjePotezaSek !== undefined) stanje.trajanjePotezaSek = p.trajanjePotezaSek;
  return;
  }
  zadnjiDokazIzazovId = p.izazovId;
  ocistiDokazHold();
  dokazPrikazanOdMs = Date.now();
  stanje.faza = 'dokaz_nastavka';
  stanje.sustavBiraRijec = false;
  stanje.ishodDokazaPoruka = null;
  stanje.dokaz = {
    izazovId: p.izazovId,
    izvornaRijec: p.izvornaRijec,
    trazenaSlova: p.trazenaSlova,
    autorId: p.autorId,
    cekateljId: p.cekateljId,
    razlogOtvaranja: p.razlogOtvaranja,
    cekateljVecIspao: p.cekateljVecIspao,
    pocetakIso: p.serverVrijemeIso,
    istekPotezaIso: p.istekPotezaIso,
  };
  stanje.turnToken = p.turnToken;
  stanje.naPotezuId = p.naPotezuId;
  stanje.istekPotezaIso = p.istekPotezaIso;
  stanje.serverVrijemeIso = p.serverVrijemeIso;
  stanje.trazenaSlova = p.trazenaSlova;
  if (p.trajanjePotezaSek !== undefined) stanje.trajanjePotezaSek = p.trajanjePotezaSek;
  pustiZvukReda({
    partijaId: stanje.partijaId,
    turnToken: p.turnToken,
    naPotezuId: p.naPotezuId,
    samoTvojRed: true,
  });
}

function zapisiIshodDokaza(poruka: string): void {
  stanje.ishodDokazaPoruka = poruka;
  if (timerIshodDokaza) clearTimeout(timerIshodDokaza);
  timerIshodDokaza = setTimeout(() => {
    stanje.ishodDokazaPoruka = null;
    timerIshodDokaza = null;
  }, MIN_PRIKAZ_ISHODA_MS);
}

function pustiZvukReda(ulaz: {
  partijaId: string | null;
  turnToken: string | null;
  naPotezuId: string | null;
  prijelazBezPoteza?: boolean;
  samoTvojRed?: boolean;
}): void {
  const kljuc = ulaz.partijaId && ulaz.turnToken
    ? kljucZvukaReda(ulaz.partijaId, ulaz.turnToken)
    : null;
  const odluka = odlukaZvukaReda({
    partijaId: ulaz.partijaId,
    turnToken: ulaz.turnToken,
    mojIgracId: stanje.mojIgracId,
    naPotezuId: ulaz.naPotezuId,
    prijelazBezPoteza: ulaz.prijelazBezPoteza === true,
    vecOdsvirano: kljuc !== null && kljuc === zadnjiKljucZvukaReda,
    samoTvojRed: ulaz.samoTvojRed === true,
  });
  if (!odluka || !kljuc) return;
  zadnjiKljucZvukaReda = kljuc;
  if (odluka === 'tvoj-red') brojOdbijenihNaPotezu = 0;
  pustiAudio(odluka);
}

function nadimakIgraca(igracId: string | null | undefined): string {
  if (!igracId) return 'Igrač';
  const sjedalo = stanje.sjedala.find((s) => s.igracId === igracId);
  if (!sjedalo) return 'Igrač';
  return prikazImenaIgraca(sjedalo.jeBot, sjedalo.nadimak);
}

/** Playwright: isti primijenitelj koji drži store stranice (ne drugi chunk). */
export function primijeniE2EDogadaj(event: string, data: unknown): void {
  if (event === 'dokaz:zatrazen') primijeniDokazZatrazen(data as DokazZatrazen);
  if (event === 'partija:stanje') primijeniStanjePartije(data as StanjePartije);
  if (event === 'partija:kraj') {
    const p = data as import('zajednicko').KrajPartije;
    stanje.partijaId = p.partijaId;
    stanje.kraj = p;
    stanje.kontekst = p.kontekst ?? stanje.kontekst;
    stanje.partijaZavrsava = true;
    stanje.statusSpremanja = 'rezultati_spremljeni';
    stanje.zakljucaniPrikazRezultataOdIso = zakljucajPrikazRezultataDeadline(
      stanje.zakljucaniPrikazRezultataOdIso,
      p.prikazRezultataOdIso,
    );
    if (!stanje.zavrsniPrijelaz && p.prikazRezultataOdIso && p.plasmani?.length) {
      stanje.zavrsniPrijelaz = {
        partijaId: p.partijaId,
        prikazRezultataOdIso: p.prikazRezultataOdIso,
        plasmani: p.plasmani,
      };
    }
    stanje.rezultatiPrikazaniPartijaId = p.partijaId;
    oznaciPartijuZavrsenom(p.partijaId);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('kaladont:e2e-dogadaj', { detail: { event, data } }));
  }
}

export function pokreniSlusateljeIgre(): void {
  if (pokrenuto) return;
  pokrenuto = true;
  const socket = dohvatiSocket();

  socket.on('reakcija:nova', (p: { partijaId?: string; igracId: string; poruka: BrzaPoruka }) => {
    if (napustioPartiju) return;
    const partijaId = p.partijaId ?? stanje.partijaId;
    if (!partijaId) return;
    // Buffer dok stol nije registrirao live listener (gap nakon goto, prije onMount).
    if (!stolReakcijeAktivne) {
      spremiPendingReakciju(partijaId, p.igracId, p.poruka);
    }
  });

  socket.on('partija:pocetak', (p) => {
    const odluka = odlukaPrijemaPocetkaPartije({
      trenutniPartijaId: stanje.partijaId,
      noviPartijaId: p.partijaId,
      runda: stanje.runda,
      turnToken: stanje.turnToken,
      faza: stanje.faza,
    });
    // Zakašnjela najava ne smije vratiti aktivnu partiju na rundu 0.
    if (odluka === 'ignoriraj') return;

    // Zakašnjela priprema ne smije vratiti već započeto odbrojavanje niti mijenjati rok.
    const vecImaOdbrojavanje =
      stanje.partijaId === p.partijaId
      && (stanje.fazaPocetka === 'odbrojavanje' || Boolean(stanje.pocetakPartijeIso));
    const dolaziPriprema = !p.pocetakIso || p.fazaPocetka === 'priprema';
    if (vecImaOdbrojavanje && dolaziPriprema && !p.pocetakIso) return;
    if (
      vecImaOdbrojavanje
      && p.pocetakIso
      && stanje.pocetakPartijeIso
      && stanje.pocetakPartijeIso !== p.pocetakIso
    ) {
      return;
    }

    napustioPartiju = false;
    pendingReakcije = pendingReakcije.filter((r) => r.partijaId === p.partijaId);
    oznaciPartijuDostupnom();

    if (odluka === 'nova_partija') {
      const stariId = stanje.partijaId ?? undefined;
      odsviranPocetakZaPartijuId = null;
      zadnjiKljucZvukaReda = null;
      zadnjiDokazIzazovId = null;
      brojOdbijenihNaPotezu = 0;
      resetirajSatPartije();
      if (stariId) resetirajOdbrojavanjeZvukoveZaPartiju(stariId);
      // Ne briši tickove nove partije — lobby je već mogao odsvirati 3-2-1.
    }

    if (dijagnostikaAktivna()) {
      zabiljeziKlijentskoOdbrojavanje({
        dogadaj: 'receive_pocetak',
        partijaId: p.partijaId,
        faza: 'pocetak',
        deadlineIso: p.pocetakIso ?? undefined,
        detalj: `${p.kontekst ?? 'nepoznato'}|${p.fazaPocetka ?? 'odbrojavanje'}|${odluka}`,
      });
    }

    // Osvjezi predstart / nova partija: ista polja, bez resetiranja sidra/SFX na duplikatu.

    stanje.partijaId = p.partijaId;
    stanje.mojIgracId = p.mojIgracId;
    stanje.sjedala = p.sjedala;
    stanje.serverVrijemeIso = p.serverVrijemeIso ?? stanje.serverVrijemeIso;
    if (p.serverVrijemeIso) biljeziPasivniServerVrijeme(p.serverVrijemeIso);
    const fazaPocetka = p.fazaPocetka ?? (p.pocetakIso ? 'odbrojavanje' : 'priprema');
    stanje.fazaPocetka = fazaPocetka;
    // Client Ready priprema: null rok — ne pali 3-2-1 dok ne stigne odbrojavanje.
    stanje.pocetakPartijeIso = p.pocetakIso;
    stanje.istekIzboraIso = p.pocetakIso;
    if (fazaPocetka === 'odbrojavanje' && p.pocetakIso) {
      potvrdiOdbrojavanjePocetka(p.partijaId);
    }
    stanje.sustavBiraRijec = true;
    stanje.faza = 'sustav_bira';
    stanje.sljedeciNaPotezuId = p.sljedeciNaPotezuId ?? null;
    stanje.mod = p.mod ?? null;
    stanje.pravila = p.pravila ?? null;
    stanje.spojeniDvoboj = Boolean(p.spojeniDvoboj);
    stanje.kontekst = p.kontekst ?? (p.jePrivatna ? 'privatna' : 'javna');
    if (
      (odluka === 'nova_partija' || odluka === 'osvjezi_predstart')
      && jePotvrdjeniPocetakStvarneIgre({
        kontekst: stanje.kontekst,
        fazaPocetka,
        pocetakIso: p.pocetakIso,
      })
    ) {
      const dogadajIgre = pripremiDogadjajIgreZapocete({
        partijaId: p.partijaId,
        kontekst: stanje.kontekst,
      });
      if (dogadajIgre) {
        zabiljeziUmamiDogadjaj('igra-zapoceta', dogadajIgre);
      }
      if (
        stanje.kontekst !== 'tutorial'
        && typeof localStorage !== 'undefined'
        && tutorialOdradenIzPohrane(localStorage)
      ) {
        const tutorialPrva = pripremiTutorialPrvuIgru({ kontekst: stanje.kontekst });
        if (tutorialPrva) {
          zabiljeziUmamiDogadjaj('tutorial-prva-igra', tutorialPrva);
        }
      }
    }
    stanje.jePrivatna = Boolean(p.jePrivatna);
    stanje.kodSobe = p.kodSobe ?? null;
    stanje.trajanjePotezaSek = p.trajanjePotezaSek ?? null;
    if (p.izazov) {
      stanje.izazovMeta = p.izazov;
      stanje.izazovChallengeId = p.izazov.challengeId;
      stanje.goalProgress =
        p.goalProgress ?? pocetniGoalProgressIzazova(p.izazov.challengeId);
    } else if (stanje.kontekst !== 'izazov') {
      stanje.izazovMeta = null;
      stanje.goalProgress = null;
    } else {
      stanje.goalProgress = p.goalProgress ?? null;
    }

    if (odluka === 'osvjezi_predstart') return;

    stanje.turnToken = null;
    stanje.verzijaStanja = 0;
    vidjeniDogadajiEfekata.clear();
    stanje.naPotezuId = null;
    stanje.istekPotezaIso = null;
    stanje.runda = 0;
    stanje.trazenaSlova = null;
    stanje.brojIskoristenih = 0;
    stanje.eliminacije = [];
    stanje.zadnjaEliminacija = null;
    stanje.kraj = null;
    stanje.ponistenaPoruka = null;
    stanje.statusSpremanja = 'nije_zavrsena';
    stanje.partijaZavrsava = false;
    stanje.zavrsniPrijelaz = null;
    stanje.zakljucaniPrikazRezultataOdIso = null;
    stanje.rezultatiPrikazaniPartijaId = null;
    stanje.obracunIskustva = null;
    stanje.zadnjaNagrada = null;
    stanje.trenutniStreak = 0;
    prikaziStavkeIskustva([]);
    prikaziNovaDostignuca([]);
    stanje.intenzitetKonfetaIskustva = null;
    if (timerKonfetaIskustva) clearTimeout(timerKonfetaIskustva);
    timerKonfetaIskustva = null;
    stanje.poruka = null;
    stanje.zadnjaRijec = null;
    stanje.zadnjaRijecIgracId = null;
    stanje.zadnjaRijecVrsta = null;
    ocistiDokazHold();
    if (timerIshodDokaza) clearTimeout(timerIshodDokaza);
    timerIshodDokaza = null;
    stanje.dokaz = null;
    stanje.ishodDokazaPoruka = null;
    stanje.treningNeaktivnost = null;
    stanje.tutorialPauza = null;
    stanje.tutorialPrilikaRijec = null;
    stanje.izazovTerminal = null;
  });

  socket.on('partija:stanje', primijeniStanjePartije);
  socket.on('dokaz:zatrazen', primijeniDokazZatrazen);

  // HINT PR14/PR05 e2e: Playwright može injektirati dokaz / stanje / kraj bez pravog server eventa.
  // Stranica partije prepisuje kuku svojim proxyjem kad se montira.
  if (typeof window !== 'undefined') {
    const e2eProzor = window as unknown as {
      __KALADONT_E2E_EMIT__?: typeof primijeniE2EDogadaj;
      __KALADONT_E2E_STANJE__?: typeof stanje;
    };
    // Ne prepisuj kuku koju je stranica već vezala na svoj proxy.
    if (e2eProzor.__KALADONT_E2E_EMIT__ == null) {
      e2eProzor.__KALADONT_E2E_EMIT__ = primijeniE2EDogadaj;
    }
    if (e2eProzor.__KALADONT_E2E_STANJE__ == null) {
      e2eProzor.__KALADONT_E2E_STANJE__ = stanje;
    }
    window.addEventListener('kaladont:dokaz-zatrazen', ((ev: CustomEvent<DokazZatrazen>) => {
      primijeniDokazZatrazen(ev.detail);
    }) as EventListener);
  }

  socket.on('trening:neaktivnost', (p) => {
    if (p.partijaId !== stanje.partijaId) return;
    stanje.treningNeaktivnost = { upozorenjeIso: p.upozorenjeIso, zatvaraIso: p.zatvaraIso, upozorenje: p.upozorenje };
  });

  socket.on('partija:spremanje-rezultata', (p) => {
    if (p.partijaId !== stanje.partijaId) return;
    // Happy path: terminalni sažetak / konačni kraj — Spremanje samo recovery.
    if (stanje.kraj?.partijaId === p.partijaId || stanje.zavrsniPrijelaz?.partijaId === p.partijaId) {
      return;
    }
    if (stanje.partijaZavrsava) return;
    stanje.statusSpremanja = 'spremanje_rezultata';
    stanje.poruka = p.poruka;
  });

  socket.on('partija:ponistena', (p) => {
    if (p.partijaId !== stanje.partijaId) return;
    stanje.ponistenaPoruka = p.poruka;
    stanje.poruka = p.poruka;
    stanje.naPotezuId = null;
    stanje.istekPotezaIso = null;
    stanje.sustavBiraRijec = false;
    stanje.treningNeaktivnost = null;
  });

  socket.on('potez:prihvacen', (p) => {
    if (napustioPartiju) return;
    if (!dogadajPripadaAktivnojPartiji(stanje.partijaId, p.partijaId)) return;
    // #142 C: starija verzija ne smije pregaziti noviji red/token.
    if (p.verzijaStanja != null && p.verzijaStanja > 0 && p.verzijaStanja < stanje.verzijaStanja) {
      return;
    }
    const dozvvoliEfekt = trebamJednokratniEfekt(vidjeniDogadajiEfekata, p.dogadajId);
    if (p.verzijaStanja != null && p.verzijaStanja > stanje.verzijaStanja) {
      stanje.verzijaStanja = p.verzijaStanja;
    }
    stanje.oznakaPrihvacenogPoteza += 1;
    const mojPotez = p.igracId === stanje.mojIgracId;
    // #142 F: null rok + timerAktivan false nije „ubojita” — samo nema limitu / prijelaz faze.
    const rok = normalizirajIstekPotezaIso(p.istekPotezaIso);
    const timerAktivan = timerAktivanIzSnimke({
      timerAktivan: p.timerAktivan,
      istekPotezaIso: rok,
      trajanjePotezaSek: p.trajanjePotezaSek ?? stanje.trajanjePotezaSek,
      faza: stanje.faza,
    });
    // #178: predajePotez ima prednost; bez polja ostaje #142 F heuristika (timer ≠ 0).
    const prijelazBezPoteza = jePrijelazBezPoteza({
      predajePotez: p.predajePotez,
      timerAktivan,
      trajanjePotezaSek: p.trajanjePotezaSek ?? stanje.trajanjePotezaSek ?? 0,
      istekPotezaIso: rok,
    });
    stanje.zadnjaEliminacija = null;
    stanje.turnToken = p.turnToken ?? stanje.turnToken;
    // Prazan istek = ubojita riječ / prijelaz runde: nemoj ostaviti lažni aktivan potez.
    if (prijelazBezPoteza) {
      stanje.naPotezuId = null;
      stanje.istekPotezaIso = null;
    } else {
      stanje.naPotezuId = p.sljedeciId;
      stanje.istekPotezaIso = timerAktivan ? rok : null;
    }
    stanje.trazenaSlova = p.trazenaSlova;
    stanje.serverVrijemeIso = p.serverVrijemeIso;
    stanje.brojIskoristenih = p.brojIskoristenih;
    if (p.trajanjePotezaSek !== undefined) stanje.trajanjePotezaSek = p.trajanjePotezaSek;
    if (p.igracId === stanje.mojIgracId) stanje.trenutniStreak = p.streak;
    stanje.poruka = null;
    stanje.zadnjaRijec = p.rijec;
    stanje.zadnjaRijecIgracId = p.igracId;
    stanje.zadnjaRijecVrsta = 'rijec';
    stanje.zadnjaNagrada = mojPotez ? p.nagrada : null;
    let kaladontAplauz = false;
    if (mojPotez && dozvvoliEfekt) {
      prikaziStavkeIskustva(p.iskustvo ?? []);
      // #189: jedan burst iz autoritativnog potez:prihvacen (Kaladont > kategorija > kolekcija).
      const efekt = odrediEfektPrihvacenogPoteza(p.rijec, p.iskustvo ?? [], p.nagrada ?? null, {
        pravila: stanje.pravila,
        novaOsnovnaRijec: Boolean(p.otkljucavanje?.novaOsnovnaRijec),
      });
      if (efekt) {
        pokreniKonfete(efekt.intenzitetKonfeta, efekt.vrsta === 'kaladont' ? 4_000 : 3_200);
        if (efekt.zvuk) {
          pustiAudio(efekt.zvuk);
          zabiljeziAplauzKaladonta(stanje.partijaId);
          kaladontAplauz = true;
        }
      }
      // Osvježi serverski goalProgress nakon vlastite riječi.
      if (stanje.kontekst === 'izazov') socket.emit('partija:stanje');
    }

    // State se mora primijeniti prije zvuka: nepostojeći ili blokirani audio
    // asset ne smije zaustaviti prijelaz reda ili ažuriranje streaka.
    // Autor: potvrda. Sljedeći vlastiti potez: tvoj-red, jednom po tokenu.
    // Tuđi potez: promjena-reda. Prijelaz bez poteza ostaje tih.
    if (!dozvvoliEfekt) return;
    if (mojPotez && !kaladontAplauz) pustiAudio('potez-prihvacen');
    pustiZvukReda({
      partijaId: p.partijaId ?? stanje.partijaId,
      turnToken: p.turnToken ?? null,
      naPotezuId: prijelazBezPoteza ? null : (p.sljedeciId ?? null),
      prijelazBezPoteza,
      samoTvojRed: mojPotez,
    });
  });

  socket.on('potez:odbijen', (p) => {
    if (napustioPartiju) return;
    // Odbijanje ide samo autoru poteza — osvježi bezPogreske / terminal hint.
    if (stanje.kontekst === 'izazov') socket.emit('partija:stanje');
    pustiOdbijanje();
    stanje.trenutniStreak = 0;
    stanje.poruka = p.poruka;
  });

  socket.on('partija:eliminacija', (p) => {
    if (napustioPartiju) return;
    if (!dogadajPripadaAktivnojPartiji(stanje.partijaId, p.partijaId)) return;
    // Ista pravila kao potez:prihvacen: starija verzija ne smije vratiti riječ ni timer.
    if (p.verzijaStanja != null && p.verzijaStanja > 0 && p.verzijaStanja < stanje.verzijaStanja) {
      return;
    }
    if (p.verzijaStanja != null && p.verzijaStanja > stanje.verzijaStanja) {
      stanje.verzijaStanja = p.verzijaStanja;
    }
    // C03: duplikat dogadajId — bez duple eliminacije, XP-a ni zvuka.
    if (!trebamJednokratniEfekt(vidjeniDogadajiEfekata, p.dogadajId)) return;
    const bioDokaz = stanje.faza === 'dokaz_nastavka' && stanje.dokaz;
    const dokazSnimka = stanje.dokaz;
    // #159: Kaladont konfeti/pljesak su na potez:prihvacen autora; ovdje uvijek eliminacija.
    pustiAudio('eliminacija');
    stanje.eliminacije = [...stanje.eliminacije, p];
    stanje.zadnjaEliminacija = p;
    // Samo XP eliminacije — ne šalji ponovo XP poteza (kaladont/mrtva), inače obavijest
    // dobije duplikat ključa i Svelte each_key_duplicate zamrzne UI točno eliminatoru.
    if (p.bodZa === stanje.mojIgracId && p.iskustvo) prikaziStavkeIskustva([p.iskustvo]);
    if (p.rijecUzrok) {
      stanje.zadnjaRijec = p.rijecUzrok;
      stanje.zadnjaRijecIgracId = p.bodZa;
      stanje.zadnjaRijecVrsta = 'rijec';
    }
    // #142 E / #211: terminalna elim (plasman 2 ili partijaZavrsava za rani stop Trening/Izazov).
    const zavrsnaEliminacija = jeZavrsnaEliminacija(p);
    if (zavrsnaEliminacija) {
      stanje.partijaZavrsava = true;
    }
    const idiNaTerminalNakonDokaza = () => {
      stanje.dokaz = null;
      stanje.faza = 'zavrsena';
      stanje.sustavBiraRijec = false;
      stanje.naPotezuId = null;
      stanje.istekPotezaIso = null;
    };
    const idiNaSustavBiraNakonDokaza = () => {
      stanje.dokaz = null;
      stanje.faza = 'sustav_bira';
      stanje.sustavBiraRijec = true;
    };
    // HINT Bugbot: napuštanje čekača (prekid) dok traje dokaz → cekateljVecIspao, dokaz ostaje otvoren.
    if (bioDokaz && dokazSnimka) {
      const autor = nadimakIgraca(dokazSnimka.autorId);
      const cekatelj = nadimakIgraca(dokazSnimka.cekateljId);
      if (p.igracId === dokazSnimka.cekateljId && p.razlog === 'prekid') {
        stanje.dokaz = { ...dokazSnimka, cekateljVecIspao: true };
      } else if (p.igracId === dokazSnimka.cekateljId) {
        const poruka = `${autor} je dokazao nastavak. ${cekatelj} ispada.`;
        zatvoriDokazNakonHold(() => {
          if (zavrsnaEliminacija || stanje.partijaZavrsava || stanje.kraj) {
            idiNaTerminalNakonDokaza();
          } else {
            idiNaSustavBiraNakonDokaza();
          }
          zapisiIshodDokaza(poruka);
        });
      } else if (p.igracId === dokazSnimka.autorId) {
        const poruka = p.razlog.startsWith('mrtva_slova')
          ? `Na ‘${(p.slova ?? dokazSnimka.trazenaSlova).toUpperCase()}’ nema dostupnog nastavka. ${autor} ispada.`
          : `${autor} nije dokazao nastavak. ${autor} ispada.`;
        zatvoriDokazNakonHold(() => {
          if (zavrsnaEliminacija || stanje.partijaZavrsava || stanje.kraj) {
            idiNaTerminalNakonDokaza();
          } else {
            idiNaSustavBiraNakonDokaza();
          }
          zapisiIshodDokaza(poruka);
        });
      }
      // Treća osoba ispala tijekom dokaza: ne diraj snimku dokaza.
    }
    // #142 E: kraj i statusSpremanja određuje samo server (snimka / terminalni eventi).
    // Vizualni prijelaz na sustav_bira ostaje prezentacijski dok ne stigne snimka —
    // ali ne kad je ovo završna eliminacija, inače bljesne „Nova runda” / promatrač.
    const dokazJosTraje = stanje.faza === 'dokaz_nastavka' && stanje.dokaz !== null;
    if (zavrsnaEliminacija) {
      if (!dokazJosTraje) {
        stanje.sustavBiraRijec = false;
        stanje.faza = 'zavrsena';
        stanje.naPotezuId = null;
        stanje.istekPotezaIso = null;
      }
    } else if (
      !dokazJosTraje &&
      p.razlog !== 'prekid' &&
      !stanje.kraj &&
      !stanje.partijaZavrsava &&
      stanje.statusSpremanja === 'nije_zavrsena' &&
      stanje.faza !== 'zavrsena'
    ) {
      stanje.sustavBiraRijec = true;
      stanje.faza = 'sustav_bira';
      stanje.naPotezuId = null;
      stanje.istekPotezaIso = null;
      // Ne izmišljaj lokalni istekIzboraIso — čekaj sustav-bira-rijec / snimku.
    }
  });

  socket.on('partija:sustav-bira-rijec', (p) => {
    if (napustioPartiju) return;
    // Terminalni prijelaz: ignoriraj zakasnjeli sustav-bira (npr. dokaz hold vs zakljuci).
    if (
      stanje.partijaZavrsava
      || stanje.zavrsniPrijelaz
      || stanje.kraj
      || stanje.statusSpremanja !== 'nije_zavrsena'
      || stanje.faza === 'zavrsena'
    ) {
      return;
    }
    if (
      !smijePrimijenitiSustavBiraNajavu({
        aktivnaPartijaId: stanje.partijaId,
        dogadajPartijaId: p.partijaId,
        lokalnaVerzija: stanje.verzijaStanja,
        dogadajVerzija: p.verzijaStanja,
      })
    ) {
      return;
    }
    if (p.verzijaStanja != null && p.verzijaStanja > stanje.verzijaStanja) {
      stanje.verzijaStanja = p.verzijaStanja;
    }
    stanje.zadnjaNagrada = null;
    stanje.istekIzboraIso = p.istekIzboraIso;
    // Nedostajući id briše staru najavu (ne zadržavaj iz prethodne runde).
    stanje.sljedeciNaPotezuId = p.sljedeciNaPotezuId ?? null;
    if (p.serverVrijemeIso) {
      stanje.serverVrijemeIso = p.serverVrijemeIso;
      biljeziPasivniServerVrijeme(p.serverVrijemeIso);
    }
    if (dokazPrikazanOdMs !== null && stanje.dokaz) {
      // Ne skidaj dokaz-zonu dok traje hold; faza/sustav se primijene nakon holda.
      zatvoriDokazNakonHold(() => {
        if (
          stanje.partijaZavrsava
          || stanje.zavrsniPrijelaz
          || stanje.kraj
          || stanje.statusSpremanja !== 'nije_zavrsena'
        ) {
          stanje.dokaz = null;
          stanje.faza = 'zavrsena';
          stanje.sustavBiraRijec = false;
          return;
        }
        stanje.sustavBiraRijec = true;
        stanje.faza = 'sustav_bira';
        stanje.dokaz = null;
      });
      return;
    }
    ocistiDokazHold();
    stanje.sustavBiraRijec = true;
    stanje.faza = 'sustav_bira';
    stanje.dokaz = null;
  });

  socket.on('partija:runda-otvorena', (p) => {
    if (napustioPartiju) return;
    if (
      stanje.partijaZavrsava
      || stanje.zavrsniPrijelaz
      || stanje.kraj
      || stanje.statusSpremanja !== 'nije_zavrsena'
      || stanje.faza === 'zavrsena'
    ) {
      return;
    }
    if (p.partijaId && !dogadajPripadaAktivnojPartiji(stanje.partijaId, p.partijaId)) return;
    if (p.verzijaStanja != null && p.verzijaStanja > 0 && p.verzijaStanja < stanje.verzijaStanja) {
      return;
    }
    if (p.verzijaStanja != null && p.verzijaStanja > stanje.verzijaStanja) {
      stanje.verzijaStanja = p.verzijaStanja;
    }
    // Deadline prije brisanja — potreban za potpuni traceId receive_runde.
    const deadlinePrijeRunde = stanje.pocetakPartijeIso ?? stanje.istekIzboraIso ?? undefined;
    const fazaPrijeRunde = p.runda === 1 ? 'pocetak' as const : 'medurunda' as const;
    if (dijagnostikaAktivna()) {
      try {
        zabiljeziKlijentskoOdbrojavanje({
          dogadaj: 'receive_runda',
          partijaId: p.partijaId ?? stanje.partijaId ?? undefined,
          faza: fazaPrijeRunde,
          deadlineIso: deadlinePrijeRunde,
          detalj: `runda=${p.runda}`,
        });
      } catch {
        /* ignore */
      }
    }
    ocistiDokazHold();
    stanje.zadnjaNagrada = null;
    stanje.dokaz = null;
    stanje.faza = 'obican_potez';
    stanje.sustavBiraRijec = false;
    stanje.pocetakPartijeIso = null;
    stanje.istekIzboraIso = null;
    stanje.sljedeciNaPotezuId = null;
    stanje.turnToken = p.turnToken ?? null;
    stanje.naPotezuId = p.naPotezuId;
    stanje.trazenaSlova = p.trazenaSlova;
    stanje.istekPotezaIso = normalizirajIstekPotezaIso(p.istekPotezaIso);
    stanje.serverVrijemeIso = p.serverVrijemeIso;
    stanje.runda = p.runda;
    if (p.trajanjePotezaSek !== undefined) stanje.trajanjePotezaSek = p.trajanjePotezaSek;
    stanje.zadnjaRijec = p.rijec;
    stanje.zadnjaRijecIgracId = null;
    stanje.zadnjaRijecVrsta = 'sustav_rijec';
    // Zvuk tek nakon stanja: pad audio asseta ne smije preskočiti predaju poteza.
    if (p.runda === 1) {
      const partijaId = stanje.partijaId;
      if (partijaId && odsviranPocetakZaPartijuId !== partijaId) {
        odsviranPocetakZaPartijuId = partijaId;
        pustiAudio('pocetak-partije');
      }
    }
    if (p.naPotezuId === stanje.mojIgracId) brojOdbijenihNaPotezu = 0;
    pustiZvukReda({
      partijaId: p.partijaId ?? stanje.partijaId,
      turnToken: p.turnToken ?? null,
      naPotezuId: p.naPotezuId,
      samoTvojRed: p.runda === 1,
    });
  });

  socket.on('partija:kraj', (p) => {
    if (p.partijaId !== stanje.partijaId) return;
    // partija-kraj zvuk pušta se tek kad se prikažu konačni rezultati (partija/[id]/+page.svelte),
    // ne ovdje - inače se preklapa sa zvukom zadnje eliminacije.
    ocistiDokazHold();
    if (timerIshodDokaza) clearTimeout(timerIshodDokaza);
    timerIshodDokaza = null;
    stanje.dokaz = null;
    stanje.ishodDokazaPoruka = null;
    stanje.kraj = p;
    stanje.partijaZavrsava = true;
    // Ne restartaj countdown — zaključaj postojeći rok; inače prihvati iz kraja.
    stanje.zakljucaniPrikazRezultataOdIso = zakljucajPrikazRezultataDeadline(
      stanje.zakljucaniPrikazRezultataOdIso,
      p.prikazRezultataOdIso,
    );
    if (!stanje.zavrsniPrijelaz && p.prikazRezultataOdIso && p.plasmani?.length) {
      stanje.zavrsniPrijelaz = {
        partijaId: p.partijaId,
        prikazRezultataOdIso: p.prikazRezultataOdIso,
        plasmani: p.plasmani,
      };
    }
    stanje.sustavBiraRijec = false;
    stanje.faza = 'zavrsena';
    oznaciPartijuZavrsenom(p.partijaId);
    if (p.serverVrijemeIso) {
      stanje.serverVrijemeIso = p.serverVrijemeIso;
      biljeziPasivniServerVrijeme(p.serverVrijemeIso);
    }
    stanje.treningNeaktivnost = null;
    stanje.ponistenaPoruka = null;
    stanje.statusSpremanja = 'rezultati_spremljeni';
    stanje.pocetakPartijeIso = null;
    stanje.sljedeciNaPotezuId = null;
    // Dohvati izazovTerminal / konačni goalProgress za rezultatski ekran.
    if (p.kontekst === 'izazov') socket.emit('partija:stanje');
  });

  socket.on('dostignuce:otkljucano', (p) => {
    if (p.partijaId === stanje.partijaId) prikaziNovaDostignuca(p.dostignuca);
  });

  socket.on('rijec:otkljucana', (p) => {
    if (p.partijaId !== stanje.partijaId) return;
    // Stanje za UI/kolekciju; toast i konfeti idu isključivo s potez:prihvacen (#189).
    stanje.otkljucavanjeRijeci = p;
    stanje.oznakaOtkljucavanjaRijeci += 1;
    if (timerNagradePoteza) clearTimeout(timerNagradePoteza);
    timerNagradePoteza = setTimeout(() => {
      stanje.otkljucavanjeRijeci = null;
      stanje.stavkeIskustva = [];
      timerNagradePoteza = null;
    }, 5_000);
  });

  socket.on('iskustvo:obracun', (p) => {
    if (p.partijaId === stanje.partijaId) stanje.obracunIskustva = p;
  });

  socket.on('greska', (g) => {
    stanje.poruka = g.poruka;
  });

  function pokreniSinkronizacijuPartije(requestId?: string): void {
    if (!stanje.partijaId || napustioPartiju) return;
    void sinkronizirajPartiju({
      socket,
      partijaId: stanje.partijaId,
      requestId,
      aktivniTurnToken: stanje.turnToken,
      lokalniKrajPartijaId: stanje.kraj?.partijaId ?? null,
      naSnimku: (snimka) => primijeniStanjePartije(snimka),
    });
  }

  /** #187: nakon lokalnog kraja ne syncaj radi NEMA_PARTIJE bannera. */
  function smijeSinkroniziratiZivuPartiju(): boolean {
    if (!stanje.partijaId || napustioPartiju) return false;
    if (stanje.kraj?.partijaId === stanje.partijaId) return false;
    return true;
  }

  socket.on('connect', () => {
    // Korelirani sync umjesto golog emita (#142 D); stari put ostaje na serveru.
    if (smijeSinkroniziratiZivuPartiju()) {
      oznaciSatZaOsvjezavanje();
      pokreniSinkronizacijuPartije();
    } else if (!stanje.partijaId) {
      socket.emit('partija:stanje');
    }
  });
  if (socket.connected) {
    if (smijeSinkroniziratiZivuPartiju()) pokreniSinkronizacijuPartije();
    else if (!stanje.partijaId) socket.emit('partija:stanje');
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (!smijeSinkroniziratiZivuPartiju()) return;
      if (!socket.connected) return; // ne ubijaj zdravu vezu; čekaj connect
      oznaciSatZaOsvjezavanje();
      pokreniSinkronizacijuPartije();
    });
  }
}

/** Javni ulaz za sync nakon nepoznatog ishoda poteza (#142 D / #222 C04). */
export function zatraziSinkronizacijuPartije(opcije?: {
  requestId?: string;
  /** Originalni token naredbe; default aktualni store token (reconnect/cold-open). */
  aktivniTurnToken?: string | null;
  naPotvrdu?: (potvrda: import('zajednicko').PotvrdaNaredbePoteza) => void;
  naOcistiNaredbu?: () => void;
  josTrebaRequest?: () => boolean;
}): void {
  const socket = dohvatiSocket();
  if (!stanje.partijaId || napustioPartiju) return;
  void sinkronizirajPartiju({
    socket,
    partijaId: stanje.partijaId,
    requestId: opcije?.requestId,
    aktivniTurnToken:
      opcije?.aktivniTurnToken !== undefined ? opcije.aktivniTurnToken : stanje.turnToken,
    naSnimku: (snimka) => primijeniStanjePartije(snimka),
    naPotvrdu: opcije?.naPotvrdu,
    naOcistiNaredbu: opcije?.naOcistiNaredbu,
    josTrebaRequest: opcije?.josTrebaRequest,
  });
}

/**
 * Cold-open `/partija/[id]` kad store nema tu partiju: korelirani sync po id-u rute.
 * NEMA_PARTIJE → partijaNedostupna (bez 3 s heuristike).
 * Ne zvati dok store drži drugu živu (bez kraja) partiju — to bi prekinulo aktivni sync.
 * Završeni ostatak u storeu smije syncati drugu rutu.
 */
export function zatraziSinkronizacijuRutePartije(rutaPartijaId: string): void {
  if (!rutaPartijaId || napustioPartiju) return;
  if (stanje.partijaId === rutaPartijaId) return;
  if (stanje.partijaId && !stanje.kraj) return;
  const socket = dohvatiSocket();
  void sinkronizirajPartiju({
    socket,
    partijaId: rutaPartijaId,
    lokalniKrajPartijaId: stanje.kraj?.partijaId ?? null,
    naSnimku: (snimka) => primijeniStanjePartije(snimka),
  });
}

export function dohvatiStanjeIgre(): StanjeIgre {
  return stanje;
}

const TTL_PENDING_REAKCIJE_MS = 4_000;
type PendingReakcija = { partijaId: string; igracId: string; poruka: BrzaPoruka; expiresAt: number };
let pendingReakcije: PendingReakcija[] = [];
/** true kad partija page ima aktivan live `reakcija:nova` listener. */
let stolReakcijeAktivne = false;

export function postaviStolReakcijeAktivne(aktivno: boolean): void {
  stolReakcijeAktivne = aktivno;
}

function ocistiIsteklePendingReakcije(sada = Date.now()): void {
  pendingReakcije = pendingReakcije.filter((r) => r.expiresAt > sada);
}

/** Reakcije koje su stigle prije mounta stola — potroši jednom po partiji. */
export function preuzmiPendingReakcije(partijaId: string): { igracId: string; poruka: BrzaPoruka }[] {
  const sada = Date.now();
  ocistiIsteklePendingReakcije(sada);
  const trenutne = pendingReakcije.filter((r) => r.partijaId === partijaId);
  pendingReakcije = pendingReakcije.filter((r) => r.partijaId !== partijaId);
  return trenutne.map(({ igracId, poruka }) => ({ igracId, poruka }));
}

function spremiPendingReakciju(partijaId: string, igracId: string, poruka: BrzaPoruka): void {
  const sada = Date.now();
  ocistiIsteklePendingReakcije(sada);
  pendingReakcije.push({ partijaId, igracId, poruka, expiresAt: sada + TTL_PENDING_REAKCIJE_MS });
}

/**
 * Lokalno napuštanje partije: gasi SFX i ignorira kasne socket evente stare partije
 * dok ne stigne nova partija:pocetak. Pozvati prije emit('partija:izadji').
 */
export function napustiLokalnuPartiju(): void {
  napustioPartiju = true;
  odsviranPocetakZaPartijuId = null;
  zadnjiKljucZvukaReda = null;
  const stariId = stanje.partijaId ?? undefined;
  resetirajSatPartije();
  resetirajOdbrojavanjeZvukoveZaPartiju(stariId);
  resetirajNagradeEfekte();
  zaustaviSveZvukove();
  brojOdbijenihNaPotezu = 0;
  ocistiDokazHold();
  if (timerIshodDokaza) clearTimeout(timerIshodDokaza);
  timerIshodDokaza = null;
  if (timerStavkiIskustva) clearTimeout(timerStavkiIskustva);
  if (timerNagradePoteza) clearTimeout(timerNagradePoteza);
  if (timerNovaDostignuca) clearTimeout(timerNovaDostignuca);
  if (timerKonfetaIskustva) clearTimeout(timerKonfetaIskustva);
  timerStavkiIskustva = null;
  timerNagradePoteza = null;
  timerNovaDostignuca = null;
  timerKonfetaIskustva = null;
  pendingReakcije = [];
  stanje.partijaId = null;
  stanje.mojIgracId = null;
  stanje.sjedala = [];
  stanje.turnToken = null;
  stanje.naPotezuId = null;
  stanje.trazenaSlova = null;
  stanje.istekPotezaIso = null;
  stanje.pocetakPartijeIso = null;
  stanje.runda = 0;
  stanje.brojIskoristenih = 0;
  stanje.eliminacije = [];
  stanje.zadnjaEliminacija = null;
  stanje.poruka = null;
  stanje.kraj = null;
  stanje.ponistenaPoruka = null;
  stanje.statusSpremanja = 'nije_zavrsena';
  stanje.partijaZavrsava = false;
  stanje.zavrsniPrijelaz = null;
  stanje.zakljucaniPrikazRezultataOdIso = null;
  stanje.rezultatiPrikazaniPartijaId = null;
  stanje.obracunIskustva = null;
  stanje.sustavBiraRijec = false;
  stanje.istekIzboraIso = null;
  stanje.sljedeciNaPotezuId = null;
  stanje.fazaPocetka = null;
  stanje.zadnjaRijec = null;
  stanje.zadnjaRijecIgracId = null;
  stanje.zadnjaRijecVrsta = null;
  stanje.mod = null;
  stanje.kontekst = null;
  stanje.treningNeaktivnost = null;
  stanje.tutorialPauza = null;
  stanje.tutorialPrilikaRijec = null;
  stanje.jePrivatna = false;
  stanje.kodSobe = null;
  stanje.trajanjePotezaSek = null;
  stanje.izazovMeta = null;
  stanje.goalProgress = null;
  stanje.izazovTerminal = null;
  stanje.zadnjaNagrada = null;
  stanje.trenutniStreak = 0;
  stanje.stavkeIskustva = [];
  stanje.novaDostignucaTijekomPartije = [];
  stanje.otkljucavanjeRijeci = null;
  stanje.intenzitetKonfetaIskustva = null;
}
