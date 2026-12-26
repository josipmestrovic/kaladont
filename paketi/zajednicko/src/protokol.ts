/**
 * Tipovi svih Socket.IO poruka - jedini ugovor između klijenta i poslužitelja.
 * Vidi docs/03-arhitektura/protokol-poruka.md.
 */
import type { VrstaRijeci } from './pravila.js';
import type { ObracunIskustva, StavkaIskustva } from './iskustvo.js';
import type { OznakeNoveRijeci } from './oznake-novih-rijeci.js';
import type { DnkOs } from './dnk.js';
import type { AvatarConfigV1 } from './avatar.js';
import type { FormaIgraca } from './forma.js';
import type { PohvalaIgre } from './pohvale-igre.js';
import type { PromjenaMisije, UkupnoIskustvoIshoda } from './misije.js';
import type { ModPartije, PravilnikPartije } from './katalog-partije.js';

export interface PodaciVeze {
  /** Opaque guest token ILI sesijski token registriranog igrača. */
  token: string;
}

/** Brze poruke stolova. Ljudski picker šalje samo prve četiri; botovi smiju i micro-flavour kodove. */
export type BrzaPoruka =
  | 'pozdrav'
  | 'sorry'
  | 'dobro-odigrano'
  | 'najjaci'
  | 'cao'
  | 'hej'
  | 'oprosi'
  | 'svaka-cast';

/** Kodovi koje smije poslati ljudski `reakcija:posalji`. */
export const LJUDSKE_BRZE_PORUKE = ['pozdrav', 'sorry', 'dobro-odigrano', 'najjaci'] as const;
export type LjudskaBrzaPoruka = (typeof LJUDSKE_BRZE_PORUKE)[number];

/** Početno odbrojavanje partije (svi konteksti). Env `ODGODA_POCETKA_PARTIJE_MS` smije overrideati na serveru. */
export const ODGODA_POCETKA_PARTIJE_MS = 3_000;
/**
 * Maksimalno čekanje Client Ready prije početnog odbrojavanja (Trening / Izazov).
 * Nakon isteka priprema se prekida bez forsiranja početka (#177 Commit 5).
 */
export const MAX_CEKANJE_SPREMNOSTI_POCETKA_MS = 5_000;
/** Izbor sistemske riječi između rundi. */
export const TRAJANJE_IZBORA_SUSTAVA_MS = 5_000;
/** Pauza do rezultata u javnoj / privatnoj partiji. */
export const ODGODA_PRIKAZA_REZULTATA_MS = 5_000;
/** Pauza do rezultata u Treningu. */
export const ODGODA_PRIKAZA_REZULTATA_TRENING_MS = 5_000;
/** Pauza do rezultata u Izazovu (uspjeh i neuspjeh). */
export const ODGODA_PRIKAZA_REZULTATA_IZAZOV_MS = 5_000;

export type KodRazlogaVeze = 'SESIJA_ISTEKLA' | 'NEVALJAN_TOKEN' | 'DRUGA_KARTICA' | 'SERVIS_NEDOSTUPAN';

export interface ZatvaranjeVeze {
  kod: KodRazlogaVeze;
  poruka: string;
  /** Klijentska generacija handshakea na koju se događaj opoziva odnosi. */
  authGeneracija?: string;
}

// Klijent -> poslužitelj

export interface PayloadPotezRijec {
  rijec: string;
  turnToken?: string;
  /** Novi klijent (#142): izolacija partije. */
  partijaId?: string;
  /** Novi klijent (#142): identitet jedne naredbe. */
  requestId?: string;
}

export interface PayloadNeznam {
  turnToken?: string;
  partijaId?: string;
  requestId?: string;
}

/** Identitet naredbe poteza (novi ugovor #142). */
export interface IdentitetNaredbePoteza {
  partijaId: string;
  turnToken: string;
  requestId: string;
}

/** Korelirani ACK za potez:rijec / potez:ne-znam. */
export type PotvrdaNaredbePoteza =
  | {
      partijaId: string;
      requestId: string;
      turnToken: string;
      ishod: 'prihvacen';
      verzijaStanja: number;
    }
  | {
      partijaId: string;
      requestId: string;
      turnToken: string;
      ishod: 'odbijen' | 'ignoriran';
      kod: string;
      poruka: string;
      verzijaStanja?: number;
    };

export interface PayloadReakcijaPosalji {
  poruka: BrzaPoruka;
}

export interface PayloadAvatarAzuriraj {
  avatarConfig: AvatarConfigV1;
  avatarRevision: number;
  /** Klijent može poslati hash; poslužitelj ga računa iz konfiguracije. */
  avatarSlikaHash?: string | null;
}

// Poslužitelj -> klijent

export interface StanjeReda {
  mojIgracId: string;
  mod: ModPartije;
  /** Izvršni / odabrani pravilnik ulaza; izostanak na starom payloadu = ka_zna. */
  pravila?: PravilnikPartije;
  mjesta: ({
    igracId: string;
    nadimak: string;
    jeGost: boolean;
    jeBot: boolean;
    avatarId: number;
    avatarConfig: AvatarConfigV1 | null;
    /** Hash generirane WebP slike; `null` ako konfiguracija nije valjana. */
    avatarSlikaHash?: string | null;
    avatarRevision: number;
    rang: string | null;
    razina: number;
    odigrane: number;
    prosjekBodova: number;
    postotakPobjeda: number;
    trenutniNiz: number;
    razinaVatre: 0 | 1 | 2 | 3;
    odabranaPravila?: PravilnikPartije;
  } | null)[];
  prosjekCekanjaSek: number;
  /** Samo ljudi u ovom redu, bez botova. Izostanak na starom payloadu = klijent broji sjedala. */
  brojLjudiURedu?: number;
  /** true samo kad je u redu točno jedan čovjek i popuna odmah smije krenuti. */
  smijePopunitiBotovima?: boolean;
  /** true dok je popuna botovima uključena i stol još čeka. */
  popunaBotovimaOmogucena?: boolean;
  /** `usaoU` najstarijeg čovjeka; izostanak / null = nema aktivnog čekanja. */
  najstarijiUsaoUIso?: string | null;
  /** Apsolutni rok sljedećeg bota iz iste epizode pragova kao stvarna popuna. */
  sljedeciBotUlazIso?: string | null;
  /** true kad je prag prošao, a fond nema slobodnog bota. */
  cekaSlobodnogBota?: boolean;
  /** Serverski wall-clock u trenutku emitiranja. */
  serverVrijemeIso?: string;
  /** Jedinstveni spojeni ljudi (bez botova); samo za čekaonicu. */
  onlineLjudi?: number;
}

/** Live online brojač — šalje se samo socketima u javnom redu. */
export interface StanjeOnlineLjudi {
  onlineLjudi: number;
}

// Privatne sobe (postavke, clanovi, stanje)

export interface PostavkePrivatneSobe {
  trajanjePotezaSek: number; // 15, 30, 60, ili 0 za bez timera
  dopusteneVrste: VrstaRijeci[]; // filter dopuštenih vrsta riječi
  eliminacijskiBodovi: boolean; // +1 bod po eliminaciji
  /** Izostanak = ka_zna (kompatibilnost starih klijenata). */
  pravila?: PravilnikPartije;
}

export interface ClanSobe {
  igracId: string;
  nadimak: string;
  jeGost: boolean;
  avatarId: number;
  avatarConfig: AvatarConfigV1 | null;
  avatarSlikaHash?: string | null;
  avatarRevision: number;
  rang: string | null;
  razina: number;
  jeVlasnik: boolean;
  pobjedeUSobi: number;
  bodoviUSobi: number;
  /** Čekaonica: privremeni prekid veze unutar serverskog grace perioda. */
  privremenoOdspojen?: boolean;
}

export interface StanjePrivatneSobe {
  kod: string;
  mojIgracId: string;
  postavke: PostavkePrivatneSobe;
  vlasnikId: string;
  clanovi: ClanSobe[];
  partijaId: string | null;
  status: 'cekanje' | 'u_tijeku' | 'zavrsena';
}

export interface PayloadStvoriSobu {
  postavke: PostavkePrivatneSobe;
}

export interface PayloadUdjiUSobu {
  kod: string;
}

export interface PayloadIzbaciIzSobe {
  igracId: string;
}

/**
 * Javna partija (bodovi, rang, XP), privatna soba, trening ili kampanjski Izazov.
 * Kampanjski challengeId ≠ dokaz `izazovId`.
 */
export type KontekstPartije = 'javna' | 'privatna' | 'trening' | 'izazov' | 'tutorial';

/** Autoritativna odgoda prikaza rezultata prema kontekstu partije (#177 Commit 4). */
export function odgodaPrikazaRezultataMs(kontekst: KontekstPartije | null | undefined): number {
  if (kontekst === 'trening' || kontekst === 'tutorial') return ODGODA_PRIKAZA_REZULTATA_TRENING_MS;
  if (kontekst === 'izazov') return ODGODA_PRIKAZA_REZULTATA_IZAZOV_MS;
  return ODGODA_PRIKAZA_REZULTATA_MS;
}

/** Faza najave početka — Trening/Izazov čekaju Client Ready prije odbrojavanja (#177). */
export type FazaPocetkaPartije = 'priprema' | 'odbrojavanje';

export interface PayloadPartijaSpreman {
  partijaId: string;
}

export interface PocetakPartije {
  partijaId: string;
  mojIgracId: string;
  /**
   * Autoritativni rok prve runde (sat poslužitelja).
   * `null` dok traje Client Ready priprema (Trening/Izazov); string nakon objave odbrojavanja.
   * Javna/privatna: uvijek string uz `fazaPocetka: 'odbrojavanje'`.
   */
  pocetakIso: string | null;
  /**
   * `priprema` = stol postoji, čeka se `partija:spreman`; `odbrojavanje` = rok je objavljen.
   * Izostanak na starom payloadu = ponašaj se kao `odbrojavanje`.
   */
  fazaPocetka?: FazaPocetkaPartije;
  /** Serverski wall-clock u trenutku emitiranja (#177). */
  serverVrijemeIso: string;
  sjedala: {
    igracId: string;
    nadimak: string;
    jeGost: boolean;
    jeBot: boolean;
    avatarId: number;
    avatarConfig: AvatarConfigV1 | null;
    avatarSlikaHash?: string | null;
    avatarRevision: number;
    rang: string | null;
    razina: number;
    trenutniNiz: number;
    razinaVatre: 0 | 1 | 2 | 3;
    odabranaPravila?: PravilnikPartije;
  }[];
  mod?: ModPartije;
  /** Izvršeni pravilnik stola; izostanak = ka_zna. */
  pravila?: PravilnikPartije;
  /** Zajednički javni Dvoboj (Klasični+KA-ZNA); u PR01 uvijek false. */
  spojeniDvoboj?: boolean;
  kontekst?: KontekstPartije;
  jePrivatna?: boolean;
  kodSobe?: string;
  /** 0 = bez limitu (ONEMOGUCI_TIMER / privatno / trening); izostanak = klijent drži null. */
  trajanjePotezaSek?: number;
  /** Kampanjski Izazov — autoritativni kontekst (refresh/reconnect). */
  izazov?: import('./izazovi.js').IzazovPartijaMeta;
  /** Početni napredak ciljeva (prazne činjenice) — UI uvjeta odmah pri startu. */
  goalProgress?: import('./izazovi.js').GoalProgressIzazova | null;
  /** #188: tko igra prvi nakon otvaranja runde (najava tijekom odbrojavanja). */
  sljedeciNaPotezuId?: string | null;
}

/**
 * Eksplicitna faza poteza (PR05).
 * Izostanak na starom payloadu = izvedi iz `sustavBiraRijec` + zavrsena (običan potez).
 * // PR05→PR14: UI ne sudi lokalno — čita faza/dokaz iz snimke.
 * // PR05→PR07: bot planira najviše jednu odluku po (partijaId, igracId, turnToken); novi token za dokaz dopušta drugi potez.
 */
export type FazaPoteza = 'obican_potez' | 'dokaz_nastavka' | 'sustav_bira' | 'zavrsena';

/** Zašto je otvoren dokaz nastavka (samo dokazi_nastavak). */
export type RazlogOtvaranjaDokaza = 'ne_znam' | 'istek' | 'prekid_na_potezu';

/**
 * Snimka aktivnog izazova dokaza.
 * Bruno koji je samo kliknuo „Ne znam” NIJE ispao (`cekateljVecIspao=false`);
 * Bruno koji je napustio na potezu JEST potvrđen (`cekateljVecIspao=true`) — Ana dokazuje za kredit.
 * // PR05: Ne znam != napusti; Ne znam ne upisuje rani poraz.
 */
export interface SnimkaDokaza {
  izazovId: string;
  izvornaRijec: string;
  trazenaSlova: string;
  autorId: string;
  cekateljId: string;
  razlogOtvaranja: RazlogOtvaranjaDokaza;
  /** true kad je čekač već potvrđen (napusti/prekid); false dok čeka odluku nakon „Ne znam”/isteka. */
  cekateljVecIspao: boolean;
  pocetakIso: string;
  istekPotezaIso: string | null;
}

export interface StanjePartije {
  partijaId: string;
  mojIgracId: string;
  sjedala: PocetakPartije['sjedala'];
  turnToken: string;
  /** Monotona verzija kanonskog stanja (#142); stari klijent ignorira. */
  verzijaStanja?: number;
  naPotezuId: string;
  trazenaSlova: string | null;
  /** null = nema auto-roka; prazan string na žici normalizirati na null. */
  istekPotezaIso: string | null;
  /** true samo dok aktualna faza ima aktivni vremenski rok. */
  timerAktivan?: boolean;
  serverVrijemeIso: string;
  runda: number;
  brojIskoristenih: number;
  eliminacije: Eliminacija[];
  sustavBiraRijec: boolean;
  istekIzboraIso: string | null;
  /** #188: tko će biti na potezu nakon otvaranja runde (dok sustav bira / početni countdown). */
  sljedeciNaPotezuId?: string | null;
  /** Reconnect: priprema dok nema roka početnog odbrojavanja (Trening/Izazov). */
  fazaPocetka?: FazaPocetkaPartije;
  zadnjaRijec: string | null;
  zadnjaRijecIgracId: string | null;
  zadnjaRijecVrsta: 'rijec' | 'sustav_rijec' | null;
  zavrsena: boolean;
  statusSpremanja: 'nije_zavrsena' | 'spremanje_rezultata' | 'rezultati_spremljeni';
  /**
   * Autoritativni rok prikaza rezultata — emitira se u snimci čim partija završi,
   * prije async DB / partija:kraj (happy path sažetak bez „Spremanje…”).
   */
  prikazRezultataOdIso?: string | null;
  /** Privremeni plasmani uz završetak (isti redoslijed kao u partija:kraj). */
  privremeniPlasmani?: PlasmanPartije[];
  mod?: ModPartije;
  pravila?: PravilnikPartije;
  spojeniDvoboj?: boolean;
  kontekst?: KontekstPartije;
  jePrivatna?: boolean;
  kodSobe?: string;
  trajanjePotezaSek?: number;
  dopusteneVrste?: VrstaRijeci[];
  treningNeaktivnost?: { upozorenjeIso: string; zatvaraIso: string; upozorenje: boolean };
  /** Tutorial: partija stoji dok igrač ne potvrdi objašnjenje. */
  tutorialPauza?: import('./tutorial.js').TutorialPauzaRazlog | null;
  /** Tutorial: ponuđena Pool 1 riječ za vođeno izbacivanje; null kad prilika nije aktivna. */
  tutorialPrilikaRijec?: string | null;
  /** PR05 aditivno; stari klijent ignorira. */
  faza?: FazaPoteza;
  /** PR05: popunjeno samo dok traje dokaz_nastavka. */
  dokaz?: SnimkaDokaza | null;
  /** PR03: napredak ciljeva kampanjskog Izazova (samo kontekst izazov). */
  goalProgress?: import('./izazovi.js').GoalProgressIzazova | null;
  /** PR03: terminalni ishod pokušaja ako je već CAS-an (reconnect / refresh). */
  izazovTerminal?: {
    status: import('./izazovi.js').StatusPokusajaIzazova;
    reason: import('./izazovi.js').RazlogNeuspjehaIzazova | null;
    resultsVisibleAtIso: string | null;
    gameWon: boolean | null;
  } | null;
  /** Kampanjski Izazov metadata. */
  izazov?: import('./izazovi.js').IzazovPartijaMeta;
}

/**
 * Motor je otvorio dokaz autoru (PR05). Emitira se ODVOJENO od eliminacije —
 * Bruno još nije ispao ako je samo „Ne znam”.
 * // PR05→PR14: „Ana dokazuje nastavak…” bez oznake „Ispao si” za Brunu.
 */
export interface DokazZatrazen {
  partijaId: string;
  izazovId: string;
  /** #142: stabilni ID događaja za dedup efekata. */
  dogadajId?: string;
  verzijaStanja?: number;
  autorId: string;
  cekateljId: string;
  izvornaRijec: string;
  trazenaSlova: string;
  razlogOtvaranja: RazlogOtvaranjaDokaza;
  cekateljVecIspao: boolean;
  turnToken: string;
  istekPotezaIso: string | null;
  timerAktivan?: boolean;
  serverVrijemeIso: string;
  naPotezuId: string;
  /** Efektivni rok aktivnog (dokaznog) sudionika. */
  trajanjePotezaSek?: number;
}

export interface TreningNeaktivnost {
  partijaId: string;
  upozorenjeIso: string;
  zatvaraIso: string;
  upozorenje: boolean;
}

export interface PrihvacenPotez {
  igracId: string;
  rijec: string;
  trazenaSlova: string;
  sljedeciId: string;
  turnToken: string;
  istekPotezaIso: string | null;
  timerAktivan?: boolean;
  serverVrijemeIso: string;
  brojIskoristenih: number;
  streak: number;
  nagrada: NagradaZaRijec | null;
  /** Autoritativne XP stavke koje je autor poteza upravo ostvario; nema konačnog obračuna. */
  iskustvo?: StavkaIskustva[];
  /**
   * Privatni feedback kolekcije/kategorija — samo lokalnom autoru poteza (#189).
   * Protivnici ne smiju dobiti ovo polje.
   */
  otkljucavanje?: OtkljucavanjeRijeci | null;
  /** Efektivni rok sljedećeg igrača (posebno relevantno za Izazov 15/30). */
  trajanjePotezaSek?: number;
  /**
   * false = prihvaćena riječ bez igrivog poteza (mrtva/Kaladont/dokaz).
   * true = stvarna predaja poteza sljedećem igraču.
   * Nedostaje u starim payloadima — klijent tada koristi postojeću heuristiku.
   */
  predajePotez?: boolean;
  /** #142: izolacija partije / dedup efekata. */
  partijaId?: string;
  dogadajId?: string;
  verzijaStanja?: number;
}

export interface OtkljucavanjeRijeci {
  partijaId: string;
  oblik: string;
  osnovneRijeci: string[];
  novaOsnovnaRijec: boolean;
  dugaKategorija: 'duga' | 'srednje_duga' | 'jako_duga' | null;
  rijetkaKategorija: 'rijetka' | 'srednje_rijetka' | 'jako_rijetka' | null;
  noviDugiOblik: boolean;
  noviRijetkiOblik: boolean;
  iskustvo: StavkaIskustva[];
}

export interface NagradaZaRijec {
  intenzitet: 'mali' | 'srednji' | 'veliki';
  rijetkost: 'rijetka' | 'srednje_rijetka' | 'jako_rijetka' | null;
  duljina: 'duga' | 'srednje_duga' | 'jako_duga' | null;
  tekst: string;
  kategorija: 'rijetke' | 'duge' | null;
  otkljucano: number | null;
  ukupno: number | null;
}

export interface OdbijenPotez {
  kod:
    | 'RIJEC_NE_POSTOJI'
    | 'VLASTITO_IME'
    | 'KRIVA_SLOVA'
    | 'RIJEC_ISKORISTENA'
    | 'NIJE_TVOJ_POTEZ'
    | 'STARI_TURN_TOKEN'
    | 'SUSTAV_BIRA_RIJEC'
    | 'NEDOPUSTENA_VRSTA'
    | 'NIJE_OSNOVNI_OBLIK'
    | 'PREKRATKA_RIJEC'
    | 'TUTORIAL_PRILIKA'
    | 'TUTORIAL_PAUZA'
    | 'TUTORIAL_PRVI_POTEZ';
  poruka: string;
}

export type RazlogEliminacije =
  | 'ne_znam'
  | 'istek'
  | 'mrtva_slova_baza'
  | 'mrtva_slova_iskoristeno'
  | 'prekid'
  | 'kaladont';

export type NacinIspadanja = RazlogEliminacije | 'mrtva_slova' | 'pobjednik';

export interface PlasmanPartije {
  igracId: string;
  nadimak: string;
  plasman: number;
  bodovi: number;
  eliminacije: number;
  nacinIspadanja: NacinIspadanja | null;
  /** true ako je registriran/admin (nije gost ni bot) — može se otvoriti javni profil. */
  javniProfil: boolean;
  /** true ako je računalni protivnik. */
  jeBot?: boolean;
  /**
   * Stvarna težina bota u ovoj partiji (Trening/Izazov/javna Brza).
   * null/izostavljeno kad podatak nije pouzdan (npr. prilagođeni botovi).
   */
  profilBota?: import('./izazovi.js').ProfilBotaIzazova | null;
  /** Ocjena igre (1–5); null ako nije dostupna (privatna / trening). */
  ocjenaIgre?: number | null;
}

export interface ArhivaPartije {
  partijaId: string;
  mod: ModPartije;
  pravila?: PravilnikPartije;
  spojeniDvoboj?: boolean;
  pocetak: string;
  kraj: string;
  plasmani: PlasmanPartije[];
}

export interface Eliminacija {
  igracId: string;
  plasman: number;
  razlog: RazlogEliminacije;
  bodZa: string | null;
  slova: string | null;
  /** Riječ koja je izazvala mrtva slova (za obrazloženje na klijentu); null za ostale razloge. */
  rijecUzrok: string | null;
  iskustvo?: StavkaIskustva | null;
  /** #142: izolacija partije / dedup efekata. */
  partijaId?: string;
  dogadajId?: string;
  verzijaStanja?: number;
  /**
   * Terminalna eliminacija (kraj igre slijedi odmah) — uklj. rani stop Treninga/Izazova
   * kad plasman !== 2. Klijent ne smije bljesnuti „Nova runda” / promatrača.
   */
  partijaZavrsava?: boolean;
}

export interface KrajPartije {
  partijaId: string;
  prikazRezultataOdIso?: string;
  /** Serverski wall-clock u trenutku emitiranja (#177). */
  serverVrijemeIso: string;
  plasmani: PlasmanPartije[];
  mojNoviProsjek: number;
  mojRang: string | null;
  mojeIskustvo: ObracunIskustva | null;
  mojaOcjenaIgre?: number | null;
  bonusOcjenaIgre?: number;
  novaDostignuca: { id: string; novaRazina: number; maksimalnaRazina: number }[];
  /** Usporedne pohvale ove javne igre za primatelja; prazno ako nema. */
  pohvale?: PohvalaIgre[];
  mojNiz?: { prije: number; poslije: number; najbolji: number };
  mojaForma?: FormaIgraca;
  mojDnk?: {
    odigrano: number;
    preostaloDoOtkljucavanja: number;
    otkljucan: boolean;
    upravoOtkljucan: boolean;
    prije: DnkOs[];
    poslije: DnkOs[];
  };
  kolekcija?: {
    dodaneKategorije: { vrsta: VrstaRijeci | 'pridjev_prilog'; broj: number; rijeci: string[] }[];
    /** Oznake duljine/rijetkosti uz novootključane osnovne riječi; opcionalno radi kompatibilnosti. */
    oznakeNovihRijeci?: OznakeNoveRijeci[];
    ukupnoOtkljucano: number;
    ukupnoDostupno: number;
    trenutnaRazina: string;
    sljedecaRazina: string | null;
    doSljedece: number | null;
  };
  /** Osobne promjene misija ovog završetka; nema tuđih misija. */
  promjeneMisija?: PromjenaMisije[];
  /** Gost: pune metrike igre za lokalni prikaz misija; nema serverskog XP-a. */
  metrikeMisijaGosta?: import('./misije.js').MetrikeMisijaIgre;
  /** Konačno iskustvo nakon partijskog + misijskog XP-a. */
  ukupnoIskustvo?: UkupnoIskustvoIshoda;
  misijeStanjeVerzija?: number;
  mod?: ModPartije;
  pravila?: PravilnikPartije;
  spojeniDvoboj?: boolean;
  kontekst?: KontekstPartije;
  jePrivatna?: boolean;
  kodSobe?: string;
  /** PR04: rezultat settlementa Izazova (nakon commit-a). */
  izazovSettlement?: import('./izazovi.js').SettlementIzazovaDto;
  /** Wave 2 PR 12: dnevni cilj treninga nakon prirodnog kraja. */
  dnevniCiljTreninga?: import('./dnevni-cilj-treninga.js').DnevniCiljTreningaDto;
}

export interface NovoDostignuceTijekomPartije {
  partijaId: string;
  dostignuca: { id: string; naziv: string; novaRazina: number; maksimalnaRazina: number }[];
}

/** Trajna osobna obavijest o novoj razini dostignuća (D01 i kasniji sandučić). */
export interface ObavijestOtkljucanogDostignuca {
  id: string;
  dostignuceId: string;
  naziv: string;
  novaRazina: number;
  maksimalnaRazina: number;
  izvor: string | null;
}

export interface NovostiDostignuca {
  obavijesti: ObavijestOtkljucanogDostignuca[];
}

/** Privatni obračun eliminiranog igrača; trajni upis slijedi pri završetku partije. */
export interface ObracunIskustvaTijekomPartije {
  partijaId: string;
  mojeIskustvo: ObracunIskustva;
}

export interface SpremanjeRezultataPartije {
  partijaId: string;
  poruka: string;
}

export interface PonistenaPartija {
  partijaId: string;
  poruka: string;
}

/** Sustav je pocelo birati rijec za otvaranje runde (1. runda, nakon eliminacije ili kaladont-efekta). */
export interface SustavBiraRijec {
  istekIzboraIso: string;
  /** Serverski wall-clock u trenutku emitiranja (#177). */
  serverVrijemeIso: string;
  /** #188: najava — tko će biti na potezu nakon dodjele riječi (izostanak = nema najave). */
  sljedeciNaPotezuId?: string | null;
  partijaId?: string;
  dogadajId?: string;
  verzijaStanja?: number;
}

/** Sustav je otkrio nasumicno odabranu rijec; sljedeci igrac na potezu na nju odgovara kao normalan nastavak. */
export interface RundaOtvorena {
  rijec: string;
  trazenaSlova: string;
  naPotezuId: string;
  turnToken: string;
  istekPotezaIso: string | null;
  timerAktivan?: boolean;
  serverVrijemeIso: string;
  runda: number;
  /** Efektivni rok igrača na potezu. */
  trajanjePotezaSek?: number;
  partijaId?: string;
  dogadajId?: string;
  verzijaStanja?: number;
}

export type KodGreske =
  | 'NEVALJAN_PAYLOAD'
  | 'PREBRZO'
  | 'NISI_U_PARTIJI'
  | 'VEC_U_REDU'
  | 'INTERNA'
  | 'SOBA_NE_POSTOJI'
  | 'SOBA_U_TIJEKU'
  | 'SOBA_PUNA'
  | 'IZBACEN_IZ_SOBE'
  | 'NISI_VLASNIK'
  | 'NEDOVOLJNO_IGRACA'
  | 'CLANOVI_NEDOSTUPNI'
  | 'VEC_U_PARTIJI'
  | 'VEC_U_SOBI'
  | 'EMAIL_NIJE_POTVRDEN'
  | 'UVJETI_NISU_PRIHVACENI'
  | 'PREVISE_SOBA'
  | 'PREVISE_PARTIJA'
  | 'UPIS_PARTIJE_NEUSPJEO'
  | 'TRENING_NEDOSTUPAN'
  | 'TUTORIAL_NEDOSTUPAN'
  | 'JAVNI_RED_NEDOSTUPAN'
  | 'IZAZOV_NEDOSTUPAN'
  | 'IZAZOV_ZAKLJUCAN'
  | 'IZAZOV_AKTIVAN'
  | 'NISI_U_REDU'
  | 'POPUNA_SAMO_UZ_JEDNOG'
  | 'POPUNA_NEDOSTUPNA'
  | 'POPUNA_U_TIJEKU';

export interface PayloadGreska {
  kod: KodGreske;
  poruka: string;
}

// REST (javne rute)

/** Odgovor GET /rjecnik/statistika — broj oblika po kategoriji, sortirano silazno (naslovnica). */
export interface StatistikaRjecnika {
  ukupno: number;
  kategorije: { vrsta: VrstaRijeci; brojOblika: number }[];
}

export interface PayloadUdjiURed {
  mod?: ModPartije;
  /** Izostanak = ka_zna (stari klijent / stari link). */
  pravila?: PravilnikPartije;
}

export interface PayloadTreningZapocni {
  /**
   * ADR-019: Trening koristi isključivo Klasični.
   * Izostanak / `ka_zna` / `dokazi_nastavak` → poslužitelj normalizira na `klasicni`.
   * Nepoznate vrijednosti i dalje padaju na validaciji.
   */
  pravila?: PravilnikPartije;
  /** 1 = Dvoboj, 2 = Troboj, 3 = Četveroboj. Izostanak = 1 (ne ovisi o pravilniku). */
  brojRacunala?: 1 | 2 | 3;
  /** PR02: Početnik/Iskusni/Majstor/Velemajstor. Izostanak = Iskusni (stari klijent). */
  profileId?: import('./izazovi.js').ProfilBotaIzazova;
}

export type PotvrdaUlaskaURed = (stanje: StanjeReda | null) => void;

export type PotvrdaPopuneBotovima = (
  ishod: { ok: true } | { ok: false; kod: KodGreske; poruka: string },
) => void;

/** Potvrda pokretanja treninga: partija kreće kroz redovne `partija:*` događaje. */
export type PotvrdaTreninga = (
  ishod:
    | { pokrenut: true; partijaId?: string }
    | { pokrenut: false; kod: KodGreske; poruka: string },
) => void;

/** Pokretanje onboarding tutoriala: Troboj, 2 Početnik bota, bez dodatnog payloada. */
export type PotvrdaTutoriala = PotvrdaTreninga;

/** Start kampanjskog Izazova; challengeId ≠ dokaz izazovId. */
export interface PayloadIzazovZapocni {
  challengeId: import('./izazovi.js').IdIzazova;
  requestId: string;
  /** true = start iz slota Izazova dana; dopušta zaobilaženje zaključavanja samo za današnji featured ID. */
  dnevni?: boolean;
}

export type PotvrdaIzazova = (ishod:
  | {
    rezerviran: true;
    attemptId: string;
    challengeId: import('./izazovi.js').IdIzazova;
    /** true kad je motor stvarno pokrenuo partiju (PR03+). */
    pokrenut: boolean;
    partijaId: string | null;
    status: import('./izazovi.js').StatusPokusajaIzazova;
  }
  | { rezerviran: false; kod: KodGreske; poruka: string }
) => void;

/** Staging-only: pretplata na bot debug zapise jedne partije. */
export interface PayloadBotDebugPretplata {
  partijaId: string;
}

export type BotDebugIzvorRijeci = 'pool_1' | 'pool_2' | 'obicni' | 'kaladont';

export type BotDebugRazlogPreskoka =
  | 'odbijena_motorom'
  | 'nije_aktivna'
  | 'grupa_potrosena'
  | 'nedopustena_vrsta'
  | 'shield_prijetnja'
  | 'nelegalan';

export type BotDebugStatusPoola = 'razmatran' | 'nije_razmatran' | 'prazan';

export interface BotDebugKandidatDetalj {
  rijec: string;
  razlog?: BotDebugRazlogPreskoka;
  prijetnja?: string;
}

export interface BotDebugPoolSloj {
  pool: 'pool_1' | 'pool_2';
  status: BotDebugStatusPoola;
  pregledano: number;
  legalnih: number;
  sigurnih: number;
  rizicnih: number;
  detalji: BotDebugKandidatDetalj[];
  poruka: string;
}

export interface BotDebugZapis {
  verzija: 1;
  partijaId: string;
  igracId: string;
  nadimak: string;
  profil: string;
  redniBrojPoteza: number;
  turnToken: string;
  brojAktivnih: number;
  trazenaSlova: string;
  verzijaRjecnika?: number;
  generacijaPoolova?: number;
  agresivnost: {
    vjerojatnost: number;
    aktivirana: boolean;
    roll?: number;
    prioritet: 'p2_p1' | 'p1_p2';
    poolovi: BotDebugPoolSloj[];
    odabrana?: string;
    razlogPrelaska?: string;
  };
  shield: {
    vjerojatnost: number;
    primjenjiv: boolean;
    aktiviran: boolean;
    roll?: number;
    utjecao: boolean;
    sigurnih: number;
    rizicnih: number;
    rizicniDetalji: BotDebugKandidatDetalj[];
    rizicniFallback: boolean;
    poruke: string[];
  };
  posebnaOdluka?:
    | 'namjerni_propust'
    | 'nema_rijeci'
    | 'bot_duel_limit'
    | 'primljeni_ka'
    | 'oporavak'
    | 'ponovni_izracun_rjecnika'
    | 'otkazan_zastarjeli';
  /** Pregledani odbijeni/nelegalni kandidati (limitiran popis). */
  preskoci?: BotDebugKandidatDetalj[];
  rezultat: {
    rijec?: string;
    izvor?: BotDebugIzvorRijeci;
    ishodMotora?: 'prihvacen' | 'odbijen' | 'ignoriran' | 'odustani' | 'otkazan';
    eliminacija?: boolean;
    trajanjeIzracunaMs?: number;
  };
  pokusaj: number;
  linije: string[];
}

/** Mapa svih događaja klijent -> poslužitelj, za tipiziranu upotrebu Socket.IO. */
export interface DogadajiKlijentPoslužitelj {
  'red:udji': (payload: PayloadUdjiURed | undefined, potvrda?: PotvrdaUlaskaURed) => void;
  /** Stari klijent šalje samo callback; novi može poslati `{ pravila }` pa callback. */
  'trening:zapocni': (payloadIliPotvrda?: PayloadTreningZapocni | PotvrdaTreninga, potvrda?: PotvrdaTreninga) => void;
  'trening:nastavi': (payload: Record<string, never>) => void;
  'tutorial:zapocni': (potvrda?: PotvrdaTutoriala) => void;
  /** Tutorial: igrač je kliknuo Razumijem i partija smije nastaviti. */
  'tutorial:nastavi': (payload: Record<string, never>) => void;
  'izazov:zapocni': (payload: PayloadIzazovZapocni, potvrda?: PotvrdaIzazova) => void;
  'red:stanje': (payload?: PayloadUdjiURed) => void;
  'red:izadji': () => void;
  /** Popuni javni red botovima odmah; dopušteno samo kad je u redu točno jedan čovjek. */
  'red:popuni-botove': (payload?: Record<string, never>, potvrda?: PotvrdaPopuneBotovima) => void;
  /** Trenutni broj jedinstvenih online ljudi (isti izvor kao čekaonica). */
  'online:dohvati': () => void;
  'partija:izadji': () => void;
  /** Client Ready: ljudski klijent spreman za početno odbrojavanje (Trening/Izazov). */
  'partija:spreman': (payload: PayloadPartijaSpreman) => void;
  /** Staging-only bot debug pretplata (ignorira se izvan staginga). */
  'bot:debug:pretplati': (payload: PayloadBotDebugPretplata) => void;
  'bot:debug:otkazi': (payload: PayloadBotDebugPretplata) => void;
  'partija:stanje': (
    payload?: { partijaId?: string; requestId?: string },
    /** Klasični ACK ili socket.timeout `(err, odgovor)` — labavo zbog Socket.IO timeout overloada. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    potvrda?: (...args: any[]) => void,
  ) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  'potez:rijec': (payload: PayloadPotezRijec, potvrda?: (...args: any[]) => void) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  'potez:ne-znam': (payload?: PayloadNeznam, potvrda?: (...args: any[]) => void) => void;
  'reakcija:posalji': (payload: PayloadReakcijaPosalji) => void;
  'igrac:avatar-azuriraj': (payload: PayloadAvatarAzuriraj) => void;
  'soba:stvori': (payload: PayloadStvoriSobu) => void;
  'soba:udji': (payload: PayloadUdjiUSobu) => void;
  'soba:izadji': () => void;
  'soba:stanje': () => void;
  'soba:pokreni': () => void;
  'soba:izbaci': (payload: PayloadIzbaciIzSobe) => void;
}

/** Mapa svih događaja poslužitelj -> klijent, za tipiziranu upotrebu Socket.IO. */
export interface DogadajiPosluziteljKlijent {
  'red:stanje': (payload: StanjeReda) => void;
  'online:stanje': (payload: StanjeOnlineLjudi) => void;
  'partija:pocetak': (payload: PocetakPartije) => void;
  'partija:stanje': (payload: StanjePartije) => void;
  'potez:prihvacen': (payload: PrihvacenPotez) => void;
  'rijec:otkljucana': (payload: OtkljucavanjeRijeci) => void;
  'potez:odbijen': (payload: OdbijenPotez) => void;
  'partija:eliminacija': (payload: Eliminacija) => void;
  /** PR05: odgođena eliminacija — dokaz zatražen; stari klijent ignorira nepoznati događaj. */
  'dokaz:zatrazen': (payload: DokazZatrazen) => void;
  'partija:sustav-bira-rijec': (payload: SustavBiraRijec) => void;
  'partija:runda-otvorena': (payload: RundaOtvorena) => void;
  'partija:spremanje-rezultata': (payload: SpremanjeRezultataPartije) => void;
  'partija:ponistena': (payload: PonistenaPartija) => void;
  'trening:neaktivnost': (payload: TreningNeaktivnost) => void;
  'partija:kraj': (payload: KrajPartije) => void;
  'dostignuce:otkljucano': (payload: NovoDostignuceTijekomPartije) => void;
  'dostignuca:novosti': (payload: NovostiDostignuca) => void;
  'sanducic:promjena': (payload: import('./sanducic.js').SanducicPromjena) => void;
  'iskustvo:obracun': (payload: ObracunIskustvaTijekomPartije) => void;
  'reakcija:nova': (payload: { igracId: string; poruka: BrzaPoruka }) => void;
  'soba:stvorena': (payload: { kod: string }) => void;
  'soba:stanje': (payload: StanjePrivatneSobe) => void;
  'soba:vlasnik-napustio': (payload: { kod: string }) => void;
  'soba:izbacen': (payload: { kod: string }) => void;
  'veza:zatvorena': (payload: ZatvaranjeVeze) => void;
  /** Staging-only: stvarni zapis odluke bota za pretplatnike partije. */
  'bot:debug:zapis': (payload: BotDebugZapis) => void;
  greska: (payload: PayloadGreska) => void;
}
