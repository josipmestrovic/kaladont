/**
 * Motor jedne partije - stanje stola u memoriji (pregled-arhitekture.md: engine partije).
 * Server je jedini autoritet; poslužitelj je sat (RS-14).
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { omotajSocketHandler, type ZapisSocketHandlerGreske } from '../sigurnost/socket-handler.js';
import { and, eq, inArray } from 'drizzle-orm';
import { konfiguracija } from '../konfiguracija.js';
import { hashSlikeAvatara } from '../avatar/hash.js';
import { nadopuniIskoristeneGrupe } from '../rjecnik/iskoristene-grupe.js';
import { promijesajNiz } from './raspored-sjedala.js';
import { iskustvoVezeNakonDnevnogCilja, konacnoIskustvoZaVezu, zapamtiIskustvoVeze } from './iskustvo-veze.js';
import { javniRangIzPolja } from './javni-rang.js';
import {
  validirajPotez,
  odrediRazlogMrtvihSlova,
  izracunajBodove,
  stanjeIskustva,
  grafemi,
  prvaDva,
  PRAGOVI_DULJINE,
  zadnjaDva,
  PORUKE,
  RIJECI_KALADONT,
  izracunajNagraduZaRijec,
  izracunajObracunIskustva,
  iskustvoZaDuljinu,
  iskustvoZaRijetkost,
  tierDuljineIskustva,
  tierRijetkostiIskustva,
  projektirajOznakeNovihRijeci,
  type TierDuljineIskustva,
  type TierRijetkostiIskustva,
  iskustvoZaPrihvacenuRijec,
  kljucStavkeIskustva,
  iskustvoPobjedeProtivBotova,
  nazivStavkePobjedeProtivBotova,
  jePoznatiProfilBota,
  ISKUSTVO_KALADONT,
  ISKUSTVO_ELIMINACIJA,
  ISKUSTVO_POBJEDA,
  MAKSIMALNO_ISKUSTVO,
  DEFINICIJE_DOSTIGNUCA,
  izracunajNovaDostignuca,
  razinaVatre,
  type StavkaIskustva,
  type RjecnikSucelje,
  type RazlogEliminacije,
  type NacinIspadanja,
  kolekcijskiKljucGrupe,
  kolekcionarskaRazina,
  PRAGOVI_KOLEKCIONARSKE_RAZINE,
  osnovnaRijecIzGrupe,
  type PocetakPartije,
  type PrihvacenPotez,
  type OtkljucavanjeRijeci,
  type Eliminacija,
  type KrajPartije,
  type SustavBiraRijec,
  type RundaOtvorena,
  type StanjePartije,
  type PostavkePrivatneSobe,
  type VrstaRijeci,
  type DeltaNapretkaDostignuca,
  type KontekstPartije,
  type TutorialPauzaRazlog,
  type BrzaPoruka,
  type IzvorPocetneRijeci,
  type ModPartije,
  type PravilnikPartije,
  type FazaPoteza,
  type RazlogOtvaranjaDokaza,
  type DokazZatrazen,
  definicijaIzazova,
  javnaSjedalaZaMod,
  KLJUCEVI_JAVNOG_REDA,
  odgodaPrikazaRezultataMs,
  MAX_CEKANJE_SPREMNOSTI_POCETKA_MS,
  TRAJANJE_IZBORA_SUSTAVA_MS,
  ZADANI_PRAVILNIK,
  profilBotaZaZavrsniPlasman,
  type FazaPocetkaPartije,
  cuvaUlazniRasporedSjedala,
  jeKontekstBezTimeraPoteza,
  koristiClientReady,
  TUTORIAL_POCETNA_RIJEC,
} from 'zajednicko';
import { evaluirajNapredak, prazneCinjenice } from '../izazovi/evaluacija.js';
import type { KaladontIo, KaladontSocket } from '../server.js';
import { baza } from '../baza/klijent.js';
import { igraci, napredakDostignucaIgraca, otkljucaneGrupeIgraca, otkljucaneRijeciIgraca } from '../baza/shema.js';
import type { StavkaReda } from '../red/red-cekanja.js';
import { noviBrojacRedovnihPoteza, zabiljeziZavrsenRedovniPotez, zavrseniRedovniPotezi, type BrojacRedovnihPoteza } from './redovni-potezi.js';
import { osigurajUpiseEliminacijaPoRijeci, osigurajUpisePoteza, osigurajUpiseUcinakaPosebneRijeci, ponistiPartijeUTijekuUBazi, spremiRaniPorazUBazi, upisiKolekcijuIDostignucaRijeci, zapisiEliminacijuPoRijeci, zapisiPocetakPartije, zapisiPotez, zapisiUcinakPosebneRijeci, zakljuciPartijuUBazi, zakljuciPovijestIzazovaUBazi, type IshodGamifikacijeRijeci, type KontekstMisijaZavrseneIgre, type ZapisEliminacijePoRijeci, type ZapisPoteza, type ZapisStatistikeRijeci, type ZapisUcinakPosebneRijeci } from './upis-partije.js';
import type { ProvjeriOgranicenjeDogadaja } from '../sigurnost/socket-ogranicenja.js';
import { politikaZaKontekst, type DogadajPoteza, type PolitikaUcinkaPartije, type RezultatNaredbe, type RezultatPokretanja } from './politika-ucinka.js';
import { zabiljeziServerskoOdbrojavanje } from './dijagnostika-odbrojavanja.js';
import {
  dohvatiIshodNaredbe,
  jeAckCallback,
  potvrdaIzRezultataNaredbe,
  stvoriCacheIshodaNaredbi,
  zapamtiIshodNaredbe,
  type CacheIshodaNaredbi,
  type KljucNaredbePoteza,
} from './naredbe-poteza.js';
import type { PotvrdaNaredbePoteza } from 'zajednicko';
import { imaJavniProfil, primaProfilnuGamifikacijuUIgri } from './gamifikacija-racuna.js';
import { zabiljeziPobjeduTreninga } from '../trening/upis-napretka.js';
import { javniDtoDnevnogCiljaTreninga, zabiljeziDnevniCiljTreninga } from '../trening/dnevni-cilj.js';
import { mozdaObavijestiPrvuIgru, obradiDovrsenuIgruSanducic } from '../sanducic/okidaci.js';
import { izracunajRokoveNeaktivnostiTreninga, stanjeNeaktivnostiTreninga, ZADANI_ROKOVI_NEAKTIVNOSTI_TRENINGA } from '../trening/neaktivnost.js';
import { stvoriStvarniSat, type Sat, type SatHandle } from './sat.js';
import { nadjiTutorialPrilikuPool1 } from './tutorial-prilika.js';
import { kandidatiPoola, type SnimkaPoolova } from '../bot/poolovi-indeks.js';
import {
  ishodDokaza,
  odlukaNakonEliminacije,
  type SljedecaRadnja,
  odrediMetuPosebneRijeci,
  sljedeciAktivniIza,
  trebaOtvoritiDokaz,
  uskladiSljedeciNaPotezuNakonIspadanja,
  zrtvaMrtvihSlova,
} from './odluke-pravila.js';
import {
  zabiljeziOtvaranjeAnalitike,
  type IzvorOtvaranjaAnalitike,
  type StatusOtvaranjaAnalitike,
  type UpravljacOtvaranjaAnalitike,
} from '../analitika/otvaranja.js';
import { sazetakBotAnalitikeIzStanja } from '../analitika/bot-sazetak.js';
import {
  mapirajVrstuRacuna,
  zabiljeziKrajIgre,
  zabiljeziPocetakIgre,
  type SnimkaBotovaPocetka,
} from '../analitika/igre.js';
import {
  zabiljeziKrajTutoriala,
  zabiljeziPocetakTutoriala,
  zabiljeziPrvuStvarnuIgruAnalitike,
} from '../analitika/tutorial.js';
import { ishodTutorialaIzKraja } from '../analitika/tutorial-sazetak.js';
import {
  klasificirajProfilIzKonfiguracije,
  type SnimkaBotAnalitike,
} from '../bot/profili-bota.js';

const ShemaPotezRijec = z
  .object({
    rijec: z.string().min(1).max(50),
    turnToken: z.string().min(1).max(64).optional(),
    partijaId: z.string().uuid().optional(),
    requestId: z.string().uuid().optional(),
  })
  .strict();
const ShemaNeznam = z
  .object({
    turnToken: z.string().min(1).max(64).optional(),
    partijaId: z.string().uuid().optional(),
    requestId: z.string().uuid().optional(),
  })
  .strict()
  .optional();
const ShemaPartijaStanjeZahtjev = z
  .object({
    partijaId: z.string().uuid().optional(),
    requestId: z.string().uuid().optional(),
  })
  .strict()
  .optional();
const ShemaTreningNastavi = z.object({}).strict();
const ShemaPartijaSpreman = z.object({ partijaId: z.string().uuid() }).strict();
const ShemaReakcija = z.object({ poruka: z.enum(['pozdrav', 'sorry', 'dobro-odigrano', 'najjaci']) }).strict(); // ljudski picker; botovi smiju i micro-flavour kodove

const TRAJANJE_POTEZA_MS = konfiguracija.TRAJANJE_POTEZA_MS;
const PROZOR_ISTODOBNIH_PREKIDA_MS = 25;
// Jedno početno odbrojavanje u svim kontekstima. Test/CI postavlja 0 preko env-a.
const ODGODA_POCETKA_PARTIJE_MS = konfiguracija.ODGODA_POCETKA_PARTIJE_MS;
const CEKANJE_SPREMNOSTI_POCETKA_MS = MAX_CEKANJE_SPREMNOSTI_POCETKA_MS;
const ZADRZAVANJE_SOBE_NAKON_KRAJA_MS = 15_000; // reakcije rade dok igrači gledaju sažetak partije
const POCETNI_ODMAK_RETRYJA_REZULTATA_MS = 1_000;
const MAKSIMALNI_ODMAK_RETRYJA_REZULTATA_MS = 30_000;
const SOBA_PARTIJE = (partijaId: string) => `partija:${partijaId}`;

export interface SudionikPartije {
  igracId: string;
  vrsta: 'gost' | 'registriran' | 'admin';
  upravljac: 'covjek' | 'bot';
  nadimak: string;
  rang: string | null;
  avatarId: number;
  avatarConfig: import('zajednicko').AvatarConfigV1 | null;
  avatarRevision: number;
  sjedalo: number;
  razina: number;
  trenutniNiz: number;
  razinaVatre: 0 | 1 | 2 | 3;
  /** UI odabir pravilnika; izostanak = ka_zna pri upisu. */
  odabranaPravila?: PravilnikPartije;
}

export interface AktivneVezeIgraca {
  dohvatiSocket(igracId: string): KaladontSocket | undefined;
  jeAktivnaVeza(igracId: string, socketId: string): boolean;
}

export interface PostavkeMotoraPartije {
  sat?: Sat;
  timerOnemogucen?: boolean;
  trajanjePotezaMs?: number;
  trajanjeIzboraSustavaMs?: number;
  odgodaPocetkaPartijeMs?: number;
  /** Override Client Ready timeouta (Trening/Izazov); zadano MAX_CEKANJE_SPREMNOSTI_POCETKA_MS. */
  maxCekanjeSpremnostiPocetkaMs?: number;
  /**
   * Prekid pripreme Izazova prije objave odbrojavanja (timeout / napuštanje) —
   * CAS pokušaja u tehnicki_prekinuto radi čistog retryja.
   */
  naPrekidPripremeIzazova?: (partijaId: string, attemptIdHint?: string | null) => void | Promise<void>;
  tolerancijaPrekidaMs?: number;
  odgodaObradePrekidaMs?: number;
  zadrzavanjeSobeNakonKrajaMs?: number;
  maksimalnoAktivnihPartija?: number;
  provjeriDogadaj?: ProvjeriOgranicenjeDogadaja;
  zapisSocketHandlerGreske?: ZapisSocketHandlerGreske;
  naPartijaZavrsila?: (partijaId: string) => void;
  naPrivatnaPartijaZavrsila?: (kodSobe: string, partijaId: string, pobjednikId: string, rezultati: { igracId: string; bodovi: number }[]) => void;
  /** Poziva se pri svakoj promjeni poteza, otvaranju runde i kraju; koristi ga bot kontroler. */
  naPromjenuPoteza?: (dogadaj: DogadajPoteza) => void;
  /** Početak partije: bot kontroler zakazuje obvezne pozdrave (javna/privatna; trening/izazov bez početnih). */
  naPocetakPartijeZaBotove?: (partijaId: string, kontekst: KontekstPartije, botIds: readonly string[]) => void;
  /** Trening/Izazov: eksplicitni snapshot bot politike prije prvog poteza. */
  naKonfiguracijuBotovaPartije?: (partijaId: string, konfiguracija: import('../bot/konfiguracija-bota.js').KonfiguracijaBota) => void;
  /** Nakon eliminacije: bot kontroler zakazuje sorry / bravo poolove. */
  naEliminacijuZaBotove?: (
    partijaId: string,
    kontekst: KontekstPartije,
    zrtvaId: string,
    bodZaId: string | null,
    sudionici: readonly { igracId: string; upravljac: 'covjek' | 'bot' }[],
    eliminacijaId: string,
    razlog: string,
  ) => void;
  maksimalnoAktivnihTreninga?: number;
  /** Tutorial: aktualna snimka Pool 1 za vođenu priliku izbacivanja. */
  dohvatiPooloveBotova?: () => SnimkaPoolova;
  dohvatiRokoveNeaktivnostiTreninga?: () => { upozorenjeMs: number; zatvaranjeMs: number };
  /**
   * PR03 Izazov: sinkroni hookovi. Odbijeni potez može zatražiti stop prije sljedećeg zakazivanja.
   * Prihvaćeni potez ažurira činjenice (duge/rijetke/dokaz) izvan gamifikacije.
   */
  naIzazovOdbijenPotez?: (ulaz: {
    partijaId: string;
    igracId: string;
    kod: string;
  }) => { zaustavi: true; razlog: 'nevaljana_rijec' } | { zaustavi: false };
  naIzazovPrihvacenPotez?: (ulaz: {
    partijaId: string;
    igracId: string;
    rijecNormalizirana: string;
    brojGrafema: number;
    frekvencija: number | null | undefined;
    uspjesanDokaz: boolean;
  }) => { zaustavi: true; razlog: 'zavrsio_na_ka' } | { zaustavi: false } | void;
  naIzazovKraj?: (ulaz: {
    partijaId: string;
    pobjednikId: string | null;
    terminalHint?: 'nevaljana_rijec' | 'zavrsio_na_ka' | 'odustao' | 'prekid_veze' | null;
  }) => void | Promise<{
    settlement?: import('../izazovi/obracun.js').SettlementIzazova;
  } | void>;
  /** Snimka goalProgress za partija:stanje (voditelj). */
  dohvatiGoalProgressIzazova?: (partijaId: string) => import('zajednicko').GoalProgressIzazova | null;
  /** Opcionalni terminalni podaci za reconnect nakon CAS-a. */
  dohvatiTerminalIzazova?: (partijaId: string) => StanjePartije['izazovTerminal'];
}

interface PrekidUTijeku {
  timerHandle: SatHandle;
  istekMs: number;
  bioNaPotezu: boolean;
  napadacId: string | null;
}

interface StatistikaRijeciPartije {
  prihvaceniPotezi: number;
  ukupnoTrajanjePrihvaceniPoteziMs: number;
  otkljucaneRijeci: Map<string, { jakoDuga: boolean; jakoRijetka: boolean; dugaTier: number | null; rijetkaTier: number | null }>;
  najduziStreak: number;
  otkriveneJakoRijetkeGrupe: Set<string>;
  otkriveneSrednjeRijetkeGrupe: Set<string>;
  otkriveneRijetkeGrupe: Set<string>;
  upisaneDugeRijeci: number;
  upisaneSrednjeDugeRijeci: number;
  upisaneJakoDugeRijeci: number;
  /** Prihvaćeni oblici bilo kojeg tiera rijetkosti (za misije, ne grupe). */
  prihvaceneRijetkeRijeci: number;
  prihvaceneJakoRijetkeRijeci: number;
  dugeIRijetkeRijeci: number;
  /** Pravi pogrešni unosi koji lome niz. 0 je poznata nula, ne nepoznato. */
  pogresniUnosi: number;
  /** Jedinstveni normalizirani oblici koji su u ovom potezu bili i dugi i rijetki. */
  kvalificiraneDugeRijetkeRijeci: Set<string>;
  razlicitiPoceci: Set<string>;
  najduzaRijec: string | null;
  najduzaRijecGrafemi: number;
  /** Najkraće trajanje prihvaćenog poteza u ovoj partiji (ms). */
  najbrziPrihvaceniPotezMs: number | null;
  najrjedaRijec: string | null;
  najrjedaRijecFrekvencija: number | null;
  najrjedaTier: number | null;
  /** PR12 W22: uspješni dokazi ovog igrača u ovoj igri (memorijski brojač → MetrikeMisijaIgre). */
  uspjesniDokazi: number;
  /**
   * PR12 W23: obični kaladont → sljedeći uz ≥3 aktivna prije poteza i stvarnom žrtvom.
   * HINT: dokaz-kaladont ne prolazi obradiKaladontEfekt — ostaje 0.
   */
  kaladontSljedeciUzTriPlus: number;
}

interface MetapodatakOtkljucanjaKolekcije {
  odigraniOblik: string;
  duljina: TierDuljineIskustva | null;
  rijetkost: TierRijetkostiIskustva | null;
}

interface StanjeStola {
  partijaId: string;
  pocetakPartijeMs: number;
  mod: ModPartije;
  /** Izvršeni pravilnik stola. */
  pravila: PravilnikPartije;
  /** Zajednički javni Dvoboj; PR01 uvijek false. */
  spojeniDvoboj: boolean;
  kontekst: KontekstPartije;
  politika: PolitikaUcinkaPartije;
  /**
   * PR03: forsiran terminalni razlog Izazova (bez-pogreške / odustajanje / prekid veze).
   * Settlement ga čita pri zaključivanju.
   */
  izazovTerminalHint?: 'nevaljana_rijec' | 'zavrsio_na_ka' | 'odustao' | 'prekid_veze' | null;
  /** Odgođeni stop nakon prihvaćene riječi (ne-završi-na-ka) — forsaj nakon obrade poteza. */
  izazovPendingStopRazlog?: 'zavrsio_na_ka' | null;
  /** PR redesign: odvojeni rok čovjek/bot; samo kontekst izazov. */
  izazovTimerPolitika?: { covjekMs: number; botMs: number };
  /** Autoritativni metadata kampanje (refresh/reconnect). */
  izazovMeta?: import('zajednicko').IzazovPartijaMeta;
  /** Nepromjenjiva analitička snimka botova pri startu (sastav + profil + verzije). */
  analitikaBotSnimka: SnimkaBotovaPocetka;
  sudionici: SudionikPartije[]; // svi 4 ili 2, fiksni redoslijed po sjedalu
  aktivni: Set<string>;
  eliminirani: string[]; // redoslijed ispadanja - prvi ispali je na indeksu 0
  /**
   * Token aktualnog poteza.
   * // PR05: uz token ide eksplicitna faza (obican_potez | dokaz_nastavka | sustav_bira).
   * // PR05: pri rotaciji u dokaz_nastavka dodijeli svjež token (bot PR07 smije ponovno odigrati).
   */
  turnToken: string;
  /** Razriješeni redovni potezi po igraču. Isti token ne povećava broj dvaput. */
  brojacRedovnihPoteza: BrojacRedovnihPoteza;
  /** Monotona verzija kanonskog stanja (#142). */
  verzijaStanja: number;
  /** Ograničeni cache ACK ishoda po igraču (#142). */
  cacheIshodaNaredbi: CacheIshodaNaredbi;
  naPotezuId: string;
  napadacId: string | null; // autor zadnje prihvaćene riječi - dobiva bod ako netko ispadne; null dok sustav "drži" rijec
  trazenaSlova: string | null;
  zadnjaRijec: string | null; // zadnja izgovorena/dodijeljena riječ - za obrazloženje eliminacije mrtvim slovima
  zadnjaRijecIgracId: string | null;
  zadnjaRijecVrsta: 'rijec' | 'sustav_rijec' | null;
  /**
   * PR05: aktivni izazov dokaza; null izvan dokaz_nastavka.
   * // PR05: Ne znam != napusti — cekateljVecIspao false dok Bruno samo čeka.
   * // PR05: ne zvati spremiRaniPorazUBazi za Brunu dok je cekateljVecIspao=false.
   * // PR05→PR14: UI čita faza+dokaz iz partija:stanje / dokaz:zatrazen; lokalno ne sudi.
   */
  dokaz: {
    izazovId: string;
    izvornaRijec: string;
    trazenaSlova: string;
    autorId: string;
    cekateljId: string;
    razlogOtvaranja: RazlogOtvaranjaDokaza;
    cekateljVecIspao: boolean;
    pocetakMs: number;
  } | null;
  /** Izvor zadnje sustavske početne riječi; `nema_kandidata` kad odabir nije uspio. */
  zadnjiIzvorPocetne: IzvorPocetneRijeci | 'nema_kandidata' | null;
  /** Brojač sustavskih otvaranja u ovoj igri (za analitiku). */
  analitikaOtvaranjaRedni: number;
  /** Otvoreni prozor prva tri odgovora; null kad nema aktivnog mjerenja. */
  analitikaProzor: {
    redniBroj: number;
    brojOdgovora: number;
    odgovor1: string | null;
    odgovor2: string | null;
    odgovor3: string | null;
    sustavskaRijec: string | null;
    izvor: IzvorOtvaranjaAnalitike;
    status: StatusOtvaranjaAnalitike;
    dodijeljenoU: Date;
  } | null;
  iskoristeneGrupe: Set<string>; // potrošene leksemske grupe (RS-28/RS-29)
  potrosioGrupu: Map<string, string>; // grupa -> oblik koji ju je potrošio (za poruku odbijanja)
  brojOdigranih: number; // broj prihvaćenih riječi (uključivo sustavske) - za brojIskoristenih u payloadu
  runda: number;
  redniBroj: number;
  /** Tutorial pauza dok igrač čita objašnjenje. */
  tutorialPauza: TutorialPauzaRazlog | null;
  tutorialCestitkaOdradena: boolean;
  tutorialSamostalniDio: boolean;
  tutorialIspadanjeOdradena: boolean;
  tutorialPrilikaRijec: string | null;
  tutorialPrilikaOdradena: boolean;
  tutorialPrvaRijecMs: number | null;
  tutorialPomocIzbacilaBota: boolean | null;
  tutorialOdgodjenaRadnja: SljedecaRadnja | null;
  tutorialOdgodiZakljucak: boolean;
  /** Prvo ispadanje u tutorialu čeka Razumijem; žrtva ostaje u igri dok popup traje. */
  tutorialOdgodjenaEliminacija: {
    igracId: string;
    razlog: RazlogEliminacije;
    kontekstPrekida?: Pick<PrekidUTijeku, 'bioNaPotezu' | 'napadacId'>;
    opcije?: {
      uzrocnikId?: string | null;
      odgodiNastavakRadiDokaza?: boolean;
      preskociNastavak?: boolean;
      rijecZaNajopasnije?: string | null;
    };
  } | null;
  vrijemePocetkaPotezaMs: number;
  timerHandle: SatHandle | null;
  izborUToku: boolean; // true dok sustav bira rijec za otvaranje runde (RS: nitko ne moze igrati)
  izborHandle: SatHandle | null;
  istekIzboraIso: string | null;
  /** #188: tko će biti na potezu nakon otvaranja runde (null kad nema najave / izvan izbora). */
  sljedeciNaPotezuId: string | null;
  /** Trening/Izazov: Client Ready prije početnog odbrojavanja (#177). */
  fazaPocetka: FazaPocetkaPartije;
  /** Jednom true nakon objave autoritativnog pocetakIso — sprječava ponovni start. */
  pocetakOdbrojavanjaObjavljen: boolean;
  /**
   * false dok Izazov nije završio CAS + sesiju; Trening true odmah.
   * partija:spreman i ready-timeout tek kad je true.
   */
  clientReadyPrihvatljiv: boolean;
  spremanostHandle: SatHandle | null;
  /** Attempt za tehnički prekid prije/bez sesije voditelja. */
  izazovAttemptId: string | null;
  eliminacije: Eliminacija[];
  eliminacijeBrojac: Map<string, number>;
  zadnjiPotezi: Map<string, number[]>;
  zadnjeReakcije: Map<string, number>;
  razloziEliminacije: Map<string, RazlogEliminacije>;
  prekidiUTijeku: Map<string, PrekidUTijeku>;
  obradaPrekidaZakazana: boolean;
  /** Jedan stolni wakeup za preostale grace rokove nakon batch obrade. */
  obradaPrekidaRetryHandle: SatHandle | null;
  rezultatiKraja: Map<string, KrajPartije>;
  /** Autoritativni rok prikaza rezultata (prije async DB). */
  prikazRezultataOdIso: string | null;
  /** Privremeni plasmani za snimku / reconnect prije bogatog partija:kraj. */
  privremeniPlasmani: KrajPartije['plasmani'] | null;
  /**
   * Cache upisa kolekcije/XP/dostignuća riječi (trening/izazov) — sprječava dvostruki zbroj
   * pri retryju `pokreniSpremanjeRezultata` u istom procesu.
   */
  ishodGamifikacijeRijeci: Map<string, IshodGamifikacijeRijeci> | null;
  zavrsena: boolean;
  jePrivatna?: boolean;
  kodSobe?: string;
  trajanjePotezaSek?: number;
  dopusteneVrste?: ReadonlySet<VrstaRijeci>;
  postavkePrivatneSobe?: PostavkePrivatneSobe;
  grupeSNagradom: Map<string, Map<string, number | null>>;
  grupeZaDostignuca: Map<string, Set<string>>;
  pocetneKolekcijskeGrupe: Map<string, Set<string>>;
  noveGrupeSNagradom: Map<string, Map<string, number | null>>;
  /** Nova kolekcijska grupa → metapodatak odigranog oblika koji ju je otključao (first-wins). */
  noveGrupeKolekcije: Map<string, Map<string, MetapodatakOtkljucanjaKolekcije>>;
  streakovi: Map<string, number>;
  statistikeRijeci: Map<string, StatistikaRijeciPartije>;
  iskustvoPrije: Map<string, number>;
  stavkeIskustva: Map<string, StavkaIskustva[]>;
  napredakDostignuca: Map<string, DeltaNapretkaDostignuca>;
  napredakDostignucaPrije: Map<string, Record<string, number>>;
  najavljenaDostignuca: Map<string, Set<string>>;
  statusSpremanja: 'nije_zavrsena' | 'spremanje_rezultata' | 'rezultati_spremljeni';
  brojPokusajaSpremanja: number;
  retrySpremanjaHandle: SatHandle | null;
  zavrsnoSpremanje: (() => Promise<void>) | null;
  ponoviZavrsnoSpremanje: (() => void) | null;
  /** In-flight fire-and-forget upisi tijekom igre (čekaju se na kraju). */
  upisiPotezaUTijeku: Promise<void>[];
  /** Payloadi poteza; `uspio` omogućuje da završni tok retrya samo neuspjelo. */
  zapisiPotezaZaOsigurati: { zapis: ZapisPoteza; uspio: boolean }[];
  /** Činjenice posebne riječi; završni tok retrya samo `!uspio` (PR04). */
  zapisiUcinakaZaOsigurati: { zapis: ZapisUcinakPosebneRijeci; uspio: boolean }[];
  /** Uzročne riječi potvrđenih eliminacija; retry na kraju (i trening). */
  zapisiEliminacijaZaOsigurati: { zapis: ZapisEliminacijePoRijeci; uspio: boolean }[];
  /** Retryable upis početka partije; null ako politika ne zapisuje povijest. */
  osigurajPocetakPartije: (() => Promise<void>) | null;
  treningNeaktivnost: { upozorenjeIso: string; zatvaraIso: string; upozorenje: boolean } | null;
  treningRokovi: { upozorenjeMs: number; zatvaranjeMs: number } | null;
  treningGeneration: number;
  treningUpozorenjeHandle: SatHandle | null;
  treningZatvaranjeHandle: SatHandle | null;
}

export function stvoriUpraviteljPartija(
  io: KaladontIo,
  rjecnik: RjecnikSucelje,
  aktivneVeze: AktivneVezeIgraca,
  postavke: PostavkeMotoraPartije = {},
) {
  const sat = postavke.sat ?? stvoriStvarniSat();
  // Lokalno + staging QA (#100); produkcija odbija ONEMOGUCI_TIMER_POTEZA=true pri startu.
  const timerOnemogucen = postavke.timerOnemogucen ?? konfiguracija.ONEMOGUCI_TIMER_POTEZA === 'true';
  const trajanjePotezaMs = postavke.trajanjePotezaMs ?? TRAJANJE_POTEZA_MS;
  const tolerancijaPrekidaMs = postavke.tolerancijaPrekidaMs ?? konfiguracija.TOLERANCIJA_PREKIDA_MS;
  const odgodaObradePrekidaMs = postavke.odgodaObradePrekidaMs ?? 0;
  const zadrzavanjeSobeNakonKrajaMs = postavke.zadrzavanjeSobeNakonKrajaMs ?? ZADRZAVANJE_SOBE_NAKON_KRAJA_MS;
  const maksimalnoAktivnihPartija = postavke.maksimalnoAktivnihPartija ?? Number.POSITIVE_INFINITY;
  const maksimalnoAktivnihTreninga = postavke.maksimalnoAktivnihTreninga ?? Number.POSITIVE_INFINITY;
  const maxCekanjeSpremnostiPocetkaMs =
    postavke.maxCekanjeSpremnostiPocetkaMs ?? CEKANJE_SPREMNOSTI_POCETKA_MS;
  const provjeriDogadaj = postavke.provjeriDogadaj ?? (() => true);
  const zapisSocketHandlerGreske = postavke.zapisSocketHandlerGreske ?? ((greska) => console.error('Neobrađena pogreška u Socket.IO handleru:', greska));

  const partije = new Map<string, StanjeStola>();
  const partijaPoIgracu = new Map<string, string>(); // igracId -> partijaId
  let zaustavljanje = false;
  let brojIstekaBota = 0;
  let brojNamjernihIstekaBota = 0;
  const namjerniIsteciBotova = new Map<string, { igracId: string; turnToken: string }>();

  function oznaciNamjerniIstek(partijaId: string, igracId: string, turnToken: string): boolean {
    const stanje = partije.get(partijaId);
    if (!stanje || stanje.zavrsena || stanje.izborUToku || stanje.kontekst !== 'javna' || stanje.turnToken !== turnToken || stanje.naPotezuId !== igracId || !stanje.aktivni.has(igracId) || stanje.sudionici.find((sudionik) => sudionik.igracId === igracId)?.upravljac !== 'bot') return false;
    namjerniIsteciBotova.set(partijaId, { igracId, turnToken });
    return true;
  }

  /** PR05: kanonska faza iz živog stanja (za snimku, reconnect, botove). */
  function fazaStola(stanje: StanjeStola): FazaPoteza {
    if (stanje.zavrsena) return 'zavrsena';
    if (stanje.izborUToku) return 'sustav_bira';
    if (stanje.dokaz) return 'dokaz_nastavka';
    return 'obican_potez';
  }

  /** Izazov uvijek koristi stolni timer; ONEMOGUCI_TIMER_POTEZA ga ne gasi. */
  function timerOnemogucenZaStol(stanje: StanjeStola): boolean {
    if (stanje.kontekst === 'izazov') return false;
    return timerOnemogucen;
  }

  function aktivanIgracZaTimer(stanje: StanjeStola): string {
    return stanje.dokaz?.autorId ?? stanje.naPotezuId;
  }

  /** Efektivni rok aktivnog sudionika; za Izazov čovjek/bot mogu biti različiti. */
  function trajanjePotezaMsZaStol(stanje: StanjeStola, igracId?: string): number {
    if (stanje.kontekst === 'izazov' && stanje.izazovTimerPolitika) {
      const id = igracId ?? aktivanIgracZaTimer(stanje);
      const sud = stanje.sudionici.find((s) => s.igracId === id);
      if (sud?.upravljac === 'bot') return stanje.izazovTimerPolitika.botMs;
      return stanje.izazovTimerPolitika.covjekMs;
    }
    return stanje.trajanjePotezaSek !== undefined
      ? stanje.trajanjePotezaSek * 1000
      : trajanjePotezaMs;
  }

  function snimkaDokazaZaKlijenta(stanje: StanjeStola): StanjePartije['dokaz'] {
    if (!stanje.dokaz) return null;
    const d = stanje.dokaz;
    const trajanjeMs = trajanjePotezaMsZaStol(stanje);
    const istek =
      timerOnemogucenZaStol(stanje) || trajanjeMs <= 0
        ? null
        : new Date(d.pocetakMs + trajanjeMs).toISOString();
    return {
      izazovId: d.izazovId,
      izvornaRijec: d.izvornaRijec,
      trazenaSlova: d.trazenaSlova,
      autorId: d.autorId,
      cekateljId: d.cekateljId,
      razlogOtvaranja: d.razlogOtvaranja,
      cekateljVecIspao: d.cekateljVecIspao,
      pocetakIso: new Date(d.pocetakMs).toISOString(),
      istekPotezaIso: istek,
    };
  }

  function oznaciZavrsenRedovniPotez(stanje: StanjeStola, igracId: string): void {
    zabiljeziZavrsenRedovniPotez(stanje.brojacRedovnihPoteza, igracId, stanje.turnToken);
  }

  function snimkaPoteza(stanje: StanjeStola): import('./politika-ucinka.js').DogadajPoteza {
    const trajanjeMs = trajanjePotezaMsZaStol(stanje);
    const imaTimer = !timerOnemogucenZaStol(stanje) && trajanjeMs > 0 && !stanje.izborUToku && !stanje.zavrsena;
    return {
        partijaId: stanje.partijaId,
        kontekst: stanje.kontekst,
        zavrsena: stanje.zavrsena,
        izborUToku: stanje.izborUToku,
        // PR05→PR07: bot čita fazu/pravila; ne emitiraj ispadanje Brunе prije potvrde.
        faza: fazaStola(stanje),
        pravila: stanje.pravila,
        naPotezuId: stanje.zavrsena ? null : stanje.naPotezuId,
        turnToken: stanje.turnToken,
        trazenaSlova: stanje.trazenaSlova,
        zadnjaRijec: stanje.zadnjaRijec,
        zadnjaRijecIgracId: stanje.zadnjaRijecIgracId,
        zadnjaRijecVrsta: stanje.zadnjaRijecVrsta,
        profileIdBota: stanje.analitikaBotSnimka.profilBotova,
        istekPotezaMs: imaTimer ? stanje.vrijemePocetkaPotezaMs + trajanjeMs : null,
        pocetakPotezaMs: stanje.vrijemePocetkaPotezaMs,
        trajanjePotezaMs: trajanjeMs,
        iskoristeneGrupe: stanje.iskoristeneGrupe,
        dopusteneVrste: stanje.dopusteneVrste,
        zavrseniRedovniPoteziBota: zavrseniRedovniPotezi(stanje.brojacRedovnihPoteza, stanje.zavrsena ? null : stanje.naPotezuId),
        sudionici: stanje.sudionici.map((s) => ({ igracId: s.igracId, upravljac: s.upravljac, aktivan: stanje.aktivni.has(s.igracId) })),
        tutorialPrviKrug: stanje.kontekst === 'tutorial' && stanje.runda === 1 && stanje.brojOdigranih < 4,
        tutorialPauza: Boolean(stanje.tutorialPauza),
        brojOdigranihPoteza: stanje.brojOdigranih,
        dokaz: stanje.dokaz
          ? {
              autorId: stanje.dokaz.autorId,
              cekateljId: stanje.dokaz.cekateljId,
              cekateljVecIspao: stanje.dokaz.cekateljVecIspao,
            }
          : null,
      };
  }

  function objaviPromjenuPoteza(stanje: StanjeStola): void {
    if (!postavke.naPromjenuPoteza) return;
    try {
      postavke.naPromjenuPoteza(snimkaPoteza(stanje));
    } catch (greska) {
      console.error('Promatrač poteza bacio je pogrešku:', greska);
    }
  }

  function covjekTutoriala(stanje: StanjeStola): string | null {
    return stanje.sudionici.find((s) => s.upravljac === 'covjek')?.igracId ?? null;
  }

  function postaviTutorialPauzu(stanje: StanjeStola, razlog: TutorialPauzaRazlog): void {
    if (stanje.kontekst !== 'tutorial' || stanje.zavrsena) return;
    stanje.tutorialPauza = razlog;
    povecajVerzijuStanja(stanje);
    posaljiStanjeSvima(stanje);
    objaviPromjenuPoteza(stanje);
  }

  function mozdaPokreniTutorialPriliku(stanje: StanjeStola): void {
    if (stanje.kontekst !== 'tutorial' || stanje.zavrsena || stanje.tutorialPauza) return;
    if (!stanje.tutorialSamostalniDio || stanje.tutorialPrilikaOdradena || stanje.tutorialPrilikaRijec) return;
    if (stanje.izborUToku || stanje.brojOdigranih < 4) return;
    const covjekId = covjekTutoriala(stanje);
    if (!covjekId || stanje.naPotezuId !== covjekId || !stanje.trazenaSlova) return;
    const poolovi = postavke.dohvatiPooloveBotova?.();
    if (!poolovi) return;
    const rijec = nadjiTutorialPrilikuPool1({
      prefiks: stanje.trazenaSlova,
      kandidati: kandidatiPoola(poolovi, stanje.trazenaSlova, 'pool_1'),
      iskoristeneGrupe: stanje.iskoristeneGrupe,
      dopusteneVrste: stanje.dopusteneVrste,
      rjecnik,
    });
    if (!rijec) return;
    stanje.tutorialPrilikaRijec = rijec;
    postaviTutorialPauzu(stanje, 'prilika');
  }

  function izvrsiNastavakEliminacije(stanje: StanjeStola, odluka: SljedecaRadnja): void {
    if (odluka.vrsta === 'zakljuci') {
      zakljuciPartiju(stanje);
      return;
    }
    if (odluka.vrsta === 'preskociSjedalo') {
      const sljedeci = sljedeciAktivni(stanje, odluka.sljedeciId);
      if (sljedeci) {
        stanje.naPotezuId = sljedeci;
        noviTurnToken(stanje);
        if (stanje.izborUToku && stanje.aktivni.size >= 2) {
          stanje.sljedeciNaPotezuId = sljedeci;
        }
        if (!stanje.izborUToku) postaviTimer(stanje);
        posaljiStanjeSvima(stanje);
        objaviPromjenuPoteza(stanje);
        mozdaPokreniTutorialPriliku(stanje);
      }
      return;
    }
    if (odluka.vrsta === 'nista') {
      if (stanje.izborUToku) posaljiStanjeSvima(stanje);
      return;
    }
    if (stanje.timerHandle) {
      sat.otkazi(stanje.timerHandle);
      stanje.timerHandle = null;
    }
    zapocniIzborRijeciSustava(stanje, odluka.sidroId);
  }

  function nastaviTutorialNakonPauze(stanje: StanjeStola): void {
    if (stanje.kontekst !== 'tutorial' || !stanje.tutorialPauza || stanje.zavrsena) return;
    const razlog = stanje.tutorialPauza;
    stanje.tutorialPauza = null;
    if (razlog === 'cestitka') {
      stanje.tutorialCestitkaOdradena = true;
      stanje.tutorialSamostalniDio = true;
    }
    // Ispadanje se izvršava tek nakon Razumijem, da unos do tada drži odigranu riječ.
    if (stanje.tutorialOdgodjenaEliminacija) {
      if (razlog === 'cestitka') {
        postaviTutorialPauzu(stanje, 'ispadanje');
        return;
      }
      if (razlog === 'ispadanje') {
        const odgodjenaElim = stanje.tutorialOdgodjenaEliminacija;
        stanje.tutorialOdgodjenaEliminacija = null;
        stanje.tutorialIspadanjeOdradena = true;
        // Klijent mora odmah saznati da je pauza gotova; inače popup ostaje do nove runde.
        povecajVerzijuStanja(stanje);
        posaljiStanjeSvima(stanje);
        primijeniPotvrdjenuEliminaciju(
          stanje,
          odgodjenaElim.igracId,
          odgodjenaElim.razlog,
          odgodjenaElim.kontekstPrekida,
          odgodjenaElim.opcije,
        );
        return;
      }
    }
    if (razlog === 'ispadanje') stanje.tutorialIspadanjeOdradena = true;

    const odgodjena = stanje.tutorialOdgodjenaRadnja;
    const odgodiZakljucak = stanje.tutorialOdgodiZakljucak;
    stanje.tutorialOdgodjenaRadnja = null;
    stanje.tutorialOdgodiZakljucak = false;

    if (razlog === 'cestitka' && (odgodjena || odgodiZakljucak) && !stanje.tutorialIspadanjeOdradena) {
      stanje.tutorialOdgodjenaRadnja = odgodjena;
      stanje.tutorialOdgodiZakljucak = odgodiZakljucak;
      postaviTutorialPauzu(stanje, 'ispadanje');
      return;
    }

    povecajVerzijuStanja(stanje);
    posaljiStanjeSvima(stanje);
    if (odgodiZakljucak) {
      zakljuciPartiju(stanje);
      return;
    }
    if (odgodjena) {
      izvrsiNastavakEliminacije(stanje, odgodjena);
      return;
    }
    objaviPromjenuPoteza(stanje);
    mozdaPokreniTutorialPriliku(stanje);
  }

  function tutorialZakljucajPotez(
    stanje: StanjeStola,
    rijec: string | null,
    igracId?: string,
  ): RezultatNaredbe | null {
    if (stanje.kontekst !== 'tutorial') return null;
    if (stanje.tutorialPauza) {
      return { ishod: 'odbijen', kod: 'TUTORIAL_PAUZA', poruka: PORUKE.tutorialPauza };
    }
    if (
      rijec === null
      && igracId
      && igracId === covjekTutoriala(stanje)
      && (stanje.statistikeRijeci.get(igracId)?.prihvaceniPotezi ?? 0) === 0
    ) {
      return {
        ishod: 'odbijen',
        kod: 'TUTORIAL_PRVI_POTEZ',
        poruka: PORUKE.tutorialPredajaPrviPotez,
      };
    }
    if (stanje.tutorialPrilikaRijec && !stanje.tutorialPrilikaOdradena) {
      const ponudjena = stanje.tutorialPrilikaRijec;
      if (rijec === null || rijec.normalize('NFC').trim().toLowerCase() !== ponudjena) {
        return {
          ishod: 'odbijen',
          kod: 'TUTORIAL_PRILIKA',
          poruka: PORUKE.tutorialPrilikaDrugaRijec(ponudjena),
        };
      }
    }
    return null;
  }

  function brojAktivnihTreninga(): number {
    let broj = 0;
    for (const stanje of partije.values()) if ((stanje.kontekst === 'trening' || stanje.kontekst === 'tutorial') && !stanje.zavrsena) broj += 1;
    return broj;
  }

  function prekiniZbogGreskeBota(partijaId: string, igracId: string, turnToken: string): void {
    const stanje = partije.get(partijaId);
    if (!stanje || stanje.zavrsena || stanje.izborUToku || stanje.turnToken !== turnToken || stanje.naPotezuId !== igracId || !stanje.aktivni.has(igracId) || stanje.sudionici.find((sudionik) => sudionik.igracId === igracId)?.upravljac !== 'bot') return;
    ponistiStol(stanje, 'Igra je prekinuta zbog tehničke pogreške. Pobjeda i rezultat nisu dodijeljeni.');
  }

  function prekiniPrazanPocetak(stanje: StanjeStola, odlaziIgracId?: string): boolean {
    if (stanje.zavrsena || stanje.runda !== 0 || stanje.kontekst !== 'javna' || !stanje.sudionici.some((sudionik) => sudionik.upravljac === 'bot')) return false;
    const imaCovjeka = stanje.sudionici.some((sudionik) => sudionik.upravljac === 'covjek' && sudionik.igracId !== odlaziIgracId && stanje.aktivni.has(sudionik.igracId) && aktivneVeze.dohvatiSocket(sudionik.igracId)?.connected);
    if (imaCovjeka) return false;
    ponistiStol(stanje, 'Igra nije započela jer su svi igrači izašli. Rezultat nije dodijeljen.');
    return true;
  }

  function zabiljeziAnalitikuPocetka(stanje: StanjeStola): void {
    zabiljeziPocetakIgre({
      igraId: stanje.partijaId,
      kontekst: stanje.kontekst,
      mod: stanje.mod,
      pravila: stanje.pravila,
      pocetakU: new Date(stanje.pocetakPartijeMs),
      botovi: stanje.analitikaBotSnimka,
      sudionici: stanje.sudionici
        .filter((s) => s.upravljac === 'covjek')
        .map((s) => ({
          igracId: s.igracId,
          vrstaRacunaNaPocetku: mapirajVrstuRacuna(s.vrsta),
        })),
    });
    const ljudi = stanje.sudionici.filter((s) => s.upravljac === 'covjek');
    if (stanje.kontekst === 'tutorial') {
      const covjek = ljudi[0];
      if (covjek) {
        zabiljeziPocetakTutoriala({
          partijaId: stanje.partijaId,
          igracId: covjek.igracId,
          gost: covjek.vrsta === 'gost',
          zapocetoU: new Date(stanje.pocetakPartijeMs),
        });
      }
    } else if (
      stanje.kontekst === 'javna'
      || stanje.kontekst === 'privatna'
      || stanje.kontekst === 'trening'
      || stanje.kontekst === 'izazov'
    ) {
      for (const covjek of ljudi) {
        zabiljeziPrvuStvarnuIgruAnalitike({
          igracId: covjek.igracId,
          kontekst: stanje.kontekst,
          pocetakU: new Date(stanje.pocetakPartijeMs),
        });
      }
    }
  }

  function zabiljeziAnalitikuKrajaTutoriala(
    stanje: StanjeStola,
    ishod: 'win' | 'loss' | 'surrender' | 'abandoned',
  ): void {
    if (stanje.kontekst !== 'tutorial') return;
    const covjekId = covjekTutoriala(stanje);
    if (!covjekId) return;
    const statistika = stanje.statistikeRijeci.get(covjekId);
    const botoviIspali = stanje.sudionici.filter((s) =>
      s.upravljac === 'bot' && stanje.eliminirani.includes(s.igracId),
    ).length;
    const prvaRijecSec = stanje.tutorialPrvaRijecMs == null
      ? null
      : Math.max(0, Math.round((stanje.tutorialPrvaRijecMs - stanje.pocetakPartijeMs) / 1000));
    zabiljeziKrajTutoriala({
      partijaId: stanje.partijaId,
      zavrsenoU: new Date(sat.sada()),
      ishod,
      trajanjeSec: Math.max(0, Math.round((sat.sada() - stanje.pocetakPartijeMs) / 1000)),
      poteziIgraca: statistika?.prihvaceniPotezi ?? 0,
      ukupnoPoteza: stanje.brojOdigranih,
      botoviIspali,
      nevaljaniPokusaji: statistika?.pogresniUnosi ?? 0,
      prvaRijecSec,
      pomocKoristena: stanje.tutorialPrilikaOdradena,
      pomocIzbacilaBota: stanje.tutorialPrilikaOdradena ? Boolean(stanje.tutorialPomocIzbacilaBota) : null,
    });
  }

  function sazetakBotAnalitikeKraja(
    stanje: StanjeStola,
    ishod: 'zavrsena' | 'prekinuta' | 'nepotpuno',
  ) {
    // Samo razloziEliminacije — ne stanje.eliminirani (fiktivni plasmani / terminal izazova).
    return sazetakBotAnalitikeIzStanja({
      ishod,
      analitikaBotSnimka: stanje.analitikaBotSnimka,
      aktivni: stanje.aktivni,
      sudionici: stanje.sudionici,
      razloziEliminacije: stanje.razloziEliminacije,
    });
  }

  function metaKrajaAnalitike(
    stanje: StanjeStola,
    ishod: 'zavrsena' | 'prekinuta' | 'nepotpuno' = 'prekinuta',
  ) {
    return {
      kontekst: stanje.kontekst,
      mod: stanje.mod,
      pravila: stanje.pravila,
      pocetakU: new Date(stanje.pocetakPartijeMs),
      ...sazetakBotAnalitikeKraja(stanje, ishod),
    };
  }

  function zatvoriAnalitikaProzorNepotpuno(stanje: StanjeStola): void {
    const prozor = stanje.analitikaProzor;
    if (!prozor || prozor.status !== 'otvoren') return;
    syncAnalitikaProzor(stanje, { status: 'nepotpuno', zatvorenoU: new Date(sat.sada()) });
    stanje.analitikaProzor = null;
  }

  function ponistiStol(stanje: StanjeStola, poruka: string): void {
    if (stanje.zavrsena) return;
    const partijaId = stanje.partijaId;
    stanje.zavrsena = true;
    zatvoriAnalitikaProzorNepotpuno(stanje);
    zabiljeziKrajIgre(partijaId, new Date(sat.sada()), 'prekinuta', metaKrajaAnalitike(stanje, 'prekinuta'));
    zabiljeziAnalitikuKrajaTutoriala(stanje, 'abandoned');
    namjerniIsteciBotova.delete(partijaId);
    if (stanje.timerHandle) sat.otkazi(stanje.timerHandle);
    if (stanje.izborHandle) sat.otkazi(stanje.izborHandle);
    if (stanje.spremanostHandle) {
      sat.otkazi(stanje.spremanostHandle);
      stanje.spremanostHandle = null;
    }
    if (stanje.treningUpozorenjeHandle) sat.otkazi(stanje.treningUpozorenjeHandle);
    if (stanje.treningZatvaranjeHandle) sat.otkazi(stanje.treningZatvaranjeHandle);
    otkaziSveTimerePrekida(stanje);
    objaviPromjenuPoteza(stanje);
    const dovrsi = () => {
      for (const sudionik of stanje.sudionici) {
        if (partijaPoIgracu.get(sudionik.igracId) === partijaId) partijaPoIgracu.delete(sudionik.igracId);
      }
      partije.delete(partijaId);
      postavke.naPartijaZavrsila?.(partijaId);
    };
    if (stanje.politika.zapisujePovijest) {
      pokreniSpremanjeRezultata(stanje, async () => { await ponistiPartijeUTijekuUBazi([partijaId]); }, dovrsi);
    } else {
      stanje.statusSpremanja = 'rezultati_spremljeni';
      dovrsi();
    }
    for (const sudionik of stanje.sudionici) {
      const socket = aktivneVeze.dohvatiSocket(sudionik.igracId);
      socket?.emit('partija:ponistena', { partijaId, poruka });
      socket?.leave(SOBA_PARTIJE(partijaId));
    }
  }

  function zakaziNeaktivnostTreninga(stanje: StanjeStola, aktivnostMs = sat.sada()): void {
    if (stanje.treningUpozorenjeHandle) sat.otkazi(stanje.treningUpozorenjeHandle);
    if (stanje.treningZatvaranjeHandle) sat.otkazi(stanje.treningZatvaranjeHandle);
    if ((stanje.kontekst !== 'trening' && stanje.kontekst !== 'tutorial') || stanje.zavrsena) return;
    const rokovi = stanje.treningRokovi ??= structuredClone(postavke.dohvatiRokoveNeaktivnostiTreninga?.() ?? ZADANI_ROKOVI_NEAKTIVNOSTI_TRENINGA);
    const generacija = ++stanje.treningGeneration;
    const rok = izracunajRokoveNeaktivnostiTreninga(aktivnostMs, rokovi);
    const upozorenjeMs = rok.upozorenjeMs;
    const zatvaraMs = rok.zatvaranjeMs;
    stanje.treningNeaktivnost = { upozorenjeIso: new Date(upozorenjeMs).toISOString(), zatvaraIso: new Date(zatvaraMs).toISOString(), upozorenje: false };
    const igrac = stanje.sudionici.find((sudionik) => sudionik.upravljac === 'covjek');
    stanje.treningUpozorenjeHandle = sat.zakazi(() => {
      if (stanje.zavrsena || stanje.treningGeneration !== generacija || !stanje.treningNeaktivnost || stanjeNeaktivnostiTreninga(aktivnostMs, sat.sada(), rokovi) !== 'upozorenje') return;
      stanje.treningNeaktivnost.upozorenje = true;
      if (igrac) aktivneVeze.dohvatiSocket(igrac.igracId)?.emit('trening:neaktivnost', { partijaId: stanje.partijaId, ...stanje.treningNeaktivnost });
    }, Math.max(0, upozorenjeMs - sat.sada()));
    stanje.treningUpozorenjeHandle.unref();
    const zatvoriAkoIsteko = () => {
      if (stanje.zavrsena || stanje.treningGeneration !== generacija || stanjeNeaktivnostiTreninga(aktivnostMs, sat.sada(), rokovi) !== 'isteklo') return;
      ponistiStol(stanje, stanje.kontekst === 'tutorial'
        ? 'Tutorial je zatvoren nakon pet minuta neaktivnosti.'
        : 'Trening je zatvoren nakon pet minuta neaktivnosti.');
    };
    stanje.treningZatvaranjeHandle = sat.zakazi(zatvoriAkoIsteko, Math.max(0, zatvaraMs - sat.sada()));
    stanje.treningZatvaranjeHandle.unref();
    if (igrac) aktivneVeze.dohvatiSocket(igrac.igracId)?.emit('trening:neaktivnost', { partijaId: stanje.partijaId, ...stanje.treningNeaktivnost });
  }

  async function ucitajOtkljucaneGrupe(igraci: readonly SudionikPartije[]): Promise<Map<string, Map<string, number | null>>> {
    const igracIds = igraci.map((igrac) => igrac.igracId);
    const retci = igracIds.length === 0
      ? []
      : await baza.select({ igracId: otkljucaneGrupeIgraca.igracId, grupa: otkljucaneGrupeIgraca.grupa, tier: otkljucaneGrupeIgraca.tier })
        .from(otkljucaneGrupeIgraca)
        .where(inArray(otkljucaneGrupeIgraca.igracId, igracIds));
    const rezultat = new Map(igracIds.map((igracId) => [igracId, new Map<string, number | null>()]));
    for (const redak of retci) rezultat.get(redak.igracId)?.set(redak.grupa, redak.tier);
    return rezultat;
  }

  async function ucitajGrupeZaDostignuca(igraciPartije: readonly SudionikPartije[]): Promise<Map<string, Set<string>>> {
    const igracIds = igraciPartije.filter((igrac) => primaProfilnuGamifikacijuUIgri(igrac)).map((igrac) => igrac.igracId);
    const retci = igracIds.length ? await baza.select({ igracId: otkljucaneGrupeIgraca.igracId, grupa: otkljucaneGrupeIgraca.grupa })
      .from(otkljucaneGrupeIgraca)
      .where(and(inArray(otkljucaneGrupeIgraca.igracId, igracIds), eq(otkljucaneGrupeIgraca.zaDostignuca, true))) : [];
    const rezultat = new Map(igraciPartije.map((igrac) => [igrac.igracId, new Set<string>()]));
    for (const redak of retci) rezultat.get(redak.igracId)?.add(redak.grupa);
    return rezultat;
  }

  async function ucitajOtkljucaneOblike(igraciPartije: readonly SudionikPartije[]): Promise<Map<string, { rijec: string; jakoDuga: boolean; jakoRijetka: boolean; dugaTier: number | null; rijetkaTier: number | null }[]>> {
    const igracIds = igraciPartije.map((igrac) => igrac.igracId);
    const retci = igracIds.length === 0 ? [] : await baza.select({
      igracId: otkljucaneRijeciIgraca.igracId,
      rijec: otkljucaneRijeciIgraca.rijec,
      jakoDuga: otkljucaneRijeciIgraca.jakoDuga,
      jakoRijetka: otkljucaneRijeciIgraca.jakoRijetka,
      dugaTier: otkljucaneRijeciIgraca.dugaTier,
      rijetkaTier: otkljucaneRijeciIgraca.rijetkaTier,
    }).from(otkljucaneRijeciIgraca).where(inArray(otkljucaneRijeciIgraca.igracId, igracIds));
    const rezultat = new Map(igracIds.map((igracId) => [igracId, [] as { rijec: string; jakoDuga: boolean; jakoRijetka: boolean; dugaTier: number | null; rijetkaTier: number | null }[]]));
    for (const redak of retci) rezultat.get(redak.igracId)?.push(redak);
    return rezultat;
  }

  async function ucitajIskustvo(igraciPartije: readonly SudionikPartije[]): Promise<Map<string, number>> {
    const igracIds = igraciPartije.map((igrac) => igrac.igracId);
    const retci = igracIds.length === 0 ? [] : await baza
      .select({ id: igraci.id, iskustvoUkupno: igraci.iskustvoUkupno })
      .from(igraci)
      .where(inArray(igraci.id, igracIds));
    return new Map(retci.map((igrac) => [igrac.id, igrac.iskustvoUkupno]));
  }

  async function ucitajNapredakDostignuca(igraciPartije: readonly SudionikPartije[]): Promise<Map<string, Record<string, number>>> {
    const igracIds = igraciPartije.filter((igrac) => primaProfilnuGamifikacijuUIgri(igrac)).map((igrac) => igrac.igracId);
    const retci = igracIds.length === 0 ? [] : await baza
      .select()
      .from(napredakDostignucaIgraca)
      .where(inArray(napredakDostignucaIgraca.igracId, igracIds));
    const rezultat = new Map(igraciPartije.map((igrac) => [igrac.igracId, {} as Record<string, number>]));
    for (const redak of retci) {
      rezultat.set(redak.igracId, {
        valjaniPoteziUkupno: redak.valjaniPoteziUkupno,
        rijetkeLeksemskeGrupe: redak.rijetkeLeksemskeGrupe,
        dugeRijeci: redak.dugeRijeci,
        najduziStreak: redak.najduziStreak,
        kaladontIzvedbe: redak.kaladontIzvedbe,
        kaladontZrtve: redak.kaladontZrtve,
        izazvaneEliminacije: redak.izazvaneEliminacije,
        mrtvaSlovaEliminacije: redak.mrtvaSlovaEliminacije,
        javnePobjede: redak.javnePobjede,
        treningPobjede: redak.treningPobjede,
        povratneInformacije: redak.povratneInformacije,
        pohvaleNizUkupno: redak.pohvaleNizUkupno,
        pohvaleXpUkupno: redak.pohvaleXpUkupno,
      });
    }
    return rezultat;
  }

  function dodajStavkuIskustva(stanje: StanjeStola, igracId: string, stavka: StavkaIskustva): void {
    if (!stanje.politika.dajeNapredak) return;
    const postojece = stanje.stavkeIskustva.get(igracId) ?? [];
    const kljuc = kljucStavkeIskustva(stavka);
    const ista = postojece.find((postojeca) => kljucStavkeIskustva(postojeca) === kljuc);
    if (ista) {
      ista.kolicina += stavka.kolicina;
      ista.iskustvo += stavka.iskustvo;
    } else {
      postojece.push({ ...stavka });
    }
    stanje.stavkeIskustva.set(igracId, postojece);
  }

  /** #194: zasebni XP za pobjedu protiv botova (Trening/Izazov); ne množi se izazovnim multiplikatorom. */
  function dodajXpPobjedeProtivBotova(stanje: StanjeStola, pobjednikId: string): void {
    if (stanje.kontekst !== 'trening' && stanje.kontekst !== 'izazov') return;
    const pobjednik = stanje.sudionici.find((s) => s.igracId === pobjednikId);
    if (!pobjednik || pobjednik.upravljac !== 'covjek') return;
    const profil = stanje.analitikaBotSnimka.profilBotova;
    if (!jePoznatiProfilBota(profil)) return;
    const brojBotova = stanje.analitikaBotSnimka.brojBotova;
    const xp = iskustvoPobjedeProtivBotova(profil, brojBotova);
    if (xp <= 0) return;
    const postojece = stanje.stavkeIskustva.get(pobjednikId) ?? [];
    if (postojece.some((s) => s.vrsta === 'pobjeda_protiv_botova')) return;
    dodajStavkuIskustva(stanje, pobjednikId, {
      vrsta: 'pobjeda_protiv_botova',
      naziv: nazivStavkePobjedeProtivBotova(profil, brojBotova),
      kolicina: 1,
      poStavci: null,
      iskustvo: xp,
    });
  }

  function dodajNapredakDostignuca(stanje: StanjeStola, igracId: string, napredak: DeltaNapretkaDostignuca): void {
    if (!stanje.politika.dajeDostignucaIKolekcije) return;
    const sudionik = stanje.sudionici.find((s) => s.igracId === igracId);
    if (!sudionik || !primaProfilnuGamifikacijuUIgri(sudionik)) return;
    const postojeci = stanje.napredakDostignuca.get(igracId) ?? {};
    for (const [kljuc, vrijednost] of Object.entries(napredak) as [keyof DeltaNapretkaDostignuca, number | undefined][]) {
      if (vrijednost === undefined) continue;
      if (kljuc === 'najduziStreak') {
        postojeci[kljuc] = Math.max(postojeci[kljuc] ?? 0, vrijednost);
      } else {
        postojeci[kljuc] = (postojeci[kljuc] ?? 0) + vrijednost;
      }
    }
    stanje.napredakDostignuca.set(igracId, postojeci);
    najaviNovaDostignuca(stanje, igracId);
  }

  function najaviNovaDostignuca(stanje: StanjeStola, igracId: string): void {
    if (!stanje.politika.dajeDostignucaIKolekcije) return;
    const sudionikNajave = stanje.sudionici.find((s) => s.igracId === igracId);
    if (!sudionikNajave || !primaProfilnuGamifikacijuUIgri(sudionikNajave)) return;
    const prije = stanje.napredakDostignucaPrije.get(igracId) ?? {};
    const delta = stanje.napredakDostignuca.get(igracId) ?? {};
    const razinaIskustva = stanje.sudionici.find((s) => s.igracId === igracId)?.razina ?? 0;
    const vecNajavljena = stanje.najavljenaDostignuca.get(igracId) ?? new Set<string>();
    // Ne-javni konteksti (privatna/trening/izazov) dijele filter vrijediUPrivatnoj.
    const nova = izracunajNovaDostignuca(prije, delta, razinaIskustva, stanje.kontekst !== 'javna')
      .filter((dostignuce) => !vecNajavljena.has(`${dostignuce.id}:${dostignuce.novaRazina}`));
    if (nova.length === 0) return;
    for (const dostignuce of nova) vecNajavljena.add(`${dostignuce.id}:${dostignuce.novaRazina}`);
    stanje.najavljenaDostignuca.set(igracId, vecNajavljena);
    aktivneVeze.dohvatiSocket(igracId)?.emit('dostignuce:otkljucano', {
      partijaId: stanje.partijaId,
      dostignuca: nova.map((dostignuce) => ({
        id: dostignuce.id,
        naziv: DEFINICIJE_DOSTIGNUCA.find((definicija) => definicija.id === dostignuce.id)?.naziv ?? dostignuce.id,
        novaRazina: dostignuce.novaRazina,
        maksimalnaRazina: dostignuce.maksimalnaRazina,
      })),
    });
  }

  function nadimak(stanje: StanjeStola, igracId: string): string {
    return stanje.sudionici.find((s) => s.igracId === igracId)?.nadimak ?? '???';
  }

  /** Idempotentan upis kolekcije/XP riječi unutar retryja završnog spremanja. */
  async function osigurajGamifikacijuRijeci(
    stanje: StanjeStola,
    izvorTip: 'trening' | 'izazov',
    zavrsenoU: Date,
  ): Promise<Map<string, IshodGamifikacijeRijeci>> {
    if (stanje.ishodGamifikacijeRijeci) return stanje.ishodGamifikacijeRijeci;
    if (!(stanje.politika.dajeDostignucaIKolekcije || stanje.politika.dajeNapredak)) {
      stanje.ishodGamifikacijeRijeci = new Map();
      return stanje.ishodGamifikacijeRijeci;
    }
    const ishod = await upisiKolekcijuIDostignucaRijeci({
      partijaId: stanje.partijaId,
      izvorTip,
      zavrsenoU,
      sudionici: stanje.sudionici
        .filter((s) => s.upravljac === 'covjek')
        .map((s) => ({
          igracId: s.igracId,
          statistika: (() => {
            const st = stanje.statistikeRijeci.get(s.igracId);
            return st ? zapisStatistikeZaStol(stanje, s.igracId, st) : undefined;
          })(),
          napredak: stanje.napredakDostignuca.get(s.igracId),
          stavkeIskustva: stanje.stavkeIskustva.get(s.igracId),
          iskustvoPrije: stanje.iskustvoPrije.get(s.igracId),
        })),
    });
    stanje.ishodGamifikacijeRijeci = ishod;
    return ishod;
  }

  function kolekcijaZaKraj(stanje: StanjeStola, igracId: string): NonNullable<KrajPartije['kolekcija']> {
    const pocetniKljuc = stanje.pocetneKolekcijskeGrupe.get(igracId) ?? new Set<string>();
    const trenutneGrupe = stanje.grupeSNagradom.get(igracId) ?? new Map<string, number | null>();
    const noveGrupe = stanje.noveGrupeKolekcije.get(igracId) ?? new Map<string, MetapodatakOtkljucanjaKolekcije>();
    const trenutniKljuc = new Set([...trenutneGrupe.keys()].map(kolekcijskiKljucGrupe));
    const novePoVrsti = new Map<string, Set<string>>();
    const noveRijeciPoVrsti = new Map<string, Set<string>>();
    const ulaziOznaka: { grupa: string; odigraniOblik: string; duljina: TierDuljineIskustva | null; rijetkost: TierRijetkostiIskustva | null }[] = [];
    for (const [grupa, meta] of noveGrupe) {
      const kljuc = kolekcijskiKljucGrupe(grupa);
      if (pocetniKljuc.has(kljuc)) continue;
      const vrsta = kljuc.split(':')[0] ?? 'ostalo';
      const kljucevi = novePoVrsti.get(vrsta) ?? new Set<string>();
      kljucevi.add(kljuc);
      novePoVrsti.set(vrsta, kljucevi);
      const rijeci = noveRijeciPoVrsti.get(vrsta) ?? new Set<string>();
      rijeci.add(osnovnaRijecIzGrupe(grupa));
      noveRijeciPoVrsti.set(vrsta, rijeci);
      ulaziOznaka.push({
        grupa,
        odigraniOblik: meta.odigraniOblik,
        duljina: meta.duljina,
        rijetkost: meta.rijetkost,
      });
    }
    const ukupnoOtkljucano = trenutniKljuc.size;
    const trenutna = kolekcionarskaRazina(ukupnoOtkljucano);
    const sljedeci = PRAGOVI_KOLEKCIONARSKE_RAZINE.find((prag) => prag.prag > ukupnoOtkljucano) ?? null;
    const dodaneKategorije = [...novePoVrsti.entries()]
      .filter(([vrsta]) => vrsta !== 'pridjev' && vrsta !== 'prilog')
      .map(([vrsta, kljucevi]) => ({ vrsta, broj: kljucevi.size, rijeci: [...(noveRijeciPoVrsti.get(vrsta) ?? [])].sort((a, b) => a.localeCompare(b, 'hr')) }))
      .concat([{ vrsta: 'pridjev_prilog', broj: (novePoVrsti.get('pridjev')?.size ?? 0) + (novePoVrsti.get('prilog')?.size ?? 0), rijeci: [...new Set([...(noveRijeciPoVrsti.get('pridjev') ?? []), ...(noveRijeciPoVrsti.get('prilog') ?? [])])].sort((a, b) => a.localeCompare(b, 'hr')) }])
      .filter((stavka) => stavka.broj > 0) as NonNullable<KrajPartije['kolekcija']>['dodaneKategorije'];
    const oznakeNovihRijeci = projektirajOznakeNovihRijeci(ulaziOznaka);
    return {
      dodaneKategorije,
      oznakeNovihRijeci: oznakeNovihRijeci.length > 0 ? oznakeNovihRijeci : undefined,
      ukupnoOtkljucano,
      ukupnoDostupno: rjecnik.brojKolekcijskihGrupa?.() ?? ukupnoOtkljucano,
      trenutnaRazina: trenutna.naziv,
      sljedecaRazina: sljedeci?.naziv ?? null,
      doSljedece: sljedeci ? sljedeci.prag - ukupnoOtkljucano : null,
    };
  }

  function novaStatistikaRijeci(): StatistikaRijeciPartije {
    return {
      prihvaceniPotezi: 0,
      ukupnoTrajanjePrihvaceniPoteziMs: 0,
        otkljucaneRijeci: new Map<string, { jakoDuga: boolean; jakoRijetka: boolean; dugaTier: number | null; rijetkaTier: number | null }>(),
      najduziStreak: 0,
      otkriveneJakoRijetkeGrupe: new Set(),
      otkriveneSrednjeRijetkeGrupe: new Set(),
      otkriveneRijetkeGrupe: new Set(),
      upisaneDugeRijeci: 0,
      upisaneSrednjeDugeRijeci: 0,
      upisaneJakoDugeRijeci: 0,
      prihvaceneRijetkeRijeci: 0,
      prihvaceneJakoRijetkeRijeci: 0,
      dugeIRijetkeRijeci: 0,
      pogresniUnosi: 0,
      kvalificiraneDugeRijetkeRijeci: new Set(),
      razlicitiPoceci: new Set(),
      najduzaRijec: null,
      najduzaRijecGrafemi: 0,
      najbrziPrihvaceniPotezMs: null,
      najrjedaRijec: null,
      najrjedaRijecFrekvencija: null,
      najrjedaTier: null,
      uspjesniDokazi: 0,
      kaladontSljedeciUzTriPlus: 0,
    };
  }

  /** PR12: mapiranje in-memory statistike → ZapisStatistikeRijeci (uključujući misijske brojače). */
  function zapisStatistikeZaStol(stanje: StanjeStola, igracId: string, statistika: StatistikaRijeciPartije): ZapisStatistikeRijeci {
    return {
      igracId,
      prihvaceniPotezi: statistika.prihvaceniPotezi,
      ukupnoTrajanjePrihvaceniPoteziMs: statistika.ukupnoTrajanjePrihvaceniPoteziMs,
      grupe: [...(stanje.noveGrupeSNagradom.get(igracId) ?? [])].map(([grupa, tier]) => ({ grupa, tier })),
      otkljucaneRijeci: [...statistika.otkljucaneRijeci].map(([rijec, oznake]) => ({ rijec, ...oznake })),
      najduziStreak: statistika.najduziStreak,
      otkriveneJakoRijetkeGrupe: statistika.otkriveneJakoRijetkeGrupe.size,
      otkriveneSrednjeRijetkeGrupe: statistika.otkriveneSrednjeRijetkeGrupe.size,
      otkriveneRijetkeGrupe: statistika.otkriveneRijetkeGrupe.size,
      upisaneDugeRijeci: statistika.upisaneDugeRijeci,
      upisaneSrednjeDugeRijeci: statistika.upisaneSrednjeDugeRijeci,
      upisaneJakoDugeRijeci: statistika.upisaneJakoDugeRijeci,
      prihvaceneRijetkeRijeci: statistika.prihvaceneRijetkeRijeci,
      prihvaceneJakoRijetkeRijeci: statistika.prihvaceneJakoRijetkeRijeci,
      dugeIRijetkeRijeci: statistika.dugeIRijetkeRijeci,
      pogresniUnosi: statistika.pogresniUnosi,
      dugeRijetkeRijeci: [...statistika.kvalificiraneDugeRijetkeRijeci],
      razlicitiPoceci: [...statistika.razlicitiPoceci],
      najduzaRijec: statistika.najduzaRijec,
      najduzaRijecGrafemi: statistika.najduzaRijecGrafemi,
      najbrziPrihvaceniPotezMs: statistika.najbrziPrihvaceniPotezMs,
      najrjedaRijec: statistika.najrjedaRijec,
      najrjedaRijecFrekvencija: statistika.najrjedaRijecFrekvencija,
      najrjedaTier: statistika.najrjedaTier,
      uspjesniDokazi: statistika.uspjesniDokazi,
      kaladontSljedeciUzTriPlus: statistika.kaladontSljedeciUzTriPlus,
    };
  }

  function kontekstMisijaZaStol(stanje: StanjeStola): KontekstMisijaZavrseneIgre {
    const odabranaPravilaPoIgracu = new Map<string, PravilnikPartije>();
    for (const s of stanje.sudionici) {
      odabranaPravilaPoIgracu.set(s.igracId, s.odabranaPravila ?? stanje.pravila);
    }
    return {
      pravila: stanje.pravila,
      spojeniDvoboj: stanje.spojeniDvoboj,
      odabranaPravilaPoIgracu,
    };
  }

  function sljedeciAktivni(stanje: StanjeStola, trenutniId: string): string | null {
    return sljedeciAktivniIza(
      stanje.sudionici.map((s) => s.igracId),
      stanje.aktivni,
      trenutniId,
    );
  }

  /** Prihvaćena riječ troši SVE svoje leksemske grupe (RS-29); kaladont/kalodont ništa ne troše. */
  function potrosiGrupe(stanje: StanjeStola, rijec: string): void {
    stanje.brojOdigranih += 1;
    if (RIJECI_KALADONT.has(rijec)) return;
    for (const grupa of rjecnik.grupeZa(rijec)) {
      stanje.iskoristeneGrupe.add(grupa);
      if (!stanje.potrosioGrupu.has(grupa)) stanje.potrosioGrupu.set(grupa, rijec);
    }
  }

  /**
   * Jedina točka rotacije tokena poteza.
   * // PR05: dokaz_nastavka dobiva svjež token (zakašnjeli obični potez / dvostruko Ne znam ne mijenjaju fazu).
   */
  function noviTurnToken(stanje: StanjeStola): string {
    namjerniIsteciBotova.delete(stanje.partijaId);
    stanje.turnToken = randomUUID();
    return stanje.turnToken;
  }

  /** Monotona verzija kanonskog stanja (#142 C). */
  function povecajVerzijuStanja(stanje: StanjeStola): number {
    stanje.verzijaStanja += 1;
    return stanje.verzijaStanja;
  }

  function metaDogadaja(stanje: StanjeStola): { partijaId: string; dogadajId: string; verzijaStanja: number } {
    return {
      partijaId: stanje.partijaId,
      dogadajId: randomUUID(),
      verzijaStanja: stanje.verzijaStanja,
    };
  }

  /**
   * Rani upis potvrđenog poraza — samo iz potvrđene eliminacije.
   * // PR05: ne zvati za Brunu koji je samo kliknuo „Ne znam” (još nije potvrđen).
   */
  function upisiPotvrdjeniRaniPoraz(
    stanje: StanjeStola,
    igracId: string,
    plasman: number,
    razlog: RazlogEliminacije,
  ): void {
    // Forma/nizovi samo iz javnih partija — ne privatna/trening/izazov.
    if (!stanje.politika.dajeNapredak || stanje.kontekst !== 'javna') return;
    const nacinIspadanja = razlog.startsWith('mrtva_slova')
      ? 'mrtva_slova'
      : razlog as 'ne_znam' | 'istek' | 'prekid' | 'kaladont';
    void spremiRaniPorazUBazi({
      partijaId: stanje.partijaId,
      igracId,
      mod: stanje.mod,
      plasman,
      bodovi: izracunajBodove(
        { plasman, eliminacije: stanje.eliminacijeBrojac.get(igracId) ?? 0 },
        stanje.mod,
      ),
      eliminacije: stanje.eliminacijeBrojac.get(igracId) ?? 0,
      nacinIspadanja,
    });
  }

  /** Token za koji je serverski istek već primijenjen (F02/F03: jednom po tokenu). */
  const obradjeniIsteciPoPartiji = new Map<string, string>();

  function jeRokPotezaDosegnut(stanje: StanjeStola, token: string): boolean {
    if (stanje.zavrsena || stanje.izborUToku || stanje.turnToken !== token) return false;
    if (timerOnemogucenZaStol(stanje)) return false;
    const trajanjeMs = trajanjePotezaMsZaStol(stanje);
    if (trajanjeMs <= 0) return false;
    return sat.sada() >= stanje.vrijemePocetkaPotezaMs + trajanjeMs;
  }

  /** Jedina točka isteka poteza — timer i pre-naredba (#142 F). */
  function obradiIstekPoteza(stanje: StanjeStola, token: string): boolean {
    if (!jeRokPotezaDosegnut(stanje, token)) return false;
    if (obradjeniIsteciPoPartiji.get(stanje.partijaId) === token) return false;
    obradjeniIsteciPoPartiji.set(stanje.partijaId, token);
    oznaciZavrsenRedovniPotez(stanje, stanje.naPotezuId);
    if (stanje.timerHandle) {
      sat.otkazi(stanje.timerHandle);
      stanje.timerHandle = null;
    }
    // PR05: istek u dokazu = neuspjeh dokaza (Ana), ne „istek Brunе” i ne novi dokaz.
    if (stanje.dokaz) {
      zakljuciDokazNeuspjehom(stanje, 'istek');
      return true;
    }
    // PR05: na običnom potezu u dokazi_nastavak istek može otvoriti dokaz (kao Ne znam).
    if (
      trebaOtvoritiDokaz({
        pravilnik: stanje.pravila,
        fazaJeObicanPotez: fazaStola(stanje) === 'obican_potez',
        autorId: stanje.napadacId,
        autorJosAktivan: !!stanje.napadacId && stanje.aktivni.has(stanje.napadacId),
        igracNaPotezuId: stanje.naPotezuId,
        dogadajIgracId: stanje.naPotezuId,
      })
    ) {
      otvoriDokazNastavka(stanje, stanje.naPotezuId, 'istek', false);
      return true;
    }
    eliminirajIgraca(stanje, stanje.naPotezuId, 'istek');
    return true;
  }

  function postaviTimer(stanje: StanjeStola): void {
    if (stanje.timerHandle) sat.otkazi(stanje.timerHandle);
    stanje.vrijemePocetkaPotezaMs = sat.sada();
    const trajanjeMs = trajanjePotezaMsZaStol(stanje);

    if (timerOnemogucenZaStol(stanje) || trajanjeMs <= 0) {
      stanje.timerHandle = null;
      return;
    }
    const token = stanje.turnToken;
    stanje.timerHandle = sat.zakazi(() => {
      // #307: setTimeout smije okinuti do ~1 ms prije roka; tada rok nije dosegnut
      // i bez ovog ponovnog zakazivanja istek bi se tiho progutao do sljedeće naredbe.
      // Ako istek nije prošao, a token je isti i igra nije završena/izbor nije u toku,
      // ponovno zakazuj kratki odmak (timerHandle je već potrošen; ne čitaj ga kao uvjet).
      if (!obradiIstekPoteza(stanje, token) && stanje.turnToken === token && !stanje.zavrsena && !stanje.izborUToku) {
        stanje.timerHandle = sat.zakazi(() => obradiIstekPoteza(stanje, token), 5);
      }
    }, trajanjeMs);
  }

  function timerAktivanZaStol(stanje: StanjeStola): boolean {
    const trajanjeMs = trajanjePotezaMsZaStol(stanje);
    return !(timerOnemogucenZaStol(stanje) || stanje.izborUToku || stanje.zavrsena || trajanjeMs <= 0);
  }

  function istekPotezaIso(stanje: StanjeStola): string | null {
    if (!timerAktivanZaStol(stanje)) return null;
    const trajanjeMs = trajanjePotezaMsZaStol(stanje);
    return new Date(stanje.vrijemePocetkaPotezaMs + trajanjeMs).toISOString();
  }

  /**
   * Efektivni rok u sekundama za klijentski prikaz.
   * Javna partija na stolu može imati `trajanjePotezaSek === undefined` i koristiti
   * `TRAJANJE_POTEZA_MS` — klijent i dalje mora dobiti konkretan broj (> 0), inače
   * mobilni prsten / TimerCrta ne crtaju indikator.
   */
  function trajanjePotezaSekZaKlijenta(stanje: StanjeStola): number | undefined {
    if (timerOnemogucenZaStol(stanje)) return 0;
    const ms = trajanjePotezaMsZaStol(stanje);
    if (ms <= 0) return 0;
    return Math.round(ms / 1000);
  }

  function izgradiSnimkuPartije(socket: KaladontSocket): StanjePartije | null {
    const partijaId = partijaPoIgracu.get(socket.data.igracId);
    const stanje = partijaId ? partije.get(partijaId) : undefined;
    if (!stanje) return null;

    return {
      partijaId: stanje.partijaId,
      mojIgracId: socket.data.igracId,
      sjedala: stanje.sudionici.map(({ igracId, vrsta, upravljac, nadimak, avatarId, avatarConfig, avatarRevision, rang, razina, trenutniNiz, razinaVatre, odabranaPravila }) => ({
        igracId,
        nadimak,
        jeGost: upravljac !== 'bot' && vrsta === 'gost',
        jeBot: upravljac === 'bot',
        avatarId,
        avatarConfig,
        avatarSlikaHash: hashSlikeAvatara(avatarConfig),
        avatarRevision,
        rang,
        razina,
        trenutniNiz,
        razinaVatre,
        odabranaPravila,
      })),
      turnToken: stanje.turnToken,
      verzijaStanja: stanje.verzijaStanja,
      naPotezuId: stanje.naPotezuId,
      trazenaSlova: stanje.trazenaSlova,
      istekPotezaIso: istekPotezaIso(stanje),
      timerAktivan: timerAktivanZaStol(stanje),
      serverVrijemeIso: new Date(sat.sada()).toISOString(),
      runda: stanje.runda,
      brojIskoristenih: stanje.brojOdigranih,
      eliminacije: stanje.eliminacije,
      sustavBiraRijec: stanje.izborUToku,
      istekIzboraIso: stanje.istekIzboraIso,
      ...(stanje.izborUToku && stanje.sljedeciNaPotezuId
        ? { sljedeciNaPotezuId: stanje.sljedeciNaPotezuId }
        : {}),
      ...(koristiClientReady(stanje.kontekst)
        ? { fazaPocetka: stanje.fazaPocetka }
        : {}),
      zadnjaRijec: stanje.zadnjaRijec,
      zadnjaRijecIgracId: stanje.zadnjaRijecIgracId,
      zadnjaRijecVrsta: stanje.zadnjaRijecVrsta,
      zavrsena: stanje.zavrsena,
      mod: stanje.mod,
      pravila: stanje.pravila,
      spojeniDvoboj: stanje.spojeniDvoboj,
      kontekst: stanje.kontekst,
      jePrivatna: stanje.jePrivatna,
      kodSobe: stanje.kodSobe,
      // Klijent: 0 = bez limitu (prazan istek je normalan, ne „prijelaz ubojite”).
      trajanjePotezaSek: trajanjePotezaSekZaKlijenta(stanje),
      dopusteneVrste: stanje.dopusteneVrste ? [...stanje.dopusteneVrste] : undefined,
      statusSpremanja: stanje.statusSpremanja,
      ...(stanje.prikazRezultataOdIso
        ? {
          prikazRezultataOdIso: stanje.prikazRezultataOdIso,
          ...(stanje.privremeniPlasmani ? { privremeniPlasmani: stanje.privremeniPlasmani } : {}),
        }
        : {}),
      ...(stanje.treningNeaktivnost && (stanje.kontekst === 'trening' || stanje.kontekst === 'tutorial') ? { treningNeaktivnost: { ...stanje.treningNeaktivnost } } : {}),
      ...(stanje.kontekst === 'tutorial'
        ? {
          tutorialPauza: stanje.tutorialPauza,
          tutorialPrilikaRijec: stanje.tutorialPrilikaOdradena ? null : stanje.tutorialPrilikaRijec,
        }
        : {}),
      // PR05→PR14: reconnect vraća baš ovu snimku (faza+dokaz), bez ponovnog izvlačenja roka.
      faza: fazaStola(stanje),
      dokaz: snimkaDokazaZaKlijenta(stanje),
      ...(stanje.kontekst === 'izazov'
        ? {
          goalProgress: postavke.dohvatiGoalProgressIzazova?.(stanje.partijaId) ?? null,
          izazovTerminal: postavke.dohvatiTerminalIzazova?.(stanje.partijaId) ?? null,
          ...(stanje.izazovMeta ? { izazov: stanje.izazovMeta } : {}),
        }
        : {}),
    };
  }

  function posaljiStanje(socket: KaladontSocket): StanjePartije | null {
    const poruka = izgradiSnimkuPartije(socket);
    if (!poruka) return null;
    socket.emit('partija:stanje', poruka);
    return poruka;
  }

  function emitirajSpremanjeRezultata(stanje: StanjeStola): void {
    const poruka = {
      partijaId: stanje.partijaId,
      poruka: 'Igra je završila. Konačni rezultat se još sprema, pokušavamo ponovno.',
    };
    for (const sudionik of stanje.sudionici) {
      aktivneVeze.dohvatiSocket(sudionik.igracId)?.emit('partija:spremanje-rezultata', poruka);
    }
  }

  /**
   * Prije async DB: rok + plasmani u snimci (terminalni sažetak).
   * Ne piši u `rezultatiKraja` — taj cache je samo za konačni spremljeni `partija:kraj`.
   */
  function zabiljeziRaniZavrsniPrijelaz(
    stanje: StanjeStola,
    plasmani: KrajPartije['plasmani'],
    prikazRezultataOdIso: string,
  ): void {
    stanje.prikazRezultataOdIso = prikazRezultataOdIso;
    stanje.privremeniPlasmani = plasmani;
  }

  async function zaustavi(): Promise<void> {
    if (zaustavljanje) return;
    zaustavljanje = true;
    namjerniIsteciBotova.clear();
    const aktivnePartije = [...partije.values()].filter((stanje) =>
      !stanje.zavrsena || stanje.statusSpremanja === 'spremanje_rezultata');
    const partijaIdovi = aktivnePartije.filter((stanje) => stanje.politika.zapisujePovijest).map((stanje) => stanje.partijaId);
    for (const stanje of aktivnePartije) {
      const vecZavrsena = stanje.zavrsena;
      stanje.zavrsena = true;
      if (!vecZavrsena) {
        zatvoriAnalitikaProzorNepotpuno(stanje);
        zabiljeziKrajIgre(stanje.partijaId, new Date(sat.sada()), 'prekinuta', metaKrajaAnalitike(stanje, 'prekinuta'));
        zabiljeziAnalitikuKrajaTutoriala(stanje, 'abandoned');
      }
      if (stanje.timerHandle) sat.otkazi(stanje.timerHandle);
      if (stanje.izborHandle) sat.otkazi(stanje.izborHandle);
      if (stanje.spremanostHandle) {
        sat.otkazi(stanje.spremanostHandle);
        stanje.spremanostHandle = null;
      }
      if (stanje.treningUpozorenjeHandle) sat.otkazi(stanje.treningUpozorenjeHandle);
      if (stanje.treningZatvaranjeHandle) sat.otkazi(stanje.treningZatvaranjeHandle);
      if (stanje.retrySpremanjaHandle) sat.otkazi(stanje.retrySpremanjaHandle);
      otkaziSveTimerePrekida(stanje);
      objaviPromjenuPoteza(stanje);
      for (const sudionik of stanje.sudionici) {
        aktivneVeze.dohvatiSocket(sudionik.igracId)?.emit('partija:ponistena', {
          partijaId: stanje.partijaId,
          poruka: 'Igra je prekinuta zbog gašenja poslužitelja. Rezultat nije dodijeljen.',
        });
        aktivneVeze.dohvatiSocket(sudionik.igracId)?.leave(SOBA_PARTIJE(stanje.partijaId));
        if (partijaPoIgracu.get(sudionik.igracId) === stanje.partijaId) partijaPoIgracu.delete(sudionik.igracId);
      }
      partije.delete(stanje.partijaId);
    }
    await ponistiPartijeUTijekuUBazi(partijaIdovi);
  }

  function zakaziBrisanjeNakonSpremanja(stanje: StanjeStola): void {
    namjerniIsteciBotova.delete(stanje.partijaId);
    sat.zakazi(() => {
      if (stanje.retrySpremanjaHandle) sat.otkazi(stanje.retrySpremanjaHandle);
      for (const s of stanje.sudionici) {
        aktivneVeze.dohvatiSocket(s.igracId)?.leave(SOBA_PARTIJE(stanje.partijaId));
        if (partijaPoIgracu.get(s.igracId) === stanje.partijaId) partijaPoIgracu.delete(s.igracId);
      }
      partije.delete(stanje.partijaId);
    }, zadrzavanjeSobeNakonKrajaMs).unref();
  }

  function pokreniSpremanjeRezultata(
    stanje: StanjeStola,
    upis: () => Promise<void>,
    nakonUspjeha: () => void,
  ): void {
    if (stanje.statusSpremanja !== 'nije_zavrsena') return;

    stanje.statusSpremanja = 'spremanje_rezultata';
    povecajVerzijuStanja(stanje);
    posaljiStanjeSvima(stanje);
    // Happy path: rani terminalni sažetak (snimka) nosi prikazRezultataOdIso — bez flasha „Spremanje…”.
    // emitirajSpremanjeRezultata samo na retry (dugo / neuspjelo).
    const upisSaCekanjemPoteza = async () => {
      // Najprije osiguraj redak partije — inače in-flight / retry upisi poteza padaju na FK.
      if (stanje.osigurajPocetakPartije) await stanje.osigurajPocetakPartije();
      // Kratko pričekaj in-flight (ne blokiraj zauvijek ako neki upis visi),
      // zatim idempotentno upiši samo one koji još nisu uspjeli.
      await Promise.race([
        Promise.allSettled(stanje.upisiPotezaUTijeku),
        new Promise<void>((resolve) => {
          const h = sat.zakazi(resolve, 2_000);
          h.unref();
        }),
      ]);
      const nedostaju = stanje.zapisiPotezaZaOsigurati.filter((stavka) => !stavka.uspio);
      if (nedostaju.length > 0) {
        await osigurajUpisePoteza(nedostaju.map((stavka) => stavka.zapis));
        for (const stavka of nedostaju) stavka.uspio = true;
      }
      const nedostajuUcinak = stanje.zapisiUcinakaZaOsigurati.filter((stavka) => !stavka.uspio);
      if (nedostajuUcinak.length > 0) {
        await osigurajUpiseUcinakaPosebneRijeci(nedostajuUcinak.map((stavka) => stavka.zapis));
        for (const stavka of nedostajuUcinak) stavka.uspio = true;
      }
      const nedostajuEliminacije = stanje.zapisiEliminacijaZaOsigurati.filter((stavka) => !stavka.uspio);
      if (nedostajuEliminacije.length > 0) {
        await osigurajUpiseEliminacijaPoRijeci(nedostajuEliminacije.map((stavka) => stavka.zapis));
        for (const stavka of nedostajuEliminacije) stavka.uspio = true;
      }
      await upis();
    };
    stanje.zavrsnoSpremanje = upisSaCekanjemPoteza;
    stanje.brojPokusajaSpremanja = 0;

    // Handle označava samo čekanje backoffa. Dok traje upis mora biti null, inače
    // reconnect otkaže "timer" i pokrene drugi pokusaj preko većeg upisa u tijeku.
    let upisUTijeku = false;

    const pokusaj = () => {
      if (stanje.statusSpremanja === 'rezultati_spremljeni' || upisUTijeku) return;
      if (stanje.retrySpremanjaHandle) {
        sat.otkazi(stanje.retrySpremanjaHandle);
        stanje.retrySpremanjaHandle = null;
      }
      upisUTijeku = true;
      stanje.brojPokusajaSpremanja += 1;
      void upisSaCekanjemPoteza().then(() => {
        upisUTijeku = false;
        if (stanje.statusSpremanja === 'rezultati_spremljeni') return;
        stanje.statusSpremanja = 'rezultati_spremljeni';
        stanje.zavrsnoSpremanje = null;
        stanje.ponoviZavrsnoSpremanje = null;
        stanje.retrySpremanjaHandle = null;
        nakonUspjeha();
      }).catch((greska) => {
        upisUTijeku = false;
        console.error(`Neuspio završni upis partije ${stanje.partijaId} (pokušaj ${stanje.brojPokusajaSpremanja}):`, greska);
        if (stanje.statusSpremanja === 'rezultati_spremljeni') return;
        emitirajSpremanjeRezultata(stanje);
        const odmak = Math.min(
          POCETNI_ODMAK_RETRYJA_REZULTATA_MS * 2 ** (stanje.brojPokusajaSpremanja - 1),
          MAKSIMALNI_ODMAK_RETRYJA_REZULTATA_MS,
        );
        stanje.retrySpremanjaHandle = sat.zakazi(pokusaj, odmak);
        stanje.retrySpremanjaHandle.unref();
      });
    };

    stanje.ponoviZavrsnoSpremanje = pokusaj;
    pokusaj();
  }

  function izgradiPocetakPoruku(
    stanje: StanjeStola,
    pocetakIso: string | null,
    fazaPocetka: FazaPocetkaPartije,
  ): Omit<PocetakPartije, 'mojIgracId'> {
    return {
      partijaId: stanje.partijaId,
      pocetakIso,
      fazaPocetka,
      serverVrijemeIso: new Date(sat.sada()).toISOString(),
      sjedala: stanje.sudionici.map((s) => ({
        igracId: s.igracId,
        nadimak: s.nadimak,
        jeGost: s.upravljac !== 'bot' && s.vrsta === 'gost',
        jeBot: s.upravljac === 'bot',
        avatarId: s.avatarId,
        avatarConfig: s.avatarConfig,
        avatarSlikaHash: hashSlikeAvatara(s.avatarConfig),
        avatarRevision: s.avatarRevision,
        rang: s.rang,
        razina: s.razina,
        trenutniNiz: s.trenutniNiz,
        razinaVatre: s.razinaVatre,
        odabranaPravila: s.odabranaPravila,
      })),
      mod: stanje.mod,
      pravila: stanje.pravila,
      spojeniDvoboj: stanje.spojeniDvoboj,
      kontekst: stanje.kontekst,
      ...(stanje.jePrivatna ? { jePrivatna: true, kodSobe: stanje.kodSobe } : {}),
      trajanjePotezaSek: trajanjePotezaSekZaKlijenta(stanje),
      ...(stanje.izazovMeta
        ? {
            izazov: stanje.izazovMeta,
            goalProgress: evaluirajNapredak(
              definicijaIzazova(stanje.izazovMeta.challengeId).ciljevi,
              prazneCinjenice(),
            ),
          }
        : {}),
      ...(stanje.sljedeciNaPotezuId
        ? { sljedeciNaPotezuId: stanje.sljedeciNaPotezuId }
        : {}),
    };
  }

  function emitirajPocetakSvima(stanje: StanjeStola, poruka: Omit<PocetakPartije, 'mojIgracId'>): void {
    for (const s of stanje.sudionici) {
      aktivneVeze.dohvatiSocket(s.igracId)?.emit('partija:pocetak', { ...poruka, mojIgracId: s.igracId });
    }
  }

  function zakaziTimeoutSpremnosti(stanje: StanjeStola): void {
    if (stanje.spremanostHandle || stanje.pocetakOdbrojavanjaObjavljen || stanje.zavrsena) return;
    stanje.spremanostHandle = sat.zakazi(() => {
      stanje.spremanostHandle = null;
      if (stanje.zavrsena || stanje.pocetakOdbrojavanjaObjavljen) return;
      if (stanje.fazaPocetka !== 'priprema') return;
      // I bez unlocka (spor CAS / zaglavljena inicijalizacija) — hard limit 5 s od prep_start.
      prekiniPripremuPocetka(
        stanje,
        'Igra nije započela jer sučelje nije bilo spremno na vrijeme. Pokušaj ponovno.',
      );
    }, maxCekanjeSpremnostiPocetkaMs);
    stanje.spremanostHandle.unref();
  }

  /** Prekid Client Ready pripreme (timeout / napuštanje) — bez pokretanja odbrojavanja. */
  function prekiniPripremuPocetka(
    stanje: StanjeStola,
    poruka: string,
    razlog: 'ready_timeout' | 'napustanje' = 'ready_timeout',
  ): void {
    if (stanje.zavrsena || stanje.pocetakOdbrojavanjaObjavljen) return;
    if (stanje.spremanostHandle) {
      sat.otkazi(stanje.spremanostHandle);
      stanje.spremanostHandle = null;
    }
    if (razlog === 'ready_timeout') {
      zabiljeziServerskoOdbrojavanje({
        dogadaj: 'ready_timeout',
        partijaId: stanje.partijaId,
        kontekst: stanje.kontekst,
        faza: 'pocetak',
        serverNowMs: sat.sada(),
        odgodaMs: maxCekanjeSpremnostiPocetkaMs,
      });
    }
    if (stanje.kontekst === 'izazov') {
      void Promise.resolve(
        postavke.naPrekidPripremeIzazova?.(stanje.partijaId, stanje.izazovAttemptId),
      ).catch((greska) => {
        console.error(`Neuspio tehnicki prekid pripreme izazova ${stanje.partijaId}:`, greska);
      });
    }
    ponistiStol(stanje, poruka);
  }

  /**
   * Objava autoritativnog početnog odbrojavanja (jednom po partiji).
   * Za Trening/Izazov tek nakon Client Ready; za javnu/privatnu odmah.
   */
  function objaviPocetnoOdbrojavanje(stanje: StanjeStola): boolean {
    if (stanje.zavrsena || stanje.pocetakOdbrojavanjaObjavljen || stanje.izborHandle) return false;
    if (koristiClientReady(stanje.kontekst)) {
      if (!stanje.clientReadyPrihvatljiv || stanje.fazaPocetka !== 'priprema') return false;
    }
    if (stanje.spremanostHandle) {
      sat.otkazi(stanje.spremanostHandle);
      stanje.spremanostHandle = null;
    }
    const odgodaPocetka = postavke.odgodaPocetkaPartijeMs ?? ODGODA_POCETKA_PARTIJE_MS;
    const sadaPocetkaMs = sat.sada();
    const pocetakIso = new Date(sadaPocetkaMs + odgodaPocetka).toISOString();
    stanje.pocetakOdbrojavanjaObjavljen = true;
    stanje.fazaPocetka = 'odbrojavanje';
    stanje.istekIzboraIso = pocetakIso;
    povecajVerzijuStanja(stanje);
    const poruka = izgradiPocetakPoruku(stanje, pocetakIso, 'odbrojavanje');
    emitirajPocetakSvima(stanje, poruka);
    postavke.naPocetakPartijeZaBotove?.(
      stanje.partijaId,
      stanje.kontekst,
      stanje.sudionici.filter((s) => s.upravljac === 'bot').map((s) => s.igracId),
    );
    zabiljeziAnalitikuPocetka(stanje);
    zabiljeziServerskoOdbrojavanje({
      dogadaj: 'announce',
      partijaId: stanje.partijaId,
      kontekst: stanje.kontekst,
      faza: 'pocetak',
      deadlineIso: pocetakIso,
      serverNowMs: sadaPocetkaMs,
      odgodaMs: odgodaPocetka,
    });
    const delayMs = Math.max(0, Date.parse(pocetakIso) - sat.sada());
    zabiljeziServerskoOdbrojavanje({
      dogadaj: 'schedule',
      partijaId: stanje.partijaId,
      kontekst: stanje.kontekst,
      faza: 'pocetak',
      deadlineIso: pocetakIso,
      serverNowMs: sat.sada(),
      odgodaMs: odgodaPocetka,
      delayMs,
    });
    const zakazanoUMs = sat.sada();
    const ocekivaniFireMs = zakazanoUMs + delayMs;
    stanje.izborHandle = sat.zakazi(() => {
      const fireMs = sat.sada();
      zabiljeziServerskoOdbrojavanje({
        dogadaj: 'fire',
        partijaId: stanje.partijaId,
        kontekst: stanje.kontekst,
        faza: 'pocetak',
        deadlineIso: pocetakIso,
        serverNowMs: fireMs,
        kasnjenjeVsDeadlineMs: fireMs - Date.parse(pocetakIso),
        kasnjenjeVsScheduleMs: fireMs - ocekivaniFireMs,
      });
      objaviRijecSustava(stanje, null);
    }, delayMs);
    return true;
  }

  /**
   * Trening/Izazov: emit pripreme. Timeout teče odmah (hard limit); prihvat
   * `partija:spreman` tek kad je `otkljucajSpremnost` true (Izazov: nakon CAS-a).
   */
  function pokreniPripremuPocetka(stanje: StanjeStola, otkljucajSpremnost: boolean): void {
    stanje.fazaPocetka = 'priprema';
    stanje.istekIzboraIso = null;
    stanje.clientReadyPrihvatljiv = otkljucajSpremnost;
    povecajVerzijuStanja(stanje);
    const poruka = izgradiPocetakPoruku(stanje, null, 'priprema');
    emitirajPocetakSvima(stanje, poruka);
    zabiljeziServerskoOdbrojavanje({
      dogadaj: 'prep_start',
      partijaId: stanje.partijaId,
      kontekst: stanje.kontekst,
      faza: 'pocetak',
      serverNowMs: sat.sada(),
      odgodaMs: maxCekanjeSpremnostiPocetkaMs,
    });
    zakaziTimeoutSpremnosti(stanje);
  }

  /** Izazov: nakon CAS + sesije — tek tada prihvati partija:spreman (timeout već teče). */
  function otkljucajClientReady(partijaId: string): void {
    const stanje = partije.get(partijaId);
    if (!stanje || stanje.zavrsena || stanje.pocetakOdbrojavanjaObjavljen) return;
    if (!koristiClientReady(stanje.kontekst)) return;
    if (stanje.clientReadyPrihvatljiv) return;
    stanje.clientReadyPrihvatljiv = true;
    povecajVerzijuStanja(stanje);
    // Timeout je već zakazan od prep_start — ne produžuj rok.
  }

  type IshodPartijaSpreman =
    | { prihvaceno: true }
    | { prihvaceno: false; razlog: 'nepoznata_partija' | 'nije_sudionik' | 'nije_priprema' | 'jos_nije_spremno' | 'vec_objavljeno' | 'zavrsena' };

  function obradiPartijaSpreman(socket: KaladontSocket, partijaId: string): IshodPartijaSpreman {
    const sudionikId = socket.data.igracId;
    const mapirana = partijaPoIgracu.get(sudionikId);
    if (mapirana !== partijaId) return { prihvaceno: false, razlog: 'nije_sudionik' };
    const stanje = partije.get(partijaId);
    if (!stanje) return { prihvaceno: false, razlog: 'nepoznata_partija' };
    if (stanje.zavrsena) return { prihvaceno: false, razlog: 'zavrsena' };
    if (!koristiClientReady(stanje.kontekst)) {
      return { prihvaceno: false, razlog: 'nije_priprema' };
    }
    const sudionik = stanje.sudionici.find((s) => s.igracId === sudionikId);
    if (!sudionik || sudionik.upravljac !== 'covjek') {
      return { prihvaceno: false, razlog: 'nije_sudionik' };
    }
    if (stanje.pocetakOdbrojavanjaObjavljen) return { prihvaceno: false, razlog: 'vec_objavljeno' };
    if (stanje.fazaPocetka !== 'priprema') return { prihvaceno: false, razlog: 'nije_priprema' };
    if (!stanje.clientReadyPrihvatljiv) return { prihvaceno: false, razlog: 'jos_nije_spremno' };
    zabiljeziServerskoOdbrojavanje({
      dogadaj: 'client_ready',
      partijaId,
      kontekst: stanje.kontekst,
      faza: 'pocetak',
      serverNowMs: sat.sada(),
    });
    const objavljeno = objaviPocetnoOdbrojavanje(stanje);
    return objavljeno ? { prihvaceno: true } : { prihvaceno: false, razlog: 'vec_objavljeno' };
  }

  function zapocniPartiju(
    sudioniciUlaz: StavkaReda[],
    mod: ModPartije = 'cetiri_igraca',
    opcije: {
      kontekst?: 'javna' | 'trening' | 'izazov' | 'tutorial';
      pravila?: PravilnikPartije;
      /** Kanonski ka_zna u spojenom Dvoboju; UI odabir ostaje na sudioniku (odabranaPravila). */
      spojeniDvoboj?: boolean;
      /** PR02: per-partija bot snapshot (Trening/Izazov); javna bez ovoga koristi globalni resolver. */
      botKonfiguracija?: import('../bot/konfiguracija-bota.js').KonfiguracijaBota;
      /** Analitička klasifikacija profila/verzija pri startu (ne mijenja gameplay). */
      botAnalitika?: SnimkaBotAnalitike;
      /** PR03: per-stol timer (15/30) za Izazov; trening i dalje forsira 0. */
      trajanjePotezaSek?: number;
      /** Redizajn: odvojeni rok čovjek/bot. */
      izazovTimerPolitika?: { covjekMs: number; botMs: number };
      izazovMeta?: import('zajednicko').IzazovPartijaMeta;
      /** Client Ready: attemptId za tehnički prekid prije registracije sesije. */
      izazovAttemptId?: string;
    } = {},
  ): Promise<{ ishod: RezultatPokretanja; partijaId: string | null }> {
    const kontekst = opcije.kontekst ?? 'javna';
    const pravilaStola = opcije.pravila ?? ZADANI_PRAVILNIK;
    const spojeniDvoboj = opcije.spojeniDvoboj ?? false;
    if (zaustavljanje) return Promise.resolve({ ishod: 'zaustavljanje', partijaId: null });
    if (partije.size >= maksimalnoAktivnihPartija) return Promise.resolve({ ishod: 'limit', partijaId: null });
    if ((kontekst === 'trening' || kontekst === 'tutorial') && brojAktivnihTreninga() >= maksimalnoAktivnihTreninga) {
      return Promise.resolve({ ishod: 'limit', partijaId: null });
    }
    // Botovi V8: botovi samo u Klasičnom — ne „glume” Klasicni unutar KA-ZNA/Dokaži partije.
    const imaBota = sudioniciUlaz.some((s) => (s.upravljac ?? 'covjek') === 'bot');
    if (imaBota && pravilaStola !== 'klasicni') {
      console.error(`zapocniPartiju: botovi nisu dopušteni uz pravilnik ${pravilaStola}.`);
      return Promise.resolve({ ishod: 'greska', partijaId: null });
    }
    if (kontekst === 'javna' && sudioniciUlaz.length !== javnaSjedalaZaMod(mod)) {
      console.error(`zapocniPartiju: očekivano ${javnaSjedalaZaMod(mod)} sudionika za ${mod}, dobiveno ${sudioniciUlaz.length}.`);
      return Promise.resolve({ ishod: 'greska', partijaId: null });
    }
    const politika = politikaZaKontekst(kontekst);
    // Trening/Izazov: ulazni red je [čovjek, …botovi] — zadrži ga da ljudski igrač uvijek krene prvi.
    const izmjesano =
      cuvaUlazniRasporedSjedala(kontekst)
        ? [...sudioniciUlaz]
        : promijesajNiz(sudioniciUlaz);
    const sudionici: SudionikPartije[] = izmjesano.map((s, sjedalo) => {
      const upravljac = s.upravljac ?? 'covjek';
      const jeBot = upravljac === 'bot';
      // PR09: sjedalo prikazuje univerzalni rang, ne formatni prosjek.
      const rangNaziv = jeBot ? null : javniRangIzPolja(s).rang;
      const rang = rangNaziv === 'Piskaralo' ? null : rangNaziv;
      const trenutniNiz = jeBot
        ? 0
        : mod === 'dva_igraca'
          ? (s.trenutniNiz1v1 ?? 0)
          : mod === 'tri_igraca'
            ? (s.trenutniNiz3p ?? 0)
            : (s.trenutniNiz4p ?? 0);
      return {
        igracId: s.igracId,
        vrsta: s.vrsta,
        upravljac,
        nadimak: s.nadimak,
        avatarId: s.avatarId,
        avatarConfig: s.avatarConfig,
        avatarRevision: s.avatarRevision,
        rang,
        sjedalo,
        razina: jeBot ? 0 : stanjeIskustva(s.iskustvoUkupno ?? 0).razina,
        trenutniNiz,
        razinaVatre: jeBot ? 0 : razinaVatre(trenutniNiz, mod),
        odabranaPravila: s.odabranaPravila ?? pravilaStola,
      };
    });
    const partijaId = randomUUID();
    const prviIgracId = sudionici[0]!.igracId;
    const brojLjudi = sudionici.filter((s) => s.upravljac === 'covjek').length;
    const brojBotova = sudionici.filter((s) => s.upravljac === 'bot').length;
    let analitikaBotSnimka: SnimkaBotovaPocetka;
    if (brojBotova === 0) {
      analitikaBotSnimka = {
        brojLjudi,
        brojBotova: 0,
        profilBotova: null,
        verzijaBotPolitike: null,
        verzijaProfilaBota: null,
      };
    } else if (opcije.botAnalitika) {
      analitikaBotSnimka = {
        brojLjudi,
        brojBotova,
        profilBotova: opcije.botAnalitika.profil,
        verzijaBotPolitike: opcije.botAnalitika.verzijaPolitike,
        verzijaProfilaBota: opcije.botAnalitika.verzijaProfila,
      };
    } else if (opcije.botKonfiguracija) {
      const klasa = klasificirajProfilIzKonfiguracije(opcije.botKonfiguracija);
      analitikaBotSnimka = {
        brojLjudi,
        brojBotova,
        profilBotova: klasa.profil,
        verzijaBotPolitike: klasa.verzijaPolitike,
        verzijaProfilaBota: klasa.verzijaProfila,
      };
    } else {
      analitikaBotSnimka = {
        brojLjudi,
        brojBotova,
        profilBotova: 'prilagodeno',
        verzijaBotPolitike: null,
        verzijaProfilaBota: null,
      };
    }

    const stanje: StanjeStola = {
      partijaId,
      pocetakPartijeMs: sat.sada(),
      mod,
      pravila: pravilaStola,
      spojeniDvoboj,
      kontekst,
      politika,
      analitikaBotSnimka,
      izazovTerminalHint: null,
      izazovPendingStopRazlog: null,
      izazovTimerPolitika: kontekst === 'izazov' ? opcije.izazovTimerPolitika : undefined,
      izazovMeta: kontekst === 'izazov' ? opcije.izazovMeta : undefined,
      trajanjePotezaSek: kontekst === 'izazov'
        ? (opcije.trajanjePotezaSek
          ?? (opcije.izazovTimerPolitika
            ? Math.round(opcije.izazovTimerPolitika.covjekMs / 1000)
            : 30))
        : (timerOnemogucen || jeKontekstBezTimeraPoteza(kontekst)
          ? 0
          : Math.round(trajanjePotezaMs / 1000)),
      sudionici,
      aktivni: new Set(sudionici.map((s) => s.igracId)),
      eliminirani: [],
      turnToken: randomUUID(),
      brojacRedovnihPoteza: noviBrojacRedovnihPoteza(),
      verzijaStanja: 1,
      cacheIshodaNaredbi: stvoriCacheIshodaNaredbi(),
      naPotezuId: prviIgracId,
      napadacId: null,
      trazenaSlova: null,
      zadnjaRijec: null,
      zadnjaRijecIgracId: null,
      zadnjaRijecVrsta: null,
      zadnjiIzvorPocetne: null,
      analitikaOtvaranjaRedni: 0,
      analitikaProzor: null,
      iskoristeneGrupe: new Set(),
      potrosioGrupu: new Map(),
      brojOdigranih: 0,
      runda: 0,
      redniBroj: 0,
      tutorialPauza: null,
      tutorialCestitkaOdradena: false,
      tutorialSamostalniDio: false,
      tutorialIspadanjeOdradena: false,
      tutorialPrilikaRijec: null,
      tutorialPrilikaOdradena: false,
      tutorialPrvaRijecMs: null,
      tutorialPomocIzbacilaBota: null,
      tutorialOdgodjenaRadnja: null,
      tutorialOdgodiZakljucak: false,
      tutorialOdgodjenaEliminacija: null,
      vrijemePocetkaPotezaMs: sat.sada(),
      timerHandle: null,
      izborUToku: true, // do prve riječi sustava potezi nisu mogući
      izborHandle: null,
      istekIzboraIso: null,
      sljedeciNaPotezuId: prviIgracId,
      fazaPocetka: koristiClientReady(kontekst) ? 'priprema' : 'odbrojavanje',
      pocetakOdbrojavanjaObjavljen: false,
      clientReadyPrihvatljiv: false,
      spremanostHandle: null,
      izazovAttemptId: kontekst === 'izazov' ? (opcije.izazovAttemptId ?? null) : null,
      eliminacije: [],
      eliminacijeBrojac: new Map(),
      zadnjiPotezi: new Map(),
      zadnjeReakcije: new Map(),
      grupeSNagradom: new Map(sudionici.map((s) => [s.igracId, new Map<string, number | null>()])),
      grupeZaDostignuca: new Map(sudionici.map((s) => [s.igracId, new Set<string>()])),
      pocetneKolekcijskeGrupe: new Map(sudionici.map((s) => [s.igracId, new Set<string>()])),
      noveGrupeSNagradom: new Map(sudionici.map((s) => [s.igracId, new Map<string, number | null>()])),
      noveGrupeKolekcije: new Map(sudionici.map((s) => [s.igracId, new Map<string, MetapodatakOtkljucanjaKolekcije>()])),
      streakovi: new Map(sudionici.map((s) => [s.igracId, 0])),
      statistikeRijeci: new Map(sudionici.map((s) => [s.igracId, novaStatistikaRijeci()])),
      iskustvoPrije: new Map(sudionici.map((s) => [s.igracId, 0])),
      stavkeIskustva: new Map(sudionici.map((s) => [s.igracId, []])),
      napredakDostignuca: new Map(sudionici.map((s) => [s.igracId, {}])),
      napredakDostignucaPrije: new Map(sudionici.map((s) => [s.igracId, { razina: s.razina }])),
      najavljenaDostignuca: new Map(sudionici.map((s) => [s.igracId, new Set<string>()])),
      statusSpremanja: 'nije_zavrsena',
      brojPokusajaSpremanja: 0,
      retrySpremanjaHandle: null,
      zavrsnoSpremanje: null,
      ponoviZavrsnoSpremanje: null,
      upisiPotezaUTijeku: [],
      zapisiPotezaZaOsigurati: [],
      zapisiUcinakaZaOsigurati: [],
      zapisiEliminacijaZaOsigurati: [],
      osigurajPocetakPartije: null,
      treningNeaktivnost: null,
      treningRokovi: null,
      treningGeneration: 0,
      treningUpozorenjeHandle: null,
      treningZatvaranjeHandle: null,
      razloziEliminacije: new Map(),
      prekidiUTijeku: new Map(),
      obradaPrekidaZakazana: false,
      obradaPrekidaRetryHandle: null,
      rezultatiKraja: new Map(),
      prikazRezultataOdIso: null,
      privremeniPlasmani: null,
      ishodGamifikacijeRijeci: null,
      zavrsena: false,
      // PR05: nema dokaza do Brunina Ne znam/isteka/napusti.
      dokaz: null,
    };

    partije.set(partijaId, stanje);
    if (opcije.botKonfiguracija) {
      postavke.naKonfiguracijuBotovaPartije?.(partijaId, opcije.botKonfiguracija);
    }
    if (kontekst === 'trening' || kontekst === 'tutorial') zakaziNeaktivnostTreninga(stanje);
    for (const s of sudionici) partijaPoIgracu.set(s.igracId, partijaId);

    for (const s of sudionici) {
      const socket = aktivneVeze.dohvatiSocket(s.igracId);
      for (const kljuc of KLJUCEVI_JAVNOG_REDA) socket?.leave(`red-cekanja-${kljuc}`);
      // Kompatibilnost sa starim sobama prije PR06 (ako klijent još visi na njima).
      socket?.leave('red-cekanja-4p');
      socket?.leave('red-cekanja-1v1');
      socket?.join(SOBA_PARTIJE(partijaId));
    }
    // Čekanje se mjeri samo ljudima; botov ulazak u stol nije čekanje.
    // Javni red koristi isti sat kao ulazak, pa pozitivan delta ostaje stvarno čekanje.
    // Trening i izazov bilježe ulazak zidnim satom. Negativna ili prevelika razlika
    // (kontrolirani sat) ne smije srušiti integer stupac cekanje_ms; tada se upisuje 0.
    // Stezaljka vrijedi za sve kontekste, ne samo trening.
    const cekanjeZaUpis = (usaoU: number, jeBot: boolean) => {
      if (jeBot) return 0;
      const delta = sat.sada() - usaoU;
      if (!Number.isFinite(delta) || delta <= 0) return 0;
      return Math.min(Math.floor(delta), 2_147_483_647);
    };
    const cekanjeMsPoIgracu = new Map(
      izmjesano.map((s) => [s.igracId, cekanjeZaUpis(s.usaoU, s.upravljac === 'bot')]),
    );
    const ljudi = sudionici.filter((s) => s.upravljac === 'covjek');
    // Javni botovi imaju redak u bazi; privremeno Računalo (trening/izazov) nema UUID u igraci.
    const jePrivremeniRacunalo = (igracId: string) => igracId.startsWith('racunalo-');
    const ljudskiSudionici = sudionici.filter((s) => s.upravljac === 'covjek' && !jePrivremeniRacunalo(s.igracId));
    // Povijest partije: trajni sudionici. Privremeni botovi (racunalo-*) nemaju red u igraci.
    const sudioniciUBazi = politika.zapisujePovijest
      ? sudionici.filter((s) => !jePrivremeniRacunalo(s.igracId))
      : [];
    // XP/kolekcija/dostignuća trebaju ljudski baseline i kad zapisujePovijest=false (trening).
    const sudioniciZaGamifikaciju = (politika.dajeNapredak || politika.dajeDostignucaIKolekcije)
      ? ljudskiSudionici
      : sudioniciUBazi;
    const praznaMapa = <T,>(vrijednost: () => T) => new Map(sudionici.map((s) => [s.igracId, vrijednost()]));
    const upisPocetkaPromise = politika.zapisujePovijest
      ? (() => {
        let pocetakUspio = false;
        const osiguraj = async () => {
          if (pocetakUspio) return;
          await zapisiPocetakPartije(partijaId, sudioniciUBazi, cekanjeMsPoIgracu, mod, sudionici.length - ljudi.length, {
            pravila: pravilaStola,
            spojeniDvoboj,
          });
          pocetakUspio = true;
        };
        stanje.osigurajPocetakPartije = osiguraj;
        return osiguraj();
      })()
      : Promise.resolve();
    // Čekanje in-flight ne smije progutati grešku starta za Promise.all ispod;
    // završni tok ponovno zove osigurajPocetakPartije samo ako prvi pokušaj nije uspio.
    stanje.upisiPotezaUTijeku.push(upisPocetkaPromise.catch(() => undefined));
    const sudioniciZaKolekciju = politika.zapisujeKolekcijuTreninga
      ? sudionici.filter((sudionik) => sudionik.upravljac === 'covjek' && sudionik.vrsta === 'registriran')
      : politika.dajeDostignucaIKolekcije
        ? ljudskiSudionici
        : sudioniciUBazi;
    const ucitajIliPrazno = <T,>(ucitaj: () => Promise<Map<string, T>>, prazno: () => T, opis: string, dopusteno = politika.dajeDostignucaIKolekcije || politika.dajeNapredak) =>
      dopusteno
        ? ucitaj().catch((greska) => {
          console.error(`Neuspjelo učitavanje ${opis}:`, greska);
          return praznaMapa(prazno);
        })
        : Promise.resolve(praznaMapa(prazno));
    // Igrači dobivaju countdown tek kad je poslužitelj spreman objaviti prvu rundu.
    const grupeDostignucaPromise = politika.dajeDostignucaIKolekcije
      ? ucitajGrupeZaDostignuca(sudioniciZaGamifikaciju).catch((greska) => {
        console.error('Neuspjelo učitavanje grupa za dostignuća:', greska);
        return new Map(sudionici.map((igrac) => [igrac.igracId, new Set<string>()]));
      })
      : Promise.resolve(new Map(sudionici.map((igrac) => [igrac.igracId, new Set<string>()])));
    return Promise.all([
      upisPocetkaPromise,
      ucitajIliPrazno(() => ucitajOtkljucaneGrupe(sudioniciZaKolekciju), () => new Map<string, number | null>(), 'otključanih grupa', politika.zapisujeKolekcijuTreninga || politika.dajeDostignucaIKolekcije),
      ucitajIliPrazno(() => ucitajOtkljucaneOblike(sudioniciZaGamifikaciju), () => [] as { rijec: string; jakoDuga: boolean; jakoRijetka: boolean; dugaTier: number | null; rijetkaTier: number | null }[], 'otključanih oblika'),
      ucitajIliPrazno(() => ucitajIskustvo(sudioniciZaGamifikaciju), () => 0, 'iskustva'),
      ucitajIliPrazno(() => ucitajNapredakDostignuca(sudioniciZaGamifikaciju), () => ({}) as Record<string, number>, 'napretka dostignuća'),
      grupeDostignucaPromise,
    ]).then(([, grupe, oblici, iskustvo, napredak, grupeDostignuca]) => {
      stanje.grupeSNagradom = new Map(sudionici.map((s) => [s.igracId, grupe.get(s.igracId) ?? new Map<string, number | null>()]));
      stanje.grupeZaDostignuca = grupeDostignuca;
      stanje.pocetneKolekcijskeGrupe = new Map([...stanje.grupeSNagradom].map(([igracId, mape]) => [igracId, new Set([...mape.keys()].map(kolekcijskiKljucGrupe))]));
      stanje.noveGrupeSNagradom = praznaMapa(() => new Map<string, number | null>());
      stanje.noveGrupeKolekcije = praznaMapa(() => new Map<string, MetapodatakOtkljucanjaKolekcije>());
      for (const sudionik of sudionici) {
        for (const oblik of oblici.get(sudionik.igracId) ?? []) {
          stanje.statistikeRijeci.get(sudionik.igracId)?.otkljucaneRijeci.set(oblik.rijec, oblik);
        }
      }
      stanje.iskustvoPrije = new Map(sudionici.map((s) => [s.igracId, iskustvo.get(s.igracId) ?? 0]));
      stanje.napredakDostignucaPrije = new Map(sudionici.map((s) => [s.igracId, { ...(napredak.get(s.igracId) ?? {}), razina: s.razina }]));
      if (stanje.zavrsena || prekiniPrazanPocetak(stanje)) {
        return { ishod: 'zaustavljanje' as const, partijaId: null };
      }
      if (stanje.izborHandle || stanje.pocetakOdbrojavanjaObjavljen) {
        return { ishod: 'pokrenuta' as const, partijaId };
      }
      const trebaClientReady = koristiClientReady(kontekst);
      if (trebaClientReady) {
        // Trening/tutorial: odmah prihvati spreman. Izazov: tek nakon CAS + sesije (otkljucajClientReady).
        pokreniPripremuPocetka(stanje, kontekst === 'trening' || kontekst === 'tutorial');
      } else {
        objaviPocetnoOdbrojavanje(stanje);
      }
      return { ishod: 'pokrenuta' as const, partijaId };
    }).catch((greska) => {
      console.error(`Neuspjelo pokretanje partije ${partijaId}:`, greska);
      if (stanje.izborHandle) sat.otkazi(stanje.izborHandle);
      if (stanje.timerHandle) sat.otkazi(stanje.timerHandle);
      partije.delete(partijaId);
      for (const sudionik of sudionici) {
        if (partijaPoIgracu.get(sudionik.igracId) === partijaId) partijaPoIgracu.delete(sudionik.igracId);
        const socket = aktivneVeze.dohvatiSocket(sudionik.igracId);
        socket?.leave(SOBA_PARTIJE(partijaId));
        socket?.emit('greska', {
          kod: 'UPIS_PARTIJE_NEUSPJEO',
          poruka: 'Igru nije moguće pokrenuti zbog pogreške pri spremanju. Pokušaj ponovno.',
        });
      }
      return { ishod: 'greska' as const, partijaId: null };
    });
  }

  function dohvatiPartijuZaSocket(socket: KaladontSocket): StanjeStola | undefined {
    const mapiranaPartija = partijaPoIgracu.get(socket.data.igracId);
    if (mapiranaPartija) {
      const stanje = partije.get(mapiranaPartija);
      if (stanje) return stanje;
    }

    for (const soba of socket.rooms) {
      if (!soba.startsWith('partija:')) continue;
      const stanje = partije.get(soba.slice('partija:'.length));
      if (stanje) return stanje;
    }
    return undefined;
  }

  function spremiPotezAkoTreba(stanje: StanjeStola, zapis: Omit<ZapisPoteza, 'partijaId'>) {
    if (!stanje.politika.zapisujePovijest) return;
    // Privremeni botovi (racunalo-*) nisu u igraci — potez ostaje u povijesti bez FK autora.
    const igracId = zapis.igracId && zapis.igracId.startsWith('racunalo-') ? null : zapis.igracId;
    const potpuni: ZapisPoteza = { partijaId: stanje.partijaId, ...zapis, igracId };
    const stavka = { zapis: potpuni, uspio: false };
    stanje.zapisiPotezaZaOsigurati.push(stavka);
    // Fire-and-forget: grešku bilježi zapisiPotez; završni tok retrya samo !uspio.
    stanje.upisiPotezaUTijeku.push(
      zapisiPotez(potpuni).then(() => { stavka.uspio = true; }).catch(() => undefined),
    );
  }

  function zakljuciPartiju(stanje: StanjeStola): void {
    stanje.zavrsena = true;
    povecajVerzijuStanja(stanje);
    zatvoriAnalitikaProzorNepotpuno(stanje);
    zabiljeziKrajIgre(stanje.partijaId, new Date(sat.sada()), 'zavrsena', metaKrajaAnalitike(stanje, 'zavrsena'));
    if (stanje.kontekst === 'tutorial') {
      const covjekId = covjekTutoriala(stanje);
      const pobjednikId = [...stanje.aktivni][0] ?? null;
      zabiljeziAnalitikuKrajaTutoriala(stanje, ishodTutorialaIzKraja({
        covjekPobijedio: Boolean(covjekId && pobjednikId === covjekId),
        nacinIspadanja: covjekId ? nacinIspadanjaZaIgraca(stanje, covjekId) : null,
      }));
    }
    if (stanje.treningUpozorenjeHandle) sat.otkazi(stanje.treningUpozorenjeHandle);
    if (stanje.treningZatvaranjeHandle) sat.otkazi(stanje.treningZatvaranjeHandle);
    // Retry preko ponoći ne smije premjestiti igru u drugi dan ljestvice.
    const zavrsenoU = new Date(sat.sada());
    const odgodaPrikazaMs = odgodaPrikazaRezultataMs(stanje.kontekst);
    const prikazRezultataOdIso = new Date(zavrsenoU.getTime() + odgodaPrikazaMs).toISOString();
    zabiljeziServerskoOdbrojavanje({
      dogadaj: 'announce',
      partijaId: stanje.partijaId,
      kontekst: stanje.kontekst,
      faza: 'rezultati',
      deadlineIso: prikazRezultataOdIso,
      serverNowMs: zavrsenoU.getTime(),
      odgodaMs: odgodaPrikazaMs,
    });
    if (stanje.timerHandle) sat.otkazi(stanje.timerHandle);
    stanje.timerHandle = null;
    if (stanje.izborHandle) sat.otkazi(stanje.izborHandle);
    stanje.izborHandle = null;
    stanje.izborUToku = false;
    stanje.istekIzboraIso = null;
    stanje.sljedeciNaPotezuId = null;
    otkaziSveTimerePrekida(stanje);
    objaviPromjenuPoteza(stanje);

    // eliminirani[0] je prvi ispao (npr. 4. mjesto), zadnji preostali (aktivni) je pobjednik (1. mjesto)
    const pobjednikId = [...stanje.aktivni][0]!;
    const redoslijedOdPobjednika = [pobjednikId, ...[...stanje.eliminirani].reverse()];

    const plasmani = redoslijedOdPobjednika.map((igracId, indeks) => {
      const plasman = indeks + 1;
      const eliminacije = stanje.eliminacijeBrojac.get(igracId) ?? 0;
      let bodovi = 0;

      if (stanje.kontekst === 'trening' || stanje.kontekst === 'tutorial') {
        bodovi = 0;
      } else if (stanje.jePrivatna) {
        const pobjednikBodova = 2;
        const elimBod = stanje.postavkePrivatneSobe?.eliminacijskiBodovi ? eliminacije : 0;
        bodovi = (plasman === 1 ? pobjednikBodova : 0) + elimBod;
      } else {
        bodovi = izracunajBodove({ plasman, eliminacije }, stanje.mod);
      }

      const sudionik = stanje.sudionici.find((s) => s.igracId === igracId);
      const jeBot = sudionik?.upravljac === 'bot';
      const profilBota = profilBotaZaZavrsniPlasman(jeBot, stanje.analitikaBotSnimka.profilBotova);
      return {
        igracId,
        nadimak: sudionik?.nadimak ?? 'Nepoznati igrač',
        plasman,
        bodovi,
        eliminacije,
        nacinIspadanja: (plasman === 1 ? 'pobjednik' : nacinIspadanjaZaIgraca(stanje, igracId)) as NacinIspadanja,
        javniProfil: sudionik ? imaJavniProfil(sudionik) : false,
        jeBot,
        // Samo imenovani profili; „prilagodeno”/null ne izmišljamo na klijentu.
        ...(profilBota !== undefined ? { profilBota } : {}),
      };
    });

    // Prije async DB: rok + plasmani u snimci (bez praznog partija:kraj — XP ostaje na bogatom kraju).
    zabiljeziRaniZavrsniPrijelaz(stanje, plasmani, prikazRezultataOdIso);

    stanje.zadnjiPotezi.clear();
    stanje.zadnjeReakcije.clear();

    if (stanje.kontekst === 'izazov') {
      const terminalHint = stanje.izazovTerminalHint ?? null;
      pokreniSpremanjeRezultata(
        stanje,
        async () => {
          if (stanje.politika.zapisujePovijest) {
            await zakljuciPovijestIzazovaUBazi(stanje.partijaId, pobjednikId, zavrsenoU);
          }
          dodajXpPobjedeProtivBotova(stanje, pobjednikId);
          const gamifikacijaRijeci = await osigurajGamifikacijuRijeci(stanje, 'izazov', zavrsenoU);
          const krajIshod = await postavke.naIzazovKraj?.({
            partijaId: stanje.partijaId,
            pobjednikId,
            terminalHint,
          });
          const settlement = krajIshod && typeof krajIshod === 'object' ? krajIshod.settlement : undefined;
          await obavijestiPrvuIgruSudionicima(stanje, 'izazov');
          for (const p of plasmani) {
            const covjek = stanje.sudionici.find((s) => s.igracId === p.igracId)?.upravljac === 'covjek';
            const gamifikacija = covjek ? gamifikacijaRijeci.get(p.igracId) : undefined;
            const rijeciDostignuca = gamifikacija?.novaDostignuca ?? [];
            const settlementDostignuca = covjek && settlement ? settlement.novaDostignuca : [];
            const poId = new Map([...settlementDostignuca, ...rijeciDostignuca].map((d) => [d.id, d]));
            const obracun = gamifikacija?.obracunIskustva;
            const poruka: KrajPartije = {
              partijaId: stanje.partijaId,
              prikazRezultataOdIso,
              serverVrijemeIso: new Date(sat.sada()).toISOString(),
              plasmani,
              mojNoviProsjek: 0,
              mojRang: null,
              mojeIskustvo: obracun && obracun.osvojenoIskustvo > 0 ? obracun : null,
              mojaOcjenaIgre: null,
              bonusOcjenaIgre: 0,
              novaDostignuca: [...poId.values()],
              kolekcija: covjek ? kolekcijaZaKraj(stanje, p.igracId) : undefined,
              promjeneMisija: covjek ? settlement?.ishodMisija?.promjeneMisija : undefined,
              metrikeMisijaGosta: covjek ? settlement?.metrikeMisijaGosta ?? undefined : undefined,
              ukupnoIskustvo: covjek ? settlement?.ishodMisija?.ukupnoIskustvo : undefined,
              misijeStanjeVerzija: covjek ? settlement?.ishodMisija?.misijeStanjeVerzija : undefined,
              mod: stanje.mod,
              pravila: stanje.pravila,
              spojeniDvoboj: stanje.spojeniDvoboj,
              kontekst: 'izazov',
              ...(covjek && settlement
                ? {
                  izazovSettlement: {
                    firstCompletion: settlement.firstCompletion,
                    challengeXp: settlement.challengeXp,
                    missionXp: settlement.missionXp,
                    izazivac: settlement.izazivac,
                    settlementState: settlement.settlementState,
                    novaDostignuca: settlement.novaDostignuca,
                    novoOtkljucaniIds: settlement.novoOtkljucaniIds,
                    milestone: settlement.milestone,
                    dnevniXp: settlement.dnevniXp,
                  },
                }
                : {}),
            };
            stanje.rezultatiKraja.set(p.igracId, poruka);
            const milestoneXp = settlement?.milestone?.reduce((zbroj, m) => zbroj + m.awardedXp, 0) ?? 0;
            const ukupno = konacnoIskustvoZaVezu(
              settlement?.ishodMisija?.ukupnoIskustvo?.poslije.ukupno,
              obracun?.poslije.ukupno,
              (settlement?.challengeXp.awarded ?? 0) + milestoneXp + (settlement?.dnevniXp.awarded ?? 0),
            );
            zapamtiIskustvoVeze(aktivneVeze.dohvatiSocket(p.igracId), ukupno);
            const trenutnaPartija = partijaPoIgracu.get(p.igracId);
            if (trenutnaPartija === stanje.partijaId || trenutnaPartija === undefined) {
              aktivneVeze.dohvatiSocket(p.igracId)?.emit('partija:kraj', poruka);
            }
          }
        },
        () => {
          postavke.naPartijaZavrsila?.(stanje.partijaId);
          zakaziBrisanjeNakonSpremanja(stanje);
        },
      );
      return;
    }

    if (stanje.kontekst === 'tutorial') {
      pokreniSpremanjeRezultata(
        stanje,
        async () => {
          if (stanje.politika.zapisujePovijest) {
            await zakljuciPovijestIzazovaUBazi(stanje.partijaId, pobjednikId, zavrsenoU);
          }
          for (const p of plasmani) {
            const poruka: KrajPartije = {
              partijaId: stanje.partijaId,
              prikazRezultataOdIso,
              serverVrijemeIso: new Date(sat.sada()).toISOString(),
              plasmani,
              mojNoviProsjek: 0,
              mojRang: null,
              mojeIskustvo: null,
              mojaOcjenaIgre: null,
              bonusOcjenaIgre: 0,
              novaDostignuca: [],
              mod: stanje.mod,
              pravila: stanje.pravila,
              spojeniDvoboj: stanje.spojeniDvoboj,
              kontekst: 'tutorial',
            };
            stanje.rezultatiKraja.set(p.igracId, poruka);
            const trenutnaPartija = partijaPoIgracu.get(p.igracId);
            if (trenutnaPartija === stanje.partijaId || trenutnaPartija === undefined) {
              aktivneVeze.dohvatiSocket(p.igracId)?.emit('partija:kraj', poruka);
            }
          }
        },
        () => {
          postavke.naPartijaZavrsila?.(stanje.partijaId);
          zakaziBrisanjeNakonSpremanja(stanje);
        },
      );
      return;
    }

    if (stanje.kontekst === 'trening') {
      const pobjednik = stanje.sudionici.find((sudionik) => sudionik.igracId === pobjednikId);
      const vrijemeNagrade = new Date(prikazRezultataOdIso);
      pokreniSpremanjeRezultata(
        stanje,
        async () => {
          // Isti zatvarač i isto vrijeme završetka kao izazov.
          // Bez javnog obračuna bodova, ranga, DNK-a i forme.
          await zakljuciPovijestIzazovaUBazi(stanje.partijaId, pobjednikId, zavrsenoU);
          // Word XP + bonus pobjede vs botova prije Zagrijan/misija.
          dodajXpPobjedeProtivBotova(stanje, pobjednikId);
          const gamifikacijaRijeci = await osigurajGamifikacijuRijeci(stanje, 'trening', vrijemeNagrade);
          type NagradaTreninga = Awaited<ReturnType<typeof zabiljeziPobjeduTreninga>>;
          let nagrada: NagradaTreninga = null;
          if (pobjednik?.upravljac === 'covjek') {
            try {
              const statistika = stanje.statistikeRijeci.get(pobjednikId);
              const profilTreninga = stanje.analitikaBotSnimka.profilBotova;
              nagrada = await zabiljeziPobjeduTreninga(stanje.partijaId, pobjednikId, vrijemeNagrade, {
                mod: stanje.mod,
                plasman: 1,
                nacinIspadanja: 'pobjednik',
                prihvaceneRijeci: statistika?.prihvaceniPotezi ?? 0,
                najduziNiz: statistika?.najduziStreak ?? 0,
                iskustvoPrijePartije: stanje.iskustvoPrije.get(pobjednikId) ?? 0,
                ...(jePoznatiProfilBota(profilTreninga) ? { profileId: profilTreninga } : {}),
              });
            } catch (greska) {
              aktivneVeze.dohvatiSocket(pobjednikId)?.emit('greska', {
                kod: 'INTERNA',
                poruka: 'Pobjeda je završena, ali napredak nije spremljen. Pokušaj ponovno.',
              });
              throw greska;
            }
          }
          await obavijestiPrvuIgruSudionicima(stanje, 'trening');
          await obradiDovrseneIgreTreninga(stanje);
          const covjekTreninga = stanje.sudionici.find((s) => s.upravljac === 'covjek');
          let dnevniCiljTreninga: Awaited<ReturnType<typeof zabiljeziDnevniCiljTreninga>> = null;
          if (covjekTreninga) {
            dnevniCiljTreninga = await zabiljeziDnevniCiljTreninga({
              igracId: covjekTreninga.igracId,
              treningId: stanje.partijaId,
              zavrsenoU: vrijemeNagrade,
              razlogIspadanja: stanje.razloziEliminacije.get(covjekTreninga.igracId) ?? null,
            });
          }
          for (const p of plasmani) {
            const ishod = p.igracId === pobjednikId ? nagrada?.ishodMisija : null;
            const metrikeGosta = p.igracId === pobjednikId ? nagrada?.metrikeMisijaGosta : null;
            const gamifikacija = gamifikacijaRijeci.get(p.igracId);
            const rijeciDostignuca = gamifikacija?.novaDostignuca ?? [];
            const novaDostignuca = [
              ...(p.igracId === pobjednikId && nagrada?.novaRazina
                ? [{ id: 'zagrijan', novaRazina: nagrada.novaRazina, maksimalnaRazina: nagrada.maksimalnaRazina }]
                : []),
              ...(p.igracId === pobjednikId && nagrada?.novaRazinaUtrenirani
                ? [{
                  id: 'utrenirani',
                  novaRazina: nagrada.novaRazinaUtrenirani,
                  maksimalnaRazina: nagrada.maksimalnaRazinaUtrenirani,
                }]
                : []),
              ...(ishod?.novaDostignuca ?? []),
              ...rijeciDostignuca,
            ];
            const poId = new Map(novaDostignuca.map((d) => [d.id, d]));
            const covjek = stanje.sudionici.find((s) => s.upravljac === 'covjek' && s.igracId === p.igracId);
            const obracun = gamifikacija?.obracunIskustva;
            const poruka: KrajPartije = {
              partijaId: stanje.partijaId,
              prikazRezultataOdIso,
              serverVrijemeIso: new Date(sat.sada()).toISOString(),
              plasmani,
              mojNoviProsjek: 0,
              mojRang: null,
              mojeIskustvo: obracun && obracun.osvojenoIskustvo > 0 ? obracun : null,
              mojaOcjenaIgre: null,
              bonusOcjenaIgre: 0,
              novaDostignuca: [...poId.values()],
              kolekcija: covjek ? kolekcijaZaKraj(stanje, p.igracId) : undefined,
              promjeneMisija: ishod?.promjeneMisija,
              metrikeMisijaGosta: metrikeGosta ?? undefined,
              ukupnoIskustvo: ishod?.ukupnoIskustvo,
              misijeStanjeVerzija: ishod?.misijeStanjeVerzija,
              dnevniCiljTreninga: p.igracId === covjekTreninga?.igracId
                ? javniDtoDnevnogCiljaTreninga(dnevniCiljTreninga)
                : undefined,
              mod: stanje.mod,
              pravila: stanje.pravila,
              spojeniDvoboj: stanje.spojeniDvoboj,
              kontekst: 'trening',
            };
            stanje.rezultatiKraja.set(p.igracId, poruka);
            const dnevniXpVeze = p.igracId === covjekTreninga?.igracId
              ? (dnevniCiljTreninga?.xpAwarded ?? 0)
              : 0;
            const ukupnoMisija = p.igracId === pobjednikId
              ? ishod?.ukupnoIskustvo?.poslije.ukupno
              : undefined;
            let ukupno = konacnoIskustvoZaVezu(
              typeof ukupnoMisija === 'number' ? ukupnoMisija + dnevniXpVeze : undefined,
              obracun?.poslije.ukupno,
              dnevniXpVeze,
            );
            const ukupnoIzBaze = p.igracId === covjekTreninga?.igracId
              && dnevniCiljTreninga
              && 'iskustvoUkupno' in dnevniCiljTreninga
              ? dnevniCiljTreninga.iskustvoUkupno
              : undefined;
            ukupno = iskustvoVezeNakonDnevnogCilja(ukupno, ukupnoIzBaze);
            if (ukupno === undefined && dnevniXpVeze > 0) {
              const bazaXp = obracun?.poslije.ukupno ?? stanje.iskustvoPrije.get(p.igracId);
              if (typeof bazaXp === 'number' && Number.isFinite(bazaXp)) {
                ukupno = bazaXp + dnevniXpVeze;
              }
            }
            zapamtiIskustvoVeze(aktivneVeze.dohvatiSocket(p.igracId), ukupno);
            // izadji može obrisati mapiranje prije ovog async upisa; i dalje pošalji kraj
            // dok igrač nije u drugoj partiji.
            const trenutnaPartija = partijaPoIgracu.get(p.igracId);
            if (trenutnaPartija === stanje.partijaId || trenutnaPartija === undefined) {
              aktivneVeze.dohvatiSocket(p.igracId)?.emit('partija:kraj', poruka);
            }
          }
        },
        () => {
          postavke.naPartijaZavrsila?.(stanje.partijaId);
          zakaziBrisanjeNakonSpremanja(stanje);
        },
      );
      return;
    }

    if (stanje.jePrivatna) {
      // HINT PR12: samoStatistika=true → misije se ionako ne obračunavaju; kontekst radi konzistentnosti.
      const privatneStatistike = new Map<string, ZapisStatistikeRijeci>(
        [...stanje.statistikeRijeci].map(([igracId, statistika]) => [
          igracId,
          zapisStatistikeZaStol(stanje, igracId, statistika),
        ]),
      );
      const privatniObracuni = new Map<string, ReturnType<typeof izracunajObracunIskustva>>();
      const privatniRezultati = plasmani.map((p) => {
        const nacinIspadanja = p.plasman === 1
          ? ('pobjednik' as const)
          : nacinIspadanjaZaIgraca(stanje, p.igracId);
        const obracun = nacinIspadanja === 'prekid'
          ? izracunajObracunIskustva(stanje.iskustvoPrije.get(p.igracId) ?? 0, [], 0)
          : izracunajObracunIskustva(
            stanje.iskustvoPrije.get(p.igracId) ?? 0,
            stanje.stavkeIskustva.get(p.igracId) ?? [],
            stanje.statistikeRijeci.get(p.igracId)?.najduziStreak ?? 0,
          );
        privatniObracuni.set(p.igracId, obracun);
        return {
          igracId: p.igracId,
          plasman: p.plasman as 1 | 2 | 3 | 4,
          bodovi: 0,
          eliminacije: 0,
          iskustvo: obracun.osvojenoIskustvo,
          nacinIspadanja,
        };
      });
      pokreniSpremanjeRezultata(
        stanje,
        () => zakljuciPartijuUBazi(stanje.partijaId, pobjednikId, privatniRezultati, stanje.mod, privatneStatistike, true, new Map(
          [...stanje.napredakDostignuca].map(([igracId, delta]) => [igracId, { delta }]),
        ), zavrsenoU, new Map(), kontekstMisijaZaStol(stanje)).then(async (agregati) => {
          await obavijestiPrvuIgruSudionicima(stanje, 'privatna');
          if (stanje.kodSobe) {
            postavke.naPrivatnaPartijaZavrsila?.(stanje.kodSobe, stanje.partijaId, pobjednikId, plasmani);
          }
          for (const p of plasmani) {
            zapamtiIskustvoVeze(
              aktivneVeze.dohvatiSocket(p.igracId),
              agregati.get(p.igracId)?.iskustvoUkupno,
            );
            const obracun = privatniObracuni.get(p.igracId);
            const poruka: KrajPartije = {
              partijaId: stanje.partijaId,
              prikazRezultataOdIso,
              serverVrijemeIso: new Date(sat.sada()).toISOString(),
              plasmani,
              mojNoviProsjek: 0,
              mojRang: null,
              mojeIskustvo: obracun && obracun.osvojenoIskustvo > 0 ? obracun : null,
              // Privatne partije ne ulaze u javnu ocjenu igre ni XP bonus ocjene.
              mojaOcjenaIgre: null,
              bonusOcjenaIgre: 0,
              novaDostignuca: agregati.get(p.igracId)?.novaDostignuca ?? [],
              kolekcija: kolekcijaZaKraj(stanje, p.igracId),
              mod: stanje.mod,
              pravila: stanje.pravila,
              spojeniDvoboj: stanje.spojeniDvoboj,
              kontekst: 'privatna',
              jePrivatna: true,
              kodSobe: stanje.kodSobe,
            };
            stanje.rezultatiKraja.set(p.igracId, poruka);
            // izadji može obrisati mapiranje prije ovog async upisa; i dalje pošalji kraj
            // dok igrač nije u drugoj partiji.
            const trenutnaPartija = partijaPoIgracu.get(p.igracId);
            if (trenutnaPartija === stanje.partijaId || trenutnaPartija === undefined) {
              aktivneVeze.dohvatiSocket(p.igracId)?.emit('partija:kraj', poruka);
            }
          }
        }),
      () => {
        postavke.naPartijaZavrsila?.(stanje.partijaId);
        zakaziBrisanjeNakonSpremanja(stanje);
      },
      );
      return;
    }

    dodajStavkuIskustva(stanje, pobjednikId, { vrsta: 'pobjeda', naziv: 'Pobjeda', kolicina: 1, poStavci: ISKUSTVO_POBJEDA, iskustvo: ISKUSTVO_POBJEDA });
    const obracuniIskustva = new Map<string, ReturnType<typeof izracunajObracunIskustva>>();
    const rezultatiZaUpis = plasmani.map((p) => {
      const nacinIspadanja = p.plasman === 1 ? ('pobjednik' as const) : nacinIspadanjaZaIgraca(stanje, p.igracId);
      const obracun = nacinIspadanja === 'prekid'
        ? izracunajObracunIskustva(stanje.iskustvoPrije.get(p.igracId) ?? 0, [], 0)
        : izracunajObracunIskustva(stanje.iskustvoPrije.get(p.igracId) ?? 0, stanje.stavkeIskustva.get(p.igracId) ?? [], stanje.statistikeRijeci.get(p.igracId)?.najduziStreak ?? 0);
      obracuniIskustva.set(p.igracId, obracun);
      return { igracId: p.igracId, plasman: p.plasman as 1 | 2 | 3 | 4, bodovi: p.bodovi, eliminacije: p.eliminacije, iskustvo: obracun.osvojenoIskustvo, nacinIspadanja };
    });
    stanje.razloziEliminacije.clear();

    const statistike = new Map<string, ZapisStatistikeRijeci>(
      [...stanje.statistikeRijeci].map(([igracId, statistika]) => [
        igracId,
        zapisStatistikeZaStol(stanje, igracId, statistika),
      ]),
    );

    const osnovniBrutoPoIgracu = new Map(
      [...obracuniIskustva].map(([igracId, obracun]) => [igracId, obracun.brutoIskustvo]),
    );

    pokreniSpremanjeRezultata(
      stanje,
      () => zakljuciPartijuUBazi(stanje.partijaId, pobjednikId, rezultatiZaUpis, stanje.mod, statistike, false, new Map(
        [...stanje.napredakDostignuca].map(([igracId, delta]) => [igracId, { delta }]),
      ), zavrsenoU, osnovniBrutoPoIgracu, kontekstMisijaZaStol(stanje)).then(async (agregati) => {
        await obavijestiPrvuIgruSudionicima(stanje, 'javna');
        const plasmaniSOcjenama = plasmani.map((p) => ({
          ...p,
          ocjenaIgre: agregati.get(p.igracId)?.ocjenaIgre ?? null,
        }));
        for (const p of plasmaniSOcjenama) {
          const agregat = agregati.get(p.igracId);
          const prosjek = agregat && agregat.odigrane > 0 ? agregat.bodoviUkupno / agregat.odigrane : 0;
          const socket = aktivneVeze.dohvatiSocket(p.igracId);
          if (agregat && socket) {
            if (stanje.mod === 'dva_igraca') {
              socket.data.odigrane1v1 = agregat.odigrane;
              socket.data.pobjede1v1 = agregat.pobjede;
              socket.data.bodovi1v1 = agregat.bodoviUkupno;
              socket.data.trenutniNiz1v1 = agregat.nizPoslije;
            } else if (stanje.mod === 'tri_igraca') {
              socket.data.odigrane3p = agregat.odigrane;
              socket.data.pobjede3p = agregat.pobjede;
              socket.data.bodovi3p = agregat.bodoviUkupno;
              socket.data.trenutniNiz3p = agregat.nizPoslije;
            } else {
              socket.data.odigrane = agregat.odigrane;
              socket.data.pobjede = agregat.pobjede;
              socket.data.bodoviUkupno = agregat.bodoviUkupno;
              socket.data.trenutniNiz4p = agregat.nizPoslije;
            }
            // PR09: osvježi univerzalni rang na socketu za sljedeći red/sobu.
            if (typeof agregat.rangBrojPartija === 'number') {
              socket.data.rangBrojPartija = agregat.rangBrojPartija;
              socket.data.rangSumaJedinica = agregat.rangSumaJedinica ?? 0;
            }
            zapamtiIskustvoVeze(socket, agregat.iskustvoUkupno);
          }
          const poruka: KrajPartije = {
            partijaId: stanje.partijaId,
            prikazRezultataOdIso,
            serverVrijemeIso: new Date(sat.sada()).toISOString(),
            plasmani: plasmaniSOcjenama,
            mojNoviProsjek: prosjek,
            mojRang: null,
            mojeIskustvo: (() => {
              const obracun = obracuniIskustva.get(p.igracId);
              if (!obracun) return null;
              const bonusNiza = agregat?.bonusPobjednickogNizaXp ?? 0;
              if (bonusNiza > 0) {
                obracun.stavke.push({ vrsta: 'pobjednicki_niz', naziv: `Pobjednički niz +${agregat?.bonusPobjednickogNizaPostotak ?? 0} %`, kolicina: 1, poStavci: null, iskustvo: bonusNiza });
                obracun.brutoIskustvo += bonusNiza;
                obracun.osvojenoIskustvo = Math.min(obracun.osvojenoIskustvo + bonusNiza, MAKSIMALNO_ISKUSTVO - obracun.prije.ukupno);
              }
              const bonusPostotak = agregat?.bonusOcjenaIgre ?? 0;
              if (bonusPostotak > 0) {
                const bonus = Math.round(obracun.osvojenoIskustvo * bonusPostotak / 100);
                obracun.stavke.push({ vrsta: 'streak', naziv: `Ocjena igre +${bonusPostotak} %`, kolicina: 1, poStavci: null, iskustvo: bonus });
                obracun.brutoIskustvo += bonus;
                obracun.osvojenoIskustvo = Math.min(obracun.osvojenoIskustvo + bonus, MAKSIMALNO_ISKUSTVO - obracun.prije.ukupno);
              }
              obracun.poslije = stanjeIskustva(obracun.prije.ukupno + obracun.osvojenoIskustvo);
              return obracun;
            })(),
            mojaOcjenaIgre: agregat?.ocjenaIgre ?? null,
            bonusOcjenaIgre: agregat?.bonusOcjenaIgre ?? 0,
            novaDostignuca: agregat?.novaDostignuca ?? [],
            pohvale: agregat?.pohvale?.length ? agregat.pohvale : undefined,
            mojaForma: agregat?.forma ?? undefined,
            mojNiz: agregat ? { prije: agregat.nizPrije, poslije: agregat.nizPoslije, najbolji: agregat.najboljiNiz } : undefined,
            kolekcija: kolekcijaZaKraj(stanje, p.igracId),
            // PR10: unlock na ukupnim javnim partijama (N2+N3+N4), ne na formatnom brojaču.
            mojDnk: agregat ? (() => {
              const odigrano = agregat.javnePartijeUkupno ?? agregat.odigrane;
              return {
                odigrano,
                preostaloDoOtkljucavanja: Math.max(0, 10 - odigrano),
                otkljucan: odigrano >= 10,
                upravoOtkljucan: odigrano === 10,
                prije: agregat.dnkPrije,
                poslije: agregat.dnkPoslije,
              };
            })() : undefined,
            promjeneMisija: agregat?.promjeneMisija,
            metrikeMisijaGosta: agregat?.metrikeMisijaGosta,
            ukupnoIskustvo: agregat?.ukupnoIskustvo,
            misijeStanjeVerzija: agregat?.misijeStanjeVerzija,
            mod: stanje.mod,
            pravila: stanje.pravila,
            spojeniDvoboj: stanje.spojeniDvoboj,
            kontekst: 'javna',
          };
          stanje.rezultatiKraja.set(p.igracId, poruka);
          // izadji može obrisati mapiranje prije ovog async upisa; i dalje pošalji kraj
          // dok igrač nije u drugoj partiji.
          const trenutnaPartija = partijaPoIgracu.get(p.igracId);
          if (trenutnaPartija === stanje.partijaId || trenutnaPartija === undefined) {
            socket?.emit('partija:kraj', poruka);
          }
        }
      }),
      () => {
        postavke.naPartijaZavrsila?.(stanje.partijaId);
        zakaziBrisanjeNakonSpremanja(stanje);
      },
    );
  }

  async function obavijestiPrvuIgruSudionicima(
    stanje: StanjeStola,
    kontekst: KontekstPartije,
  ): Promise<void> {
    if (kontekst === 'tutorial') return;
    try {
      await Promise.all(stanje.sudionici.map((sudionik) => mozdaObavijestiPrvuIgru({
        igracId: sudionik.igracId,
        jeGost: sudionik.vrsta === 'gost',
        jeBot: sudionik.upravljac === 'bot',
        izvorId: stanje.partijaId,
        kontekst: kontekst as 'javna' | 'privatna' | 'trening' | 'izazov',
        mod: stanje.mod,
      })));
    } catch (greska) {
      // Sandučic ne smije blokirati partija:kraj ni retry spremanja rezultata.
      console.error('sanducic:prva_igra nije uspjela', {
        partijaId: stanje.partijaId,
        kontekst,
        greska,
      });
    }
  }

  /** Brojač svih dovršenih igara + gost sažetak (O2). Za javnu/privatnu radi upis-partije. */
  async function obradiDovrseneIgreTreninga(stanje: StanjeStola): Promise<void> {
    try {
      await Promise.all(stanje.sudionici.map((sudionik) => obradiDovrsenuIgruSanducic({
        igracId: sudionik.igracId,
        jeBot: sudionik.upravljac === 'bot',
        izvorTip: 'trening',
        izvorId: stanje.partijaId,
        mod: stanje.mod,
      })));
    } catch (greska) {
      console.error('sanducic:dovrsene_igre trening nije uspio', {
        partijaId: stanje.partijaId,
        greska,
      });
    }
  }

  function nacinIspadanjaZaIgraca(
    stanje: StanjeStola,
    igracId: string,
  ): 'ne_znam' | 'istek' | 'mrtva_slova' | 'prekid' | 'kaladont' {
    const razlog = stanje.razloziEliminacije.get(igracId);
    if (razlog === 'ne_znam' || razlog === 'istek' || razlog === 'prekid' || razlog === 'kaladont') return razlog;
    return 'mrtva_slova';
  }

  function upravljacZaAnalitiku(stanje: StanjeStola, igracId: string | null | undefined): UpravljacOtvaranjaAnalitike | null {
    if (!igracId) return null;
    return stanje.sudionici.find((s) => s.igracId === igracId)?.upravljac ?? null;
  }

  function syncAnalitikaProzor(
    stanje: StanjeStola,
    dodatak: {
      status?: StatusOtvaranjaAnalitike;
      zatvorenoU?: Date | null;
      incidentPozicija?: 1 | 2 | 3 | null;
      incidentRijecUzrok?: string | null;
      incidentRazlog?: string | null;
      incidentAutorUpravljac?: UpravljacOtvaranjaAnalitike | null;
      incidentZrtvaUpravljac?: UpravljacOtvaranjaAnalitike | null;
    } = {},
  ): void {
    const prozor = stanje.analitikaProzor;
    if (!prozor) return;
    if (dodatak.status) prozor.status = dodatak.status;
    zabiljeziOtvaranjeAnalitike({
      igraId: stanje.partijaId,
      redniBrojOtvaranja: prozor.redniBroj,
      kontekst: stanje.kontekst,
      mod: stanje.mod,
      brojSudionika: stanje.sudionici.length,
      sustavskaRijec: prozor.sustavskaRijec,
      izvor: prozor.izvor,
      brojOdgovora: prozor.brojOdgovora,
      odgovor1: prozor.odgovor1,
      odgovor2: prozor.odgovor2,
      odgovor3: prozor.odgovor3,
      status: prozor.status,
      incidentPozicija: dodatak.incidentPozicija ?? null,
      incidentRijecUzrok: dodatak.incidentRijecUzrok ?? null,
      incidentRazlog: dodatak.incidentRazlog ?? null,
      incidentAutorUpravljac: dodatak.incidentAutorUpravljac ?? null,
      incidentZrtvaUpravljac: dodatak.incidentZrtvaUpravljac ?? null,
      dodijeljenoU: prozor.dodijeljenoU,
      zatvorenoU: dodatak.zatvorenoU ?? null,
    });
  }

  function otvoriAnalitikaProzor(
    stanje: StanjeStola,
    izvor: IzvorOtvaranjaAnalitike,
    sustavskaRijec: string | null,
    status: StatusOtvaranjaAnalitike = 'otvoren',
  ): void {
    if (stanje.analitikaProzor?.status === 'otvoren') {
      syncAnalitikaProzor(stanje, { status: 'nepotpuno', zatvorenoU: new Date(sat.sada()) });
    }
    stanje.analitikaOtvaranjaRedni += 1;
    stanje.analitikaProzor = {
      redniBroj: stanje.analitikaOtvaranjaRedni,
      brojOdgovora: 0,
      odgovor1: null,
      odgovor2: null,
      odgovor3: null,
      sustavskaRijec,
      izvor,
      status,
      dodijeljenoU: new Date(sat.sada()),
    };
    syncAnalitikaProzor(stanje, {
      status,
      zatvorenoU: status === 'otvoren' ? null : new Date(sat.sada()),
    });
    if (status !== 'otvoren') stanje.analitikaProzor = null;
  }

  function zabiljeziAnalitikaOdgovor(stanje: StanjeStola, rijec: string): void {
    const prozor = stanje.analitikaProzor;
    if (!prozor || prozor.status !== 'otvoren' || prozor.brojOdgovora >= 3) return;
    prozor.brojOdgovora += 1;
    if (prozor.brojOdgovora === 1) prozor.odgovor1 = rijec;
    else if (prozor.brojOdgovora === 2) prozor.odgovor2 = rijec;
    else prozor.odgovor3 = rijec;
  }

  function zatvoriAnalitikaProzorDrugim(stanje: StanjeStola): void {
    const prozor = stanje.analitikaProzor;
    if (!prozor || prozor.status !== 'otvoren') return;
    syncAnalitikaProzor(stanje, { status: 'zatvoren_drugim', zatvorenoU: new Date(sat.sada()) });
    stanje.analitikaProzor = null;
  }

  function zatvoriAnalitikaProzorRanimIncidentom(
    stanje: StanjeStola,
    razlog: string,
    autorId: string | null,
    zrtvaId: string,
  ): void {
    const prozor = stanje.analitikaProzor;
    if (!prozor || prozor.status !== 'otvoren') return;
    if (prozor.brojOdgovora < 1 || prozor.brojOdgovora > 3) return;
    const pozicija = prozor.brojOdgovora as 1 | 2 | 3;
    const uzrok =
      pozicija === 1 ? prozor.odgovor1 : pozicija === 2 ? prozor.odgovor2 : prozor.odgovor3;
    syncAnalitikaProzor(stanje, {
      status: 'rani_incident',
      zatvorenoU: new Date(sat.sada()),
      incidentPozicija: pozicija,
      incidentRijecUzrok: uzrok,
      incidentRazlog: razlog,
      incidentAutorUpravljac: upravljacZaAnalitiku(stanje, autorId),
      incidentZrtvaUpravljac: upravljacZaAnalitiku(stanje, zrtvaId),
    });
    stanje.analitikaProzor = null;
  }

  function mozdaZatvoriAnalitikaProzorTriOdgovora(stanje: StanjeStola): void {
    const prozor = stanje.analitikaProzor;
    if (!prozor || prozor.status !== 'otvoren' || prozor.brojOdgovora !== 3) return;
    syncAnalitikaProzor(stanje, { status: 'tri_odgovora_ok', zatvorenoU: new Date(sat.sada()) });
    stanje.analitikaProzor = null;
  }

  /**
   * Otvaranje runde (1. runda, nakon eliminacije ili kaladont-efekta): sustav - ne igrac - bira
   * rijec, sprjecavajuci namjestanje ishoda odabirom "zamke" za konkretnog protivnika.
  * Prijelaz od 8s ostavlja vrijeme za razlog eliminacije; timer poteza kreće nakon dodjele riječi.
   * napadac = igrac nakon kojeg sustav preuzima red (null za 1. rundu partije).
   */
  function zapocniIzborRijeciSustava(stanje: StanjeStola, napadac: string | null): void {
    const izvorniRok = stanje.izborUToku ? stanje.istekIzboraIso : null;
    const trajanje = postavke.trajanjeIzboraSustavaMs ?? (konfiguracija.NODE_ENV === 'test' ? 0 : TRAJANJE_IZBORA_SUSTAVA_MS);
    if (stanje.timerHandle) sat.otkazi(stanje.timerHandle);
    stanje.timerHandle = null;
    if (stanje.izborHandle) sat.otkazi(stanje.izborHandle); // moze se dogoditi ako netko napusti partiju dok sustav vec bira
    // #188: izračunaj sljedećeg prije brisanja napadača — ista formula kao objaviRijecSustava.
    const kandidatSljedeceg = napadac
      ? (sljedeciAktivni(stanje, napadac) ?? napadac)
      : stanje.naPotezuId;
    stanje.sljedeciNaPotezuId = stanje.aktivni.size >= 2 ? kandidatSljedeceg : null;
    stanje.izborUToku = true;
    stanje.napadacId = null;
    stanje.istekIzboraIso = izvorniRok || new Date(sat.sada() + trajanje).toISOString();
    povecajVerzijuStanja(stanje);
    const poruka: SustavBiraRijec = {
      istekIzboraIso: stanje.istekIzboraIso,
      serverVrijemeIso: new Date(sat.sada()).toISOString(),
      ...(stanje.sljedeciNaPotezuId
        ? { sljedeciNaPotezuId: stanje.sljedeciNaPotezuId }
        : {}),
      ...metaDogadaja(stanje),
    };
    io.to(SOBA_PARTIJE(stanje.partijaId)).emit('partija:sustav-bira-rijec', poruka);
    const delayMs = Math.max(0, Date.parse(stanje.istekIzboraIso) - sat.sada());
    const deadlineMedurunda = stanje.istekIzboraIso;
    zabiljeziServerskoOdbrojavanje({
      dogadaj: 'announce',
      partijaId: stanje.partijaId,
      kontekst: stanje.kontekst,
      faza: 'medurunda',
      deadlineIso: deadlineMedurunda,
      serverNowMs: sat.sada(),
      odgodaMs: trajanje,
    });
    zabiljeziServerskoOdbrojavanje({
      dogadaj: 'schedule',
      partijaId: stanje.partijaId,
      kontekst: stanje.kontekst,
      faza: 'medurunda',
      deadlineIso: deadlineMedurunda,
      serverNowMs: sat.sada(),
      odgodaMs: trajanje,
      delayMs,
    });
    const zakazanoUMs = sat.sada();
    const ocekivaniFireMs = zakazanoUMs + delayMs;
    stanje.izborHandle = sat.zakazi(() => {
      const fireMs = sat.sada();
      zabiljeziServerskoOdbrojavanje({
        dogadaj: 'fire',
        partijaId: stanje.partijaId,
        kontekst: stanje.kontekst,
        faza: 'medurunda',
        deadlineIso: deadlineMedurunda,
        serverNowMs: fireMs,
        kasnjenjeVsDeadlineMs: fireMs - Date.parse(deadlineMedurunda),
        kasnjenjeVsScheduleMs: fireMs - ocekivaniFireMs,
      });
      objaviRijecSustava(stanje, napadac);
    }, delayMs);
    objaviPromjenuPoteza(stanje);
  }

  function objaviRijecSustava(stanje: StanjeStola, napadac: string | null): void {
    if (stanje.zavrsena || prekiniPrazanPocetak(stanje)) return;
    const deadlineIso = stanje.istekIzboraIso || '';
    const fazaOdbrojavanja = stanje.runda === 0 ? 'pocetak' as const : 'medurunda' as const;
    const t0IzborMs = sat.sada();
    stanje.izborHandle = null;
    const tutorialPocetnaIgriva = stanje.kontekst === 'tutorial'
      && stanje.runda === 0
      && rjecnik.jePostojecaRijec(TUTORIAL_POCETNA_RIJEC)
      && rjecnik.grupeZa(TUTORIAL_POCETNA_RIJEC).every((grupa) => !stanje.iskoristeneGrupe.has(grupa))
      && rjecnik.imaSlobodnuRijecNa('uh', stanje.iskoristeneGrupe, stanje.dopusteneVrste);
    const odabir = tutorialPocetnaIgriva
      ? { rijec: TUTORIAL_POCETNA_RIJEC, izvor: 'sigurni_skup' as const }
      : rjecnik.nasumicnaPocetnaRijec(stanje.iskoristeneGrupe, stanje.dopusteneVrste);
    zabiljeziServerskoOdbrojavanje({
      dogadaj: 'izbor_rijeci',
      partijaId: stanje.partijaId,
      kontekst: stanje.kontekst,
      faza: fazaOdbrojavanja,
      deadlineIso,
      serverNowMs: sat.sada(),
      trajanjeIzborMs: sat.sada() - t0IzborMs,
    });
    if (!odabir) {
      stanje.zadnjiIzvorPocetne = 'nema_kandidata';
      otvoriAnalitikaProzor(stanje, 'nema_kandidata', null, 'zatvoren_drugim');
      // Rječnik iscrpljen: zakljuciPartiju očekuje ≤1 aktivnog. Ostale rangiraj kao
      // mrtva_slova_iskoristeno (bez nove runde), inače CI/simulacija ostane bez partija:kraj.
      const preostali = [...stanje.aktivni];
      for (let i = 1; i < preostali.length; i += 1) {
        const igracId = preostali[i]!;
        stanje.aktivni.delete(igracId);
        stanje.eliminirani.push(igracId);
        stanje.razloziEliminacije.set(igracId, 'mrtva_slova_iskoristeno');
        const plasman = stanje.aktivni.size + 1;
        povecajVerzijuStanja(stanje);
        const porukaElim: Eliminacija = {
          igracId,
          plasman,
          razlog: 'mrtva_slova_iskoristeno',
          bodZa: null,
          slova: null,
          rijecUzrok: null,
          iskustvo: null,
          ...metaDogadaja(stanje),
        };
        stanje.eliminacije.push(porukaElim);
        io.to(SOBA_PARTIJE(stanje.partijaId)).emit('partija:eliminacija', porukaElim);
      }
      zakljuciPartiju(stanje);
      return;
    }

    const autoRijec = odabir.rijec;
    stanje.zadnjiIzvorPocetne = odabir.izvor;
    otvoriAnalitikaProzor(stanje, odabir.izvor, autoRijec, 'otvoren');
    stanje.runda += 1;
    potrosiGrupe(stanje, autoRijec);
    const trazenaSlova = zadnjaDva(autoRijec);
    const naPotezu = napadac ? (sljedeciAktivni(stanje, napadac) ?? napadac) : stanje.naPotezuId;

    stanje.naPotezuId = naPotezu;
    noviTurnToken(stanje);
    stanje.trazenaSlova = trazenaSlova;
    stanje.zadnjaRijec = autoRijec;
    stanje.zadnjaRijecIgracId = null;
    stanje.zadnjaRijecVrsta = 'sustav_rijec';
    stanje.izborUToku = false;
    stanje.istekIzboraIso = null;
    stanje.sljedeciNaPotezuId = null;

    stanje.redniBroj += 1;
    spremiPotezAkoTreba(stanje, {
      runda: stanje.runda,
      redniBroj: stanje.redniBroj,
      igracId: null,
      vrsta: 'sustav_rijec',
      rijec: autoRijec,
      trazenaSlova: null,
      trajanjeMs: 0,
    });

    postaviTimer(stanje);
    povecajVerzijuStanja(stanje);
    const poruka: RundaOtvorena = {
      rijec: autoRijec,
      trazenaSlova,
      naPotezuId: naPotezu,
      turnToken: stanje.turnToken,
      istekPotezaIso: istekPotezaIso(stanje),
      timerAktivan: timerAktivanZaStol(stanje),
      serverVrijemeIso: new Date(sat.sada()).toISOString(),
      runda: stanje.runda,
      trajanjePotezaSek: trajanjePotezaSekZaKlijenta(stanje),
      ...metaDogadaja(stanje),
    };
    io.to(SOBA_PARTIJE(stanje.partijaId)).emit('partija:runda-otvorena', poruka);
    zabiljeziServerskoOdbrojavanje({
      dogadaj: 'runda_emit',
      partijaId: stanje.partijaId,
      kontekst: stanje.kontekst,
      faza: fazaOdbrojavanja,
      deadlineIso,
      serverNowMs: sat.sada(),
    });
    if (stanje.kontekst === 'tutorial' && stanje.runda === 1) {
      stanje.tutorialPauza = 'uvod';
      povecajVerzijuStanja(stanje);
    }
    // Tutorial treba snimku pauze odmah nakon otvaranja runde.
    if (stanje.kontekst === 'tutorial') posaljiStanjeSvima(stanje);
    objaviPromjenuPoteza(stanje);
    if (!stanje.tutorialPauza) mozdaPokreniTutorialPriliku(stanje);
  }

  /**
   * Jedini put potvrđene eliminacije: plasman, jedan uzročnik, jedan emit, rani upis.
   * Kaladont i obični razlozi prolaze ovuda (PR02).
   * // PR05: opcije.uzrocnikId forsira kredit (uspješan dokaz) ili null (vlastita mrtva / propali dokaz).
   * // PR05: odgodiNastavakRadiDokaza — Bruno napustio na potezu, Ana još dokazuje.
   */
  function primijeniPotvrdjenuEliminaciju(
    stanje: StanjeStola,
    igracId: string,
    razlog: RazlogEliminacije,
    kontekstPrekida?: Pick<PrekidUTijeku, 'bioNaPotezu' | 'napadacId'>,
    opcije?: {
      uzrocnikId?: string | null;
      odgodiNastavakRadiDokaza?: boolean;
      /** Ne otvaraj novu rundu nakon elim (npr. slijedi još jedna elim u istom zatvaranju dokaza). */
      preskociNastavak?: boolean;
      /**
       * Eksplicitna uzročna riječ za najopasnije (npr. uspješan dokaz: izvornaRijec, ne dokazana).
       * Ako nije zadana, koristi se zadnja odigrana nesistemska riječ.
       */
      rijecZaNajopasnije?: string | null;
    },
  ): void {
    if (stanje.zavrsena || !stanje.aktivni.has(igracId)) return;

    if (
      stanje.kontekst === 'tutorial'
      && stanje.tutorialPrilikaOdradena
      && stanje.sudionici.find((s) => s.igracId === igracId)?.upravljac === 'bot'
      && stanje.zadnjaRijecIgracId === covjekTutoriala(stanje)
    ) {
      stanje.tutorialPomocIzbacilaBota = true;
    }

    // Rani incident mrtvih slova zatvara se u obradi poteza prije ovog poziva.
    if (!razlog.startsWith('mrtva_slova')) zatvoriAnalitikaProzorDrugim(stanje);

    ponistiCekanjePovratka(stanje, igracId);
    stanje.zadnjiPotezi.delete(igracId);
    if (razlog === 'istek' && stanje.sudionici.find((s) => s.igracId === igracId)?.upravljac === 'bot') {
      brojIstekaBota += 1;
      const plan = namjerniIsteciBotova.get(stanje.partijaId);
      if (plan?.igracId === igracId && plan.turnToken === stanje.turnToken) brojNamjernihIstekaBota += 1;
    }
    if (namjerniIsteciBotova.get(stanje.partijaId)?.igracId === igracId) namjerniIsteciBotova.delete(stanje.partijaId);

    stanje.aktivni.delete(igracId);
    stanje.eliminirani.push(igracId);
    stanje.razloziEliminacije.set(igracId, razlog);

    // #188: najavljeni igrač napustio tijekom izbora — uskladi s tko će otvoriti rundu.
    if (stanje.izborUToku) {
      stanje.sljedeciNaPotezuId = uskladiSljedeciNaPotezuNakonIspadanja({
        izborUToku: true,
        aktivni: stanje.aktivni,
        poredak: stanje.sudionici.map((s) => s.igracId),
        trenutniSljedeci: stanje.sljedeciNaPotezuId,
        ispaoId: igracId,
        naPotezuId: stanje.naPotezuId,
      });
    }

    if (razlog === 'kaladont') {
      dodajNapredakDostignuca(stanje, igracId, { kaladontZrtve: 1 });
    }

    stanje.redniBroj += 1;
    const vrstaPoteza = razlog.startsWith('mrtva_slova')
      ? 'auto_kraj' as const
      : razlog === 'kaladont'
        ? 'kaladont' as const
        : (razlog as 'ne_znam' | 'istek' | 'prekid');
    spremiPotezAkoTreba(stanje, {
      runda: stanje.runda,
      redniBroj: stanje.redniBroj,
      igracId,
      vrsta: vrstaPoteza,
      rijec: null,
      trazenaSlova: stanje.trazenaSlova,
      trajanjeMs: razlog.startsWith('mrtva_slova') || razlog === 'kaladont'
        ? 0
        : sat.sada() - stanje.vrijemePocetkaPotezaMs,
    });

    // napadac nikad nije sam eliminirani igrac (npr. otvarač runde koji istekne prije ijedne riječi)
    const bioNaPotezuKodPrekida = kontekstPrekida?.bioNaPotezu ?? igracId === stanje.naPotezuId;
    const jeSamoeliminacijaIzvanPoteza = razlog === 'prekid' && !bioNaPotezuKodPrekida; // RS-10
    let napadac: string | null;
    if (opcije && 'uzrocnikId' in opcije) {
      // PR05: eksplicitno — cement/propali dokaz = null; uspješan dokaz = Ana.
      napadac = opcije.uzrocnikId ?? null;
    } else if (jeSamoeliminacijaIzvanPoteza) {
      napadac = null;
    } else if (razlog === 'prekid' && kontekstPrekida) {
      napadac = kontekstPrekida.napadacId;
    } else {
      napadac = stanje.napadacId;
    }
    // Nikad kredit samom sebi (vlastita mrtva u dokazi_nastavak).
    if (napadac === igracId) napadac = null;

    // PR05→PR12/13: propali dokaz i vlastita mrtva ne daju Lovac/Slijepa ni XP eliminacije.
    const stavkaEliminacije = stanje.politika.dajeNapredak && napadac
      ? { vrsta: 'eliminacije' as const, naziv: 'Eliminacija', kolicina: 1, poStavci: ISKUSTVO_ELIMINACIJA, iskustvo: ISKUSTVO_ELIMINACIJA }
      : null;
    if (napadac) {
      stanje.eliminacijeBrojac.set(napadac, (stanje.eliminacijeBrojac.get(napadac) ?? 0) + 1);
      dodajNapredakDostignuca(stanje, napadac, {
        izazvaneEliminacije: 1,
        ...(razlog.startsWith('mrtva_slova') ? { mrtvaSlovaEliminacije: 1 } : {}),
      });
      dodajStavkuIskustva(stanje, napadac, stavkaEliminacije!);
    }

    const plasman = stanje.aktivni.size + 1;
    povecajVerzijuStanja(stanje);
    // Žrtva je već maknuta iz aktivni — predvidi terminal (uklj. rani stop Trening/Izazov).
    const eliminiranJeCovjek =
      stanje.sudionici.find((s) => s.igracId === igracId)?.upravljac === 'covjek';
    const imaAktivnogCovjeka = [...stanje.aktivni].some(
      (id) => stanje.sudionici.find((s) => s.igracId === id)?.upravljac === 'covjek',
    );
    const raniStopBezCovjeka =
      (stanje.kontekst === 'trening' || stanje.kontekst === 'izazov' || stanje.kontekst === 'tutorial')
      && eliminiranJeCovjek
      && !imaAktivnogCovjeka;
    // Nepovratna odluka o završetku — usklađeno s stvarnim zakljuci u ovoj funkciji /
    // pozivatelju (≤1 aktivan; rani stop bez preskociNastavak dokaz-puta).
    const partijaZavrsava =
      stanje.aktivni.size <= 1
      || (raniStopBezCovjeka && !opcije?.preskociNastavak);
    const poruka: Eliminacija = {
      igracId,
      plasman,
      razlog,
      bodZa: napadac,
      slova: razlog.startsWith('mrtva_slova') ? stanje.trazenaSlova : null,
      rijecUzrok: razlog.startsWith('mrtva_slova') || razlog === 'kaladont' ? stanje.zadnjaRijec : null,
      iskustvo: stavkaEliminacije,
      ...(partijaZavrsava ? { partijaZavrsava: true } : {}),
      ...metaDogadaja(stanje),
    };
    stanje.eliminacije.push(poruka);
    upisiPotvrdjeniRaniPoraz(stanje, igracId, plasman, razlog);

    // Najopasnije riječi: samo odigrana (nesistemska) uzročna riječ; brojimo sve žrtve.
    // Uspješan dokaz: zadnjaRijec je već dokazana riječ — kredit ide na dokaz.izvornaRijec.
    const jePrekidIzvanPoteza = razlog === 'prekid' && !bioNaPotezuKodPrekida;
    const rijecZaNajopasnije = opcije?.rijecZaNajopasnije
      ?? (stanje.zadnjaRijecVrsta === 'rijec' ? stanje.zadnjaRijec : null);
    // Tutorial je onboarding, ne javna statistika najopasnijih riječi.
    // Upis s kontekstom `tutorial` ruši završni retry ako enum još nema tu vrijednost.
    if (!jePrekidIzvanPoteza && rijecZaNajopasnije && stanje.kontekst !== 'tutorial') {
      const zrtvaId = igracId.startsWith('racunalo-') ? null : igracId;
      const zapisEliminacije: ZapisEliminacijePoRijeci = {
        partijaId: stanje.partijaId,
        redniBroj: stanje.redniBroj,
        kontekst: stanje.kontekst,
        rijec: rijecZaNajopasnije,
        razlog,
        zrtvaId,
      };
      const stavkaElim = { zapis: zapisEliminacije, uspio: false };
      stanje.zapisiEliminacijaZaOsigurati.push(stavkaElim);
      stanje.upisiPotezaUTijeku.push(
        zapisiEliminacijuPoRijeci(zapisEliminacije)
          .then(() => { stavkaElim.uspio = true; })
          .catch(() => undefined),
      );
    }

    io.to(SOBA_PARTIJE(stanje.partijaId)).emit('partija:eliminacija', poruka);
    const eliminacijaId = `${stanje.partijaId}:${stanje.eliminacije.length}`;
    postavke.naEliminacijuZaBotove?.(
      stanje.partijaId,
      stanje.kontekst,
      igracId,
      napadac,
      stanje.sudionici.map((s) => ({ igracId: s.igracId, upravljac: s.upravljac })),
      eliminacijaId,
      razlog,
    );

    if (stanje.politika.dajeNapredak && razlog !== 'prekid') {
      const obracun = izracunajObracunIskustva(
        stanje.iskustvoPrije.get(igracId) ?? 0,
        stanje.stavkeIskustva.get(igracId) ?? [],
        stanje.statistikeRijeci.get(igracId)?.najduziStreak ?? 0,
      );
      aktivneVeze.dohvatiSocket(igracId)?.emit('iskustvo:obracun', { partijaId: stanje.partijaId, mojeIskustvo: obracun });
    }

    if (opcije?.preskociNastavak) return;

    // Zagrijavanje / Izazov: čim ispadne jedini čovjek, ne čekaj bot-vs-bot do kraja.
    if (raniStopBezCovjeka) {
      sabijPreostaleZaRaniStop(stanje);
      if (stanje.kontekst === 'tutorial' && !stanje.tutorialIspadanjeOdradena) {
        stanje.tutorialOdgodiZakljucak = true;
        const covjekId = covjekTutoriala(stanje);
        const prviPotez = Boolean(covjekId && (stanje.statistikeRijeci.get(covjekId)?.prihvaceniPotezi ?? 0) === 1 && !stanje.tutorialCestitkaOdradena);
        postaviTutorialPauzu(stanje, prviPotez ? 'cestitka' : 'ispadanje');
        return;
      }
      zakljuciPartiju(stanje);
      return;
    }

    // Sigurno mjesto za završetak: nakon svih obveznih prijelaza ovog događaja.
    const odluka = odlukaNakonEliminacije({
      brojAktivnih: stanje.aktivni.size,
      razlog,
      zrtvaId: igracId,
      uzrocnikId: napadac,
      naPotezuId: stanje.naPotezuId,
      bioNaPotezu: bioNaPotezuKodPrekida,
      jeSamoeliminacijaIzvanPoteza,
      odgodiNastavakRadiDokaza: opcije?.odgodiNastavakRadiDokaza,
    });

    if (stanje.kontekst === 'tutorial' && !stanje.tutorialIspadanjeOdradena && odluka.vrsta !== 'nista') {
      stanje.tutorialOdgodjenaRadnja = odluka;
      if (odluka.vrsta === 'zakljuci') stanje.tutorialOdgodiZakljucak = true;
      const covjekId = covjekTutoriala(stanje);
      const prviPotez = Boolean(covjekId && (stanje.statistikeRijeci.get(covjekId)?.prihvaceniPotezi ?? 0) === 1 && !stanje.tutorialCestitkaOdradena);
      postaviTutorialPauzu(stanje, prviPotez ? 'cestitka' : 'ispadanje');
      return;
    }

    izvrsiNastavakEliminacije(stanje, odluka);
  }

  function eliminirajIgraca(
    stanje: StanjeStola,
    igracId: string,
    razlog: RazlogEliminacije,
    kontekstPrekida?: Pick<PrekidUTijeku, 'bioNaPotezu' | 'napadacId'>,
    opcije?: {
      uzrocnikId?: string | null;
      odgodiNastavakRadiDokaza?: boolean;
      preskociNastavak?: boolean;
      rijecZaNajopasnije?: string | null;
    },
  ): void {
    if (
      stanje.kontekst === 'tutorial'
      && !stanje.zavrsena
      && !stanje.tutorialIspadanjeOdradena
      && stanje.aktivni.has(igracId)
    ) {
      if (!stanje.tutorialOdgodjenaEliminacija) {
        stanje.tutorialOdgodjenaEliminacija = { igracId, razlog, kontekstPrekida, opcije };
      }
      if (!stanje.tutorialPauza) {
        const covjekId = covjekTutoriala(stanje);
        const prviPotez = Boolean(
          covjekId
          && (stanje.statistikeRijeci.get(covjekId)?.prihvaceniPotezi ?? 0) === 1
          && !stanje.tutorialCestitkaOdradena,
        );
        postaviTutorialPauzu(stanje, prviPotez ? 'cestitka' : 'ispadanje');
      }
      return;
    }
    primijeniPotvrdjenuEliminaciju(stanje, igracId, razlog, kontekstPrekida, opcije);
  }

  /**
   * PR05: otvori dokaz Ani. Bruno ostaje aktivan osim ako je već potvrđen napuštanjem.
   * // PR05: ne raditi ovo na svaku prihvaćenu riječ — samo Ne znam / istek / napusti na potezu.
   * // PR05→PR07: novi turnToken; bot dokazivač smije odigrati nakon vlastite riječi.
   */
  function otvoriDokazNastavka(
    stanje: StanjeStola,
    cekateljId: string,
    razlogOtvaranja: RazlogOtvaranjaDokaza,
    cekateljVecIspao: boolean,
  ): void {
    const autorId = stanje.napadacId;
    if (!autorId || !stanje.zadnjaRijec || !stanje.trazenaSlova) return;
    if (!stanje.aktivni.has(autorId)) return;
    // Jedan izazov odjednom; dvostruko Ne znam / stari token ne mijenjaju fazu.
    if (stanje.dokaz) return;

    if (stanje.timerHandle) {
      sat.otkazi(stanje.timerHandle);
      stanje.timerHandle = null;
    }

    const izazovId = randomUUID();
    const pocetakMs = sat.sada();
    stanje.dokaz = {
      izazovId,
      izvornaRijec: stanje.zadnjaRijec,
      trazenaSlova: stanje.trazenaSlova,
      autorId,
      cekateljId,
      razlogOtvaranja,
      cekateljVecIspao,
      pocetakMs,
    };
    stanje.naPotezuId = autorId;
    noviTurnToken(stanje);
    postaviTimer(stanje);

    const snimka = snimkaDokazaZaKlijenta(stanje)!;
    povecajVerzijuStanja(stanje);
    const poruka: DokazZatrazen = {
      partijaId: stanje.partijaId,
      izazovId,
      autorId,
      cekateljId,
      izvornaRijec: stanje.zadnjaRijec,
      trazenaSlova: stanje.trazenaSlova,
      razlogOtvaranja,
      cekateljVecIspao,
      turnToken: stanje.turnToken,
      istekPotezaIso: snimka.istekPotezaIso,
      serverVrijemeIso: new Date(sat.sada()).toISOString(),
      naPotezuId: autorId,
      trajanjePotezaSek: trajanjePotezaSekZaKlijenta(stanje),
      dogadajId: randomUUID(),
      verzijaStanja: stanje.verzijaStanja,
    };
    // Odvojeno od partija:eliminacija — Bruno na Ne znam još nije ispao.
    io.to(SOBA_PARTIJE(stanje.partijaId)).emit('dokaz:zatrazen', poruka);
    posaljiStanjeSvima(stanje);
    objaviPromjenuPoteza(stanje);
  }

  /**
   * PR05: uspješan dokaz — Bruno ispada (ako već nije), Anin kredit, uvijek nova sistemska.
   * Kaladont/kalodont kao dokaz: jedna eliminacija Brunе, BEZ ponovne KA-ZNA obrade.
   */
  function zakljuciDokazUspjehom(stanje: StanjeStola): void {
    const dokaz = stanje.dokaz;
    if (!dokaz) return;
    const ishod = ishodDokaza({
      uspjeh: true,
      autorId: dokaz.autorId,
      cekateljId: dokaz.cekateljId,
      cekateljVecIspao: dokaz.cekateljVecIspao,
    });
    // Sidro uvijek = čekač (Bruno): prvi aktivni iza njega dobiva sistemsku — ne nastavak s dokazane riječi.
    const sidro = ishod.sidroNoveRundeId;
    stanje.dokaz = null;
    if (stanje.timerHandle) {
      sat.otkazi(stanje.timerHandle);
      stanje.timerHandle = null;
    }

    if (ishod.zrtvaId && stanje.aktivni.has(ishod.zrtvaId)) {
      eliminirajIgraca(stanje, ishod.zrtvaId, 'ne_znam', undefined, {
        uzrocnikId: ishod.uzrocnikId,
        // Ne koristi default sidro=uzročnik; runda ide iza Brunе.
        preskociNastavak: true,
        // Kredit najopasnijih: riječ koju Bruno nije nastavio, ne dokazana riječ.
        rijecZaNajopasnije: dokaz.izvornaRijec,
      });
      if (stanje.zavrsena) return;
      if (stanje.aktivni.size <= 1) {
        zakljuciPartiju(stanje);
        return;
      }
      zapocniIzborRijeciSustava(stanje, sidro);
      return;
    }

    // Bruno već ispao napuštanjem — kredit Ani tek SADA (ne pri samom prekidu).
    // Bugbot: NE re-emitaj partija:eliminacija (klijent bi dodao drugi red → lažni kraj).
    // Umjesto toga zakrpi snimku i pošalji partija:stanje (reconnect + živi stol vide bodZa).
    if (ishod.uzrocnikId) {
      const stavka = stanje.politika.dajeNapredak
        ? {
            vrsta: 'eliminacije' as const,
            naziv: 'Eliminacija',
            kolicina: 1,
            poStavci: ISKUSTVO_ELIMINACIJA,
            iskustvo: ISKUSTVO_ELIMINACIJA,
          }
        : null;
      if (stanje.politika.dajeNapredak) {
        stanje.eliminacijeBrojac.set(
          ishod.uzrocnikId,
          (stanje.eliminacijeBrojac.get(ishod.uzrocnikId) ?? 0) + 1,
        );
        dodajNapredakDostignuca(stanje, ishod.uzrocnikId, { izazvaneEliminacije: 1 });
        dodajStavkuIskustva(stanje, ishod.uzrocnikId, stavka!);
      }
      for (let i = stanje.eliminacije.length - 1; i >= 0; i -= 1) {
        const elim = stanje.eliminacije[i]!;
        if (elim.igracId !== dokaz.cekateljId) continue;
        if (elim.bodZa != null) break;
        stanje.eliminacije[i] = {
          ...elim,
          bodZa: ishod.uzrocnikId,
          iskustvo: stavka,
        };
        break;
      }
      posaljiStanjeSvima(stanje);
    }
    if (stanje.aktivni.size <= 1) {
      zakljuciPartiju(stanje);
      return;
    }
    zapocniIzborRijeciSustava(stanje, sidro);
  }

  /**
   * PR05: konačni odlazak (izadji ili istek 10 s tolerancije).
   * - Bruno na potezu + aktivan autor → potvrdi Brunin prekid BEZ kredita, zatim otvori dokaz Ani.
   * - Ana u dokazu → neuspjeh dokaza.
   * - Bruno već čeka u dokazu → samo njegov odlazak; izazov ostaje (cekateljVecIspao=true).
   * - Ostalo → redovna eliminacija prekidom.
   * // PR05: Ne znam != napusti — Ne znam nikad ne upisuje odlazak.
   */
  function obradiPotvrdeniOdlazak(
    stanje: StanjeStola,
    igracId: string,
    kontekstPrekida: Pick<PrekidUTijeku, 'bioNaPotezu' | 'napadacId'>,
  ): void {
    if (kontekstPrekida.bioNaPotezu) oznaciZavrsenRedovniPotez(stanje, igracId);
    // Autor dokazuje pa napušta → neuspjeh (Bruno ostaje ako je aktivan).
    if (stanje.dokaz && igracId === stanje.dokaz.autorId) {
      zakljuciDokazNeuspjehom(stanje, 'prekid');
      return;
    }

    // Čekač napušta tijekom već otvorenog dokaza — samo stvarni odlazak; izazov ima jednu konačnu odluku.
    if (stanje.dokaz && igracId === stanje.dokaz.cekateljId) {
      stanje.dokaz.cekateljVecIspao = true;
      eliminirajIgraca(stanje, igracId, 'prekid', kontekstPrekida, {
        uzrocnikId: null,
        odgodiNastavakRadiDokaza: true,
      });
      // Ana i dalje dokazuje; stol ostaje u dokazu.
      if (!stanje.zavrsena && stanje.dokaz && stanje.aktivni.has(stanje.dokaz.autorId)) {
        posaljiStanjeSvima(stanje);
        objaviPromjenuPoteza(stanje);
      } else if (!stanje.zavrsena && stanje.dokaz) {
        // Nema autora — zatvori izazov prema preostalim aktivnima.
        zakljuciDokazNeuspjehom(stanje, 'prekid');
      }
      return;
    }

    // Bruno na običnom potezu, ima autora → prekid + dokaz (kredit tek ako Ana uspije).
    const naObicnom =
      !stanje.dokaz
      && !stanje.izborUToku
      && kontekstPrekida.bioNaPotezu
      && trebaOtvoritiDokaz({
        pravilnik: stanje.pravila,
        fazaJeObicanPotez: true,
        autorId: kontekstPrekida.napadacId,
        autorJosAktivan: !!kontekstPrekida.napadacId && stanje.aktivni.has(kontekstPrekida.napadacId),
        igracNaPotezuId: stanje.naPotezuId,
        dogadajIgracId: igracId,
      });

    if (naObicnom) {
      eliminirajIgraca(stanje, igracId, 'prekid', kontekstPrekida, {
        uzrocnikId: null,
        odgodiNastavakRadiDokaza: true,
      });
      if (stanje.zavrsena) return;
      const autorId = kontekstPrekida.napadacId;
      if (autorId && stanje.aktivni.has(autorId)) {
        // napadacId mora ostati autor za snimku dokaza.
        stanje.napadacId = autorId;
        otvoriDokazNastavka(stanje, igracId, 'prekid_na_potezu', true);
      }
      return;
    }

    // Treći izvan poteza / klasik / ka_zna / bez autora — redovni prekid.
    eliminirajIgraca(stanje, igracId, 'prekid', kontekstPrekida);
  }

  /** PR05: neuspjeh dokaza — samo Ana ispada, Bruno ostaje (ako je još aktivan), bez kredita. */
  function zakljuciDokazNeuspjehom(
    stanje: StanjeStola,
    razlog: 'ne_znam' | 'istek' | 'prekid',
  ): void {
    const dokaz = stanje.dokaz;
    if (!dokaz) return;
    const ishod = ishodDokaza({
      uspjeh: false,
      autorId: dokaz.autorId,
      cekateljId: dokaz.cekateljId,
      cekateljVecIspao: dokaz.cekateljVecIspao,
    });
    const sidro = ishod.sidroNoveRundeId;
    stanje.dokaz = null;
    if (stanje.timerHandle) {
      sat.otkazi(stanje.timerHandle);
      stanje.timerHandle = null;
    }

    // neuspjeh: zrtva je uvijek autor (Ana).
    const zrtvaId = ishod.vrsta === 'neuspjeh' ? ishod.zrtvaId : dokaz.autorId;
    if (stanje.aktivni.has(zrtvaId)) {
      eliminirajIgraca(stanje, zrtvaId, razlog, undefined, {
        uzrocnikId: null,
        preskociNastavak: true,
      });
      if (stanje.zavrsena) return;
      if (stanje.aktivni.size <= 1) {
        zakljuciPartiju(stanje);
        return;
      }
      zapocniIzborRijeciSustava(stanje, sidro);
      return;
    }

    // Autor već vani — zatvori izazov; ako nema aktivnih, kraj bez pobjednika.
    if (stanje.aktivni.size <= 1) {
      zakljuciPartiju(stanje);
      return;
    }
    zapocniIzborRijeciSustava(stanje, sidro);
  }

  function obradiPrihvacenPotez(
    stanje: StanjeStola,
    igracId: string,
    rijecNormalizirana: string,
    izvorniSocket?: KaladontSocket,
  ): void {
    const trazenaSlovaZaOvajPotez = stanje.trazenaSlova!;
    oznaciZavrsenRedovniPotez(stanje, igracId);
    const trajanjeMs = sat.sada() - stanje.vrijemePocetkaPotezaMs;
    const prethodniNapadacId = stanje.napadacId;
    const sudionik = stanje.sudionici.find((stavka) => stavka.igracId === igracId);
    const gamifikacijaAktivna = stanje.politika.dajeDostignucaIKolekcije;
    const kolekcijaAktivna = gamifikacijaAktivna || (stanje.politika.zapisujeKolekcijuTreninga && sudionik?.upravljac === 'covjek');
    const prikazujeStreak = gamifikacijaAktivna || stanje.kontekst === 'izazov';
    const trenutniStreak = prikazujeStreak ? (stanje.streakovi.get(igracId) ?? 0) + 1 : 0;
    if ((stanje.kontekst === 'trening' || stanje.kontekst === 'tutorial') && sudionik?.upravljac === 'covjek') zakaziNeaktivnostTreninga(stanje);
    if (prikazujeStreak) stanje.streakovi.set(igracId, trenutniStreak);
    const statistikaPoteza = stanje.statistikeRijeci.get(igracId)!;
    statistikaPoteza.prihvaceniPotezi += 1;
    if (
      stanje.kontekst === 'tutorial'
      && igracId === covjekTutoriala(stanje)
      && stanje.tutorialPrvaRijecMs == null
    ) {
      stanje.tutorialPrvaRijecMs = sat.sada();
    }
    const trajanjePotezaMs = Math.max(0, trajanjeMs);
    statistikaPoteza.ukupnoTrajanjePrihvaceniPoteziMs += trajanjePotezaMs;
    if (trajanjePotezaMs > 0) {
      statistikaPoteza.najbrziPrihvaceniPotezMs = statistikaPoteza.najbrziPrihvaceniPotezMs === null
        ? trajanjePotezaMs
        : Math.min(statistikaPoteza.najbrziPrihvaceniPotezMs, trajanjePotezaMs);
    }
    const grupe = rjecnik.grupeZa(rijecNormalizirana);
    const frekvencija = rjecnik.frekvencijaZa?.(rijecNormalizirana);
    const grupeIgraca = stanje.grupeSNagradom.get(igracId) ?? new Map<string, number | null>();
    stanje.grupeSNagradom.set(igracId, grupeIgraca);
    const kolekcijskeGrupePrije = new Set([...grupeIgraca.keys()].map(kolekcijskiKljucGrupe));
    const noveGrupe = kolekcijaAktivna ? grupe.filter((grupa) => !grupeIgraca.has(grupa)) : [];
    const grupeZaDostignucaIgraca = stanje.grupeZaDostignuca.get(igracId) ?? new Set<string>();
    const noveGrupeZaDostignuca = gamifikacijaAktivna ? grupe.filter((grupa) => !grupeZaDostignucaIgraca.has(grupa)) : [];
    const brojGrafema = grafemi(rijecNormalizirana).length;
    // PR03: činjenice Izazova izvan dajeDostignucaIKolekcije (inače bi duge/rijetke ostale 0).
    if (stanje.kontekst === 'izazov' && !stanje.dokaz) {
      const stop = postavke.naIzazovPrihvacenPotez?.({
        partijaId: stanje.partijaId,
        igracId,
        rijecNormalizirana,
        brojGrafema,
        frekvencija,
        uspjesanDokaz: false,
      });
      if (stop && stop.zaustavi) stanje.izazovPendingStopRazlog = stop.razlog;
    }
    const rijetkaTier = frekvencija === 0 && brojGrafema >= 4 ? 0 : typeof frekvencija === 'number' && frekvencija <= 9 ? 1 : typeof frekvencija === 'number' && frekvencija <= 99 ? 2 : null;
    // Snapshot prije upisa — inače izracunajNagraduZaRijec ne vidi nove grupe (#189).
    const vecNagradeneGrupePrijePoteza = new Set(grupeIgraca.keys());
    for (const grupa of noveGrupe) grupeIgraca.set(grupa, rijetkaTier);
    const duljinaZaOznaku = tierDuljineIskustva(rijecNormalizirana);
    const rijetkostZaOznaku = tierRijetkostiIskustva(frekvencija, brojGrafema);
    const noveGrupeKolekcije = stanje.noveGrupeKolekcije.get(igracId) ?? new Map<string, MetapodatakOtkljucanjaKolekcije>();
    for (const grupa of noveGrupe) {
      if (noveGrupeKolekcije.has(grupa)) continue;
      noveGrupeKolekcije.set(grupa, {
        odigraniOblik: rijecNormalizirana,
        duljina: duljinaZaOznaku,
        rijetkost: rijetkostZaOznaku,
      });
    }
    if (kolekcijaAktivna) stanje.noveGrupeKolekcije.set(igracId, noveGrupeKolekcije);
    const noveOsnovneRijeci = [...new Set(noveGrupe
      .filter((grupa) => !kolekcijskeGrupePrije.has(kolekcijskiKljucGrupe(grupa)))
      .map(osnovnaRijecIzGrupe))];
    const stavkePotezaIskustva: StavkaIskustva[] = [];
    let noviDugiOblik = false;
    let noviRijetkiOblik = false;
    let nagrada: PrihvacenPotez['nagrada'] = null;
    if (gamifikacijaAktivna) {
      const statistika = stanje.statistikeRijeci.get(igracId)!;
      statistika.najduziStreak = Math.max(statistika.najduziStreak, trenutniStreak);
      if (brojGrafema >= PRAGOVI_DULJINE.jakoDuga) statistika.upisaneJakoDugeRijeci += 1;
      else if (brojGrafema >= PRAGOVI_DULJINE.srednjeDuga) statistika.upisaneSrednjeDugeRijeci += 1;
      else if (brojGrafema >= PRAGOVI_DULJINE.duga) statistika.upisaneDugeRijeci += 1;
      if (brojGrafema > statistika.najduzaRijecGrafemi) {
        statistika.najduzaRijec = rijecNormalizirana;
        statistika.najduzaRijecGrafemi = brojGrafema;
      }
      const pocetak = prvaDva(rijecNormalizirana);
      if (pocetak.length > 0) statistika.razlicitiPoceci.add(pocetak);
      if (frekvencija !== undefined && frekvencija !== null) {
        const tier = frekvencija === 0 && brojGrafema >= 4 ? 0 : frekvencija <= 9 ? 1 : frekvencija <= 99 ? 2 : null;
        if (tier !== null) {
          statistika.prihvaceneRijetkeRijeci += 1;
          if (tier === 0) statistika.prihvaceneJakoRijetkeRijeci += 1;
          if (brojGrafema >= PRAGOVI_DULJINE.duga) statistika.dugeIRijetkeRijeci += 1;
        }
        // Rijetka grdosija: isti prihvaćeni potez je dugačak i bilo kojeg tiera rijetkosti, uključujući 0.
        // Provjera je !== null (tier 0 nije truthy). Skup oblika ide u završni obračun, ne u brojač usred igre.
        // Isti normalizirani oblik ne ulazi dvaput. Ne uključuje bota, gosta ni sustavsku početnu riječ.
        if (
          sudionik
          && primaProfilnuGamifikacijuUIgri(sudionik)
          && (sudionik.vrsta === 'registriran' || sudionik.vrsta === 'admin')
          && brojGrafema >= PRAGOVI_DULJINE.duga
          && tier !== null
        ) {
          statistika.kvalificiraneDugeRijetkeRijeci.add(rijecNormalizirana);
        }
        const grupeZaStatistiku = tier === 0 ? statistika.otkriveneJakoRijetkeGrupe : tier === 1 ? statistika.otkriveneSrednjeRijetkeGrupe : tier === 2 ? statistika.otkriveneRijetkeGrupe : null;
        if (tier !== null && grupeZaStatistiku) {
          for (const grupa of noveGrupeZaDostignuca) grupeZaStatistiku.add(grupa);
          if (statistika.najrjedaTier === null || tier <= statistika.najrjedaTier) {
            statistika.najrjedaTier = Math.min(statistika.najrjedaTier ?? tier, tier);
            statistika.najrjedaRijec = rijecNormalizirana;
            statistika.najrjedaRijecFrekvencija = frekvencija;
          }
        }
      }
      const rijecJeDuga = brojGrafema >= PRAGOVI_DULJINE.duga;
      for (const grupa of noveGrupeZaDostignuca) grupeZaDostignucaIgraca.add(grupa);
      stanje.grupeZaDostignuca.set(igracId, grupeZaDostignucaIgraca);
      const grupeZaZapis = stanje.noveGrupeSNagradom.get(igracId) ?? new Map<string, number | null>();
      for (const grupa of noveGrupeZaDostignuca) grupeZaZapis.set(grupa, rijetkaTier);
      stanje.noveGrupeSNagradom.set(igracId, grupeZaZapis);
      dodajNapredakDostignuca(stanje, igracId, {
        dugeRijeci: rijecJeDuga ? 1 : 0,
        rijetkeLeksemskeGrupe: rijetkaTier === null ? 0 : noveGrupeZaDostignuca.length,
        najduziStreak: trenutniStreak,
      });
      if (rijecJeDuga || rijetkaTier !== null) {
        const postojeca = statistika.otkljucaneRijeci.get(rijecNormalizirana);
        noviDugiOblik = rijecJeDuga && (postojeca?.dugaTier === undefined || postojeca.dugaTier === null);
        noviRijetkiOblik = rijetkaTier !== null && (postojeca?.rijetkaTier === undefined || postojeca.rijetkaTier === null);
        statistika.otkljucaneRijeci.set(rijecNormalizirana, {
          jakoDuga: Boolean(postojeca?.jakoDuga || brojGrafema >= PRAGOVI_DULJINE.jakoDuga),
          jakoRijetka: Boolean(postojeca?.jakoRijetka || rijetkaTier === 0),
          dugaTier: brojGrafema >= 15 ? 2 : brojGrafema >= 12 ? 1 : brojGrafema >= 10 ? 0 : postojeca?.dugaTier ?? null,
          rijetkaTier: rijetkaTier ?? postojeca?.rijetkaTier ?? null,
        });
      }
    }

    if (kolekcijaAktivna && typeof frekvencija === 'number') {
      nagrada = izracunajNagraduZaRijec(
        rijecNormalizirana,
        frekvencija,
        grupe,
        vecNagradeneGrupePrijePoteza,
      );
      if (nagrada) {
        nagrada.otkljucano = [...grupeIgraca.values()].filter((vrijednost) => vrijednost !== null).length;
        nagrada.ukupno = nagrada.kategorija === 'rijetke'
          ? rjecnik.ciljeviRijeci?.().rijetke.ukupno ?? null
          : rjecnik.ciljeviRijeci?.().duge.ukupno ?? null;
      }
    }

    if (stanje.politika.dajeNapredak) {
      // Dokaži + kaladont = mrtva slova (RS-31), ne posebni +100 XP.
      if (RIJECI_KALADONT.has(rijecNormalizirana) && stanje.pravila !== 'dokazi_nastavak') {
        const stavka = { vrsta: 'kaladont' as const, naziv: 'Kaladont', kolicina: 1, poStavci: ISKUSTVO_KALADONT, iskustvo: ISKUSTVO_KALADONT };
        dodajStavkuIskustva(stanje, igracId, stavka);
        stavkePotezaIskustva.push(stavka);
      } else {
        const brojGrafema = grafemi(rijecNormalizirana).length;
        const osnovniXp = iskustvoZaPrihvacenuRijec(rijecNormalizirana);
        const potez = { vrsta: 'potezi' as const, naziv: 'Pogođena riječ', kolicina: 1, poStavci: osnovniXp, iskustvo: osnovniXp };
        dodajStavkuIskustva(stanje, igracId, potez);
        stavkePotezaIskustva.push(potez);
        const duljina = tierDuljineIskustva(rijecNormalizirana);
        const iskustvoDuljine = iskustvoZaDuljinu(duljina);
        if (duljina) {
          const stavka = { vrsta: 'duge_rijeci' as const, naziv: duljina === 'jako_duga' ? 'Jako duga riječ' : duljina === 'srednje_duga' ? 'Srednje duga riječ' : 'Duga riječ', kolicina: 1, poStavci: iskustvoDuljine, iskustvo: iskustvoDuljine };
          dodajStavkuIskustva(stanje, igracId, stavka);
          stavkePotezaIskustva.push(stavka);
        }
        const rijetkost = tierRijetkostiIskustva(frekvencija, brojGrafema);
        const iskustvoRijetkosti = iskustvoZaRijetkost(rijetkost);
        if (rijetkost) {
          const stavka = { vrsta: 'rijetke_rijeci' as const, naziv: rijetkost === 'jako_rijetka' ? 'Jako rijetka riječ' : rijetkost === 'srednje_rijetka' ? 'Srednje rijetka riječ' : 'Rijetka riječ', kolicina: 1, poStavci: iskustvoRijetkosti, iskustvo: iskustvoRijetkosti };
          dodajStavkuIskustva(stanje, igracId, stavka);
          stavkePotezaIskustva.push(stavka);
        }
      }
    }

    const brojGrafemaOblika = grafemi(rijecNormalizirana).length;
    const dugaKategorija = brojGrafemaOblika >= PRAGOVI_DULJINE.jakoDuga
      ? 'jako_duga'
      : brojGrafemaOblika >= PRAGOVI_DULJINE.srednjeDuga
        ? 'srednje_duga'
        : brojGrafemaOblika >= PRAGOVI_DULJINE.duga ? 'duga' : null;
    const rijetkaKategorija = frekvencija === undefined || frekvencija === null
      ? null
      : frekvencija === 0 && brojGrafemaOblika >= 4
        ? 'jako_rijetka'
        : frekvencija <= 9
          ? 'srednje_rijetka'
          : frekvencija <= 99 ? 'rijetka' : null;
    // Privatni feedback autora ide na potez:prihvacen.otkljucavanje (ne broadcast).
    // rijec:otkljucana ostaje samo autoru radi kompatibilnosti starijeg stanja klijenta.
    const otkljucavanjeZaAutora: OtkljucavanjeRijeci | null =
      gamifikacijaAktivna && (noveOsnovneRijeci.length > 0 || dugaKategorija || rijetkaKategorija)
        ? {
            partijaId: stanje.partijaId,
            oblik: rijecNormalizirana,
            osnovneRijeci: noveOsnovneRijeci,
            novaOsnovnaRijec: noveOsnovneRijeci.length > 0,
            dugaKategorija,
            rijetkaKategorija,
            noviDugiOblik,
            noviRijetkiOblik,
            iskustvo: stavkePotezaIskustva,
          }
        : null;
    if (otkljucavanjeZaAutora) {
      izvorniSocket?.emit('rijec:otkljucana', otkljucavanjeZaAutora);
    }

    potrosiGrupe(stanje, rijecNormalizirana);
    stanje.redniBroj += 1;
    stanje.napadacId = igracId;
    stanje.zadnjaRijec = rijecNormalizirana;
    stanje.zadnjaRijecIgracId = igracId;
    stanje.zadnjaRijecVrsta = 'rijec';
    zabiljeziAnalitikaOdgovor(stanje, rijecNormalizirana);

    spremiPotezAkoTreba(stanje, {
      runda: stanje.runda,
      redniBroj: stanje.redniBroj,
      igracId,
      vrsta: 'rijec',
      rijec: rijecNormalizirana,
      trazenaSlova: trazenaSlovaZaOvajPotez,
      trajanjeMs,
    });

    // PR05: uspješan dokaz — jedan prihvat (+ XP riječi gore), zatim Bruno van / kredit, BEZ
    // KA-ZNA obrade kaladonta i BEZ mrtva-slova lanca na dokazanu riječ. Uvijek nova sistemska.
    // PR05→PR12/13: uspješan dokaz = jedan prihvat + jedna izazvana eliminacija.
    // HINT PR12: brojač uspjesniDokazi ide OVDJE (prije zakljuciDokazUspjehom) — W22 max 1/igra.
    if (stanje.dokaz) {
      const cekateljId = stanje.dokaz.cekateljId;
      statistikaPoteza.uspjesniDokazi += 1;
      if (stanje.kontekst === 'izazov') {
        const stop = postavke.naIzazovPrihvacenPotez?.({
          partijaId: stanje.partijaId,
          igracId,
          rijecNormalizirana,
          brojGrafema,
          frekvencija,
          uspjesanDokaz: true,
        });
        if (stop && stop.zaustavi) stanje.izazovPendingStopRazlog = stop.razlog;
      }
      emitirajPrihvacenPotezSvima(stanje, {
        igracId,
        rijec: rijecNormalizirana,
        trazenaSlova: stanje.dokaz.trazenaSlova,
        sljedeciId: cekateljId,
        turnToken: stanje.turnToken,
        istekPotezaIso: null,
        predajePotez: false,
        serverVrijemeIso: new Date(sat.sada()).toISOString(),
        brojIskoristenih: stanje.brojOdigranih,
        streak: trenutniStreak,
        nagrada,
        iskustvo: stavkePotezaIskustva,
        otkljucavanje: otkljucavanjeZaAutora,
      }, izvorniSocket);
      zakljuciDokazUspjehom(stanje);
      return;
    }

    // Kaladont/kalodont: Klasični/KA-ZNA = posebni efekt. Dokaži = pad u mrtva slova (RS-31), ne RS-25.
    if (RIJECI_KALADONT.has(rijecNormalizirana) && stanje.pravila !== 'dokazi_nastavak') {
      const brojAktivnihPrije = stanje.aktivni.size;
      zatvoriAnalitikaProzorDrugim(stanje);
      dodajNapredakDostignuca(stanje, igracId, { kaladontIzvedbe: 1 });
      const sljedeci = sljedeciAktivni(stanje, igracId) ?? igracId;
      emitirajPrihvacenPotezSvima(stanje, {
        igracId,
        rijec: rijecNormalizirana,
        trazenaSlova: stanje.trazenaSlova!,
        sljedeciId: sljedeci,
        turnToken: stanje.turnToken,
        istekPotezaIso: null,
        predajePotez: false,
        serverVrijemeIso: new Date(sat.sada()).toISOString(),
        brojIskoristenih: stanje.brojOdigranih,
        streak: trenutniStreak,
        nagrada,
        iskustvo: stavkePotezaIskustva,
        otkljucavanje: otkljucavanjeZaAutora,
      }, izvorniSocket);
      obradiKaladontEfekt(stanje, igracId, prethodniNapadacId, rijecNormalizirana, brojAktivnihPrije);
      return;
    }

    if (
      stanje.kontekst === 'tutorial'
      && stanje.tutorialPrilikaRijec
      && rijecNormalizirana === stanje.tutorialPrilikaRijec
    ) {
      stanje.tutorialPrilikaOdradena = true;
    }

    const novaTrazenaSlova = zadnjaDva(rijecNormalizirana);
    // PR05: mrtva slova != dokaz. Provjera i dalje ide nakon SVAKE prihvaćene riječi (cement).
    // Dokaz se NE otvara ovdje — samo instant elim. U dokazi_nastavak žrtva = autor, bez kredita.
    const razlogMrtvihSlova = odrediRazlogMrtvihSlova(
      novaTrazenaSlova,
      stanje.iskoristeneGrupe,
      rjecnik,
      stanje.dopusteneVrste,
    );

    if (razlogMrtvihSlova) {
      const sljedeci = sljedeciAktivni(stanje, igracId);
      const metaMrtvih = zrtvaMrtvihSlova({
        pravilnik: stanje.pravila,
        autorId: igracId,
        sljedeciId: sljedeci,
      });
      const zrtva = metaMrtvih.zrtvaId;
      stanje.trazenaSlova = novaTrazenaSlova;
      // Ne stavljaj žrtvu na potez i ne šalji stanje s aktivnim redom — odmah slijedi
      // eliminacija i 8 s izbora riječi; inače se eliminatoru/sljedećem otvori forma.
      if (zrtva) {
        if (stanje.analitikaProzor && stanje.analitikaProzor.brojOdgovora >= 1 && stanje.analitikaProzor.brojOdgovora <= 3) {
          zatvoriAnalitikaProzorRanimIncidentom(stanje, razlogMrtvihSlova, igracId, zrtva);
        } else {
          zatvoriAnalitikaProzorDrugim(stanje);
        }
        emitirajPrihvacenPotezSvima(stanje, {
          igracId,
          rijec: rijecNormalizirana,
          trazenaSlova: novaTrazenaSlova,
          sljedeciId: zrtva,
          turnToken: stanje.turnToken,
          istekPotezaIso: null,
          predajePotez: false,
          serverVrijemeIso: new Date(sat.sada()).toISOString(),
          brojIskoristenih: stanje.brojOdigranih,
          streak: trenutniStreak,
          nagrada,
          iskustvo: stavkePotezaIskustva,
          otkljucavanje: otkljucavanjeZaAutora,
        }, izvorniSocket);
        eliminirajIgraca(stanje, zrtva, razlogMrtvihSlova, undefined, {
          uzrocnikId: metaMrtvih.uzrocnikId,
        });
      }
      return;
    }

    mozdaZatvoriAnalitikaProzorTriOdgovora(stanje);

    const sljedeci = sljedeciAktivni(stanje, igracId);
    if (!sljedeci) return; // ne bi se smjelo dogoditi dok je aktivnih > 1
    stanje.naPotezuId = sljedeci;
    noviTurnToken(stanje);
    stanje.trazenaSlova = novaTrazenaSlova;
    postaviTimer(stanje);

    const poruka: PrihvacenPotez = {
      igracId,
      rijec: rijecNormalizirana,
      trazenaSlova: novaTrazenaSlova,
      sljedeciId: sljedeci,
      turnToken: stanje.turnToken,
      istekPotezaIso: istekPotezaIso(stanje),
      timerAktivan: timerAktivanZaStol(stanje),
      predajePotez: true,
      serverVrijemeIso: new Date(sat.sada()).toISOString(),
      brojIskoristenih: stanje.brojOdigranih,
      streak: trenutniStreak,
      nagrada,
      iskustvo: stavkePotezaIskustva,
      otkljucavanje: otkljucavanjeZaAutora,
      trajanjePotezaSek: trajanjePotezaSekZaKlijenta(stanje),
    };
    emitirajPrihvacenPotezSvima(stanje, poruka, izvorniSocket);
    const covjekId = covjekTutoriala(stanje);
    if (
      stanje.kontekst === 'tutorial'
      && igracId === covjekId
      && (stanje.statistikeRijeci.get(igracId)?.prihvaceniPotezi ?? 0) === 1
      && !stanje.tutorialCestitkaOdradena
    ) {
      stanje.tutorialPauza = 'cestitka';
    }
    if (!stanje.prekidiUTijeku.has(sljedeci)) posaljiStanjeSvima(stanje);
    objaviPromjenuPoteza(stanje);
    if (!stanje.tutorialPauza) mozdaPokreniTutorialPriliku(stanje);
  }

  /**
   * Igrac je izgovorio "kaladont"/"kalodont": meta po pravilniku,
   * zatim jedan put potvrđene eliminacije. Bez stvarne žrtve → nova runda, bez boda (RS-26).
   */
  function obradiKaladontEfekt(
    stanje: StanjeStola,
    sayerId: string,
    prethodniId: string | null,
    rijec: string,
    brojAktivnihPrije: number,
  ): void {
    const ishod = odrediMetuPosebneRijeci({
      pravilnik: stanje.pravila,
      autorPrethodneRijeci: prethodniId,
      sayerId,
      poredak: stanje.sudionici.map((s) => s.igracId),
      aktivni: stanje.aktivni,
    });
    const zrtvaAktivna = ishod.zrtvaId && stanje.aktivni.has(ishod.zrtvaId) ? ishod.zrtvaId : null;
    const uuidIliNull = (id: string | null) => (id && !id.startsWith('racunalo-') ? id : null);
    const zapis = {
      partijaId: stanje.partijaId,
      redniBroj: stanje.redniBroj,
      rijec,
      uzrocnikId: uuidIliNull(sayerId),
      zrtvaId: uuidIliNull(zrtvaAktivna),
      vrstaMete: ishod.vrstaMete,
      brojAktivnihPrije,
      ucinak: (zrtvaAktivna ? 'eliminacija' : 'bez_zrtve') as 'eliminacija' | 'bez_zrtve',
    };
    if (stanje.politika.zapisujePovijest) {
      const stavka = { zapis, uspio: false };
      stanje.zapisiUcinakaZaOsigurati.push(stavka);
      // Fire-and-forget; završni tok retrya samo !uspio (isti stil kao spremiPotezAkoTreba).
      stanje.upisiPotezaUTijeku.push(
        zapisiUcinakPosebneRijeci(zapis).then(() => { stavka.uspio = true; }).catch(() => undefined),
      );
    }
    // Autor već ispao ili sustavska riječ (RS-26 / PR04): bez ponovne žrtve, samo nova runda.
    if (!zrtvaAktivna) {
      zapocniIzborRijeciSustava(stanje, sayerId);
      return;
    }
    // PR12 W23: stvarna žrtva + meta sljedeći + ≥3 aktivna prije poteza.
    // HINT: pravilnik klasicni filtrira se u misijaOdgovaraKontekstu; brojač je činjenični.
    if (ishod.vrstaMete === 'sljedeci' && brojAktivnihPrije >= 3) {
      const statistika = stanje.statistikeRijeci.get(sayerId);
      if (statistika) statistika.kaladontSljedeciUzTriPlus += 1;
    }
    // napadacId je već sayer (postavljen u obradiPrihvacenPotez) → bodZa = sayer
    primijeniPotvrdjenuEliminaciju(stanje, zrtvaAktivna, 'kaladont');
  }

  function jePrebrzo(stanje: StanjeStola, igracId: string): boolean {
    const sada = sat.sada();
    const povijest = (stanje.zadnjiPotezi.get(igracId) ?? []).filter((t) => sada - t < 1000);
    if (povijest.length >= 3) {
      stanje.zadnjiPotezi.set(igracId, povijest);
      return true;
    }
    povijest.push(sada);
    stanje.zadnjiPotezi.set(igracId, povijest);
    return false;
  }

  /** Autoritativna naredba poteza; identitet dolazi iz provjerenog izvora (socket sesija ili bot kontroler). */
  function odigrajRijec(
    stanje: StanjeStola,
    igracId: string,
    rijec: string,
    turnToken: string | undefined,
    izvorniSocket?: KaladontSocket,
  ): RezultatNaredbe {
    if (stanje.zavrsena) return { ishod: 'ignoriran', razlog: 'zavrsena' };
    if (!stanje.aktivni.has(igracId)) return { ishod: 'ignoriran', razlog: 'nije_sudionik' };
    if (turnToken && turnToken !== stanje.turnToken) {
      return { ishod: 'odbijen', kod: 'STARI_TURN_TOKEN', poruka: 'Potez je zastario. Osvježi stanje i pokušaj ponovno.' };
    }
    // #142 F: istek prije naredbe — ista funkcija kao timer, jednom po tokenu.
    if (turnToken && obradiIstekPoteza(stanje, turnToken)) {
      return { ishod: 'odbijen', kod: 'STARI_TURN_TOKEN', poruka: 'Potez je zastario. Osvježi stanje i pokušaj ponovno.' };
    }
    if (stanje.naPotezuId !== igracId) return { ishod: 'odbijen', kod: 'NIJE_TVOJ_POTEZ', poruka: PORUKE.nijeTvojPotez };
    if (stanje.izborUToku) return { ishod: 'odbijen', kod: 'SUSTAV_BIRA_RIJEC', poruka: PORUKE.sustavBiraRijec };
    const tutorialBlokada = tutorialZakljucajPotez(stanje, rijec);
    if (tutorialBlokada) return tutorialBlokada;

    const rijecNormalizirana = rijec.normalize('NFC').trim().toLowerCase();
    const rezultat = validirajPotez({
      rijec,
      trazenaSlova: stanje.trazenaSlova!,
      iskoristeneGrupe: stanje.iskoristeneGrupe,
      potrosioGrupu: stanje.potrosioGrupu,
      dopusteneVrste: stanje.dopusteneVrste,
      rjecnik,
    });
    if (!rezultat.valjano) {
      stanje.streakovi.set(igracId, 0);
      // Čista petica: pravi pogrešan unos koji lomi niz.
      // Broje se: RIJEC_NE_POSTOJI, VLASTITO_IME, KRIVA_SLOVA, RIJEC_ISKORISTENA,
      // NEDOPUSTENA_VRSTA, NIJE_OSNOVNI_OBLIK, PREKRATKA_RIJEC.
      // Ne broje se (vraćaju se prije ove provjere): STARI_TURN_TOKEN, NIJE_TVOJ_POTEZ,
      // SUSTAV_BIRA_RIJEC, PREBRZO, NEVALJAN_PAYLOAD i tehničke greške.
      const statistika = stanje.statistikeRijeci.get(igracId);
      if (statistika) statistika.pogresniUnosi += 1;
      if (stanje.kontekst === 'izazov' && rezultat.kod) {
        const stop = postavke.naIzazovOdbijenPotez?.({
          partijaId: stanje.partijaId,
          igracId,
          kod: rezultat.kod,
        });
        if (stop?.zaustavi) {
          forsajTerminalIzazova(stanje, stop.razlog);
        }
      }
      return { ishod: 'odbijen', kod: rezultat.kod!, poruka: rezultat.poruka! };
    }
    obradiPrihvacenPotez(stanje, igracId, rijecNormalizirana, izvorniSocket);
    if (stanje.izazovPendingStopRazlog) {
      const razlog = stanje.izazovPendingStopRazlog;
      stanje.izazovPendingStopRazlog = null;
      forsajTerminalIzazova(stanje, razlog);
    }
    return { ishod: 'prihvacen' };
  }

  /**
   * Rani stop (trening/izazov): ostavi jednog aktivnog za zakljuciPartiju,
   * ostale preostale stavi u eliminirani bez fiktivnog bot-vs-bot.
   */
  function sabijPreostaleZaRaniStop(stanje: StanjeStola): void {
    const preostali = [...stanje.aktivni];
    for (let i = 1; i < preostali.length; i += 1) {
      const id = preostali[i]!;
      stanje.aktivni.delete(id);
      if (!stanje.eliminirani.includes(id)) stanje.eliminirani.push(id);
    }
    if (stanje.aktivni.size === 0) {
      const bot = stanje.sudionici.find((s) => s.upravljac === 'bot');
      if (bot) stanje.aktivni.add(bot.igracId);
      else if (preostali[0]) stanje.aktivni.add(preostali[0]);
    }
  }

  /**
   * PR03: rani terminal Izazova (bez-pogreške) — otkaži botove/timere, zatvori igru
   * bez igranja ostatka. Hint ide u settlement.
   */
  function forsajTerminalIzazova(
    stanje: StanjeStola,
    razlog: 'nevaljana_rijec' | 'zavrsio_na_ka' | 'odustao' | 'prekid_veze',
  ): void {
    if (stanje.zavrsena || stanje.kontekst !== 'izazov') return;
    stanje.izazovTerminalHint = razlog;
    if (stanje.timerHandle) sat.otkazi(stanje.timerHandle);
    stanje.timerHandle = null;
    if (stanje.izborHandle) sat.otkazi(stanje.izborHandle);
    stanje.izborHandle = null;
    otkaziSveTimerePrekida(stanje);

    const covjekId = stanje.sudionici.find((s) => s.upravljac === 'covjek')?.igracId;
    if (covjekId && stanje.aktivni.has(covjekId)) {
      stanje.aktivni.delete(covjekId);
      if (!stanje.eliminirani.includes(covjekId)) stanje.eliminirani.push(covjekId);
    }
    sabijPreostaleZaRaniStop(stanje);
    zakljuciPartiju(stanje);
  }

  function odustani(stanje: StanjeStola, igracId: string, turnToken: string | undefined): RezultatNaredbe {
    if (stanje.zavrsena) return { ishod: 'ignoriran', razlog: 'zavrsena' };
    if (!stanje.aktivni.has(igracId)) return { ishod: 'ignoriran', razlog: 'nije_sudionik' };
    if (turnToken && turnToken !== stanje.turnToken) {
      return { ishod: 'odbijen', kod: 'STARI_TURN_TOKEN', poruka: 'Potez je zastario. Osvježi stanje i pokušaj ponovno.' };
    }
    if (turnToken && obradiIstekPoteza(stanje, turnToken)) {
      return { ishod: 'odbijen', kod: 'STARI_TURN_TOKEN', poruka: 'Potez je zastario. Osvježi stanje i pokušaj ponovno.' };
    }
    if (stanje.izborUToku) return { ishod: 'ignoriran', razlog: 'sustav_bira' };
    if (stanje.naPotezuId !== igracId) return { ishod: 'ignoriran', razlog: 'nije_na_potezu' };
    const tutorialBlokada = tutorialZakljucajPotez(stanje, null, igracId);
    if (tutorialBlokada) return tutorialBlokada;
    oznaciZavrsenRedovniPotez(stanje, igracId);

    // PR05: u dokazu Anin „Ne znam” = neuspjeh dokaza (Bruno ostaje, bez kredita).
    if (stanje.dokaz) {
      if (igracId !== stanje.dokaz.autorId) return { ishod: 'ignoriran', razlog: 'nije_na_potezu' };
      zakljuciDokazNeuspjehom(stanje, 'ne_znam');
      return { ishod: 'prihvacen' };
    }

    // PR05: samo dokazi_nastavak + aktivan autor → otvori dokaz; Bruno NE dobiva rani poraz.
    // klasik/ka_zna i sistemska riječ (napadacId null) → redovna eliminacija.
    if (
      trebaOtvoritiDokaz({
        pravilnik: stanje.pravila,
        fazaJeObicanPotez: fazaStola(stanje) === 'obican_potez',
        autorId: stanje.napadacId,
        autorJosAktivan: !!stanje.napadacId && stanje.aktivni.has(stanje.napadacId),
        igracNaPotezuId: stanje.naPotezuId,
        dogadajIgracId: igracId,
      })
    ) {
      otvoriDokazNastavka(stanje, igracId, 'ne_znam', false);
      return { ishod: 'prihvacen' };
    }

    eliminirajIgraca(stanje, igracId, 'ne_znam');
    return { ishod: 'prihvacen' };
  }

  /** Interni ulaz za bot kontroler: dopušten samo za sudionike kojima upravlja bot. */
  function naredbaBota(
    partijaId: string,
    igracId: string,
    naredba: { vrsta: 'rijec'; rijec: string; turnToken: string } | { vrsta: 'odustani'; turnToken: string },
  ): RezultatNaredbe {
    const stanje = partije.get(partijaId);
    if (!stanje) return { ishod: 'ignoriran', razlog: 'nema_partije' };
    if (stanje.tutorialPauza) return { ishod: 'ignoriran', razlog: 'nije_na_potezu' };
    const sudionik = stanje.sudionici.find((s) => s.igracId === igracId);
    if (!sudionik || sudionik.upravljac !== 'bot') return { ishod: 'ignoriran', razlog: 'nije_sudionik' };
    return naredba.vrsta === 'rijec'
      ? odigrajRijec(stanje, igracId, naredba.rijec, naredba.turnToken)
      : odustani(stanje, igracId, naredba.turnToken);
  }

  function otkaziRetryObraduPrekida(stanje: StanjeStola): void {
    if (!stanje.obradaPrekidaRetryHandle) return;
    sat.otkazi(stanje.obradaPrekidaRetryHandle);
    stanje.obradaPrekidaRetryHandle = null;
  }

  function otkaziSveTimerePrekida(stanje: StanjeStola): void {
    for (const prekid of stanje.prekidiUTijeku.values()) sat.otkazi(prekid.timerHandle);
    stanje.prekidiUTijeku.clear();
    otkaziRetryObraduPrekida(stanje);
  }

  function zakaziRetryPreostalihPrekida(stanje: StanjeStola): void {
    otkaziRetryObraduPrekida(stanje);
    if (stanje.zavrsena || stanje.prekidiUTijeku.size === 0) return;
    const sada = sat.sada();
    let najranijiIstekMs = Number.POSITIVE_INFINITY;
    for (const prekid of stanje.prekidiUTijeku.values()) {
      if (prekid.istekMs < najranijiIstekMs) najranijiIstekMs = prekid.istekMs;
    }
    // Minimum 5 ms: isti razlog kao #307 — izbjegni 1 ms prerano okidanje i tight loop na kontroliranom satu.
    const odmakMs = Math.max(5, najranijiIstekMs - sada);
    stanje.obradaPrekidaRetryHandle = sat.zakazi(() => {
      stanje.obradaPrekidaRetryHandle = null;
      zakaziObraduIsteklihPrekida(stanje);
    }, odmakMs);
    stanje.obradaPrekidaRetryHandle.unref();
  }

  function naGraceTimer(stanje: StanjeStola, igracId: string): void {
    const prekid = stanje.prekidiUTijeku.get(igracId);
    if (!prekid || stanje.zavrsena) return;
    if (sat.sada() < prekid.istekMs) {
      // Prerano okidanje: samo ovaj igračev handle, bez batch obrade u istom ticku.
      const retryHandle = sat.zakazi(() => naGraceTimer(stanje, igracId), 5);
      retryHandle.unref();
      prekid.timerHandle = retryHandle;
      return;
    }
    zakaziObraduIsteklihPrekida(stanje);
  }

  function ponistiCekanjePovratka(stanje: StanjeStola, igracId: string): void {
    const prekid = stanje.prekidiUTijeku.get(igracId);
    if (!prekid) return;
    sat.otkazi(prekid.timerHandle);
    stanje.prekidiUTijeku.delete(igracId);
    if (stanje.prekidiUTijeku.size === 0) otkaziRetryObraduPrekida(stanje);
  }

  function posaljiStanjeSvima(stanje: StanjeStola): void {
    for (const sudionik of stanje.sudionici) {
      const socket = aktivneVeze.dohvatiSocket(sudionik.igracId);
      if (socket) posaljiStanje(socket);
    }
  }

  function emitirajPrihvacenPotezSvima(
    stanje: StanjeStola,
    poruka: PrihvacenPotez,
    izvorniSocket?: KaladontSocket,
  ): void {
    // Nakon reconnecta socket može kratko biti izvan rooma; autor ipak mora dobiti potvrdu.
    // Igrači koji su dobrovoljno izašli (nema ih u partijaPoIgracu) ne primaju više poteze —
    // inače im klijent i dalje svira promjena-reda / tvoj-red nakon goto('/').
    if (!poruka.dogadajId) {
      povecajVerzijuStanja(stanje);
      Object.assign(poruka, metaDogadaja(stanje));
    }
    // #189: otkljucavanje je privatno autoru — ostalima šaljemo payload bez tog polja.
    const { otkljucavanje: _otkljucavanjePrivatno, ...javniPotez } = poruka;
    void _otkljucavanjePrivatno;
    const poslaniSocketi = new Set<string>();
    const emitZaIgraca = (socket: KaladontSocket, igracId: string) => {
      const payload = igracId === poruka.igracId ? poruka : javniPotez;
      socket.emit('potez:prihvacen', payload);
      poslaniSocketi.add(socket.id);
    };
    if (izvorniSocket) {
      emitZaIgraca(izvorniSocket, poruka.igracId);
    }
    for (const sudionik of stanje.sudionici) {
      if (partijaPoIgracu.get(sudionik.igracId) !== stanje.partijaId) continue;
      const socket = aktivneVeze.dohvatiSocket(sudionik.igracId);
      if (socket && !poslaniSocketi.has(socket.id)) {
        emitZaIgraca(socket, sudionik.igracId);
      }
    }
  }

  function obradiIsteklePrekide(stanje: StanjeStola): void {
    stanje.obradaPrekidaZakazana = false;
    otkaziRetryObraduPrekida(stanje);
    if (stanje.zavrsena) return;

    const sada = sat.sada();
    const istekliPoRoku = [...stanje.prekidiUTijeku.entries()]
      .filter(([, prekid]) => prekid.istekMs <= sada)
      .sort(([, prvi], [, drugi]) => prvi.istekMs - drugi.istekMs);
    const istekli: typeof istekliPoRoku = [];

    for (let indeks = 0; indeks < istekliPoRoku.length; ) {
      const pocetakVala = istekliPoRoku[indeks]![1].istekMs;
      const val: typeof istekliPoRoku = [];
      while (
        indeks < istekliPoRoku.length &&
        istekliPoRoku[indeks]![1].istekMs - pocetakVala <= PROZOR_ISTODOBNIH_PREKIDA_MS
      ) {
        val.push(istekliPoRoku[indeks]!);
        indeks += 1;
      }
      val.sort(([prviId, prvi], [drugiId, drugi]) => {
        if (prvi.bioNaPotezu !== drugi.bioNaPotezu) return prvi.bioNaPotezu ? -1 : 1;
        const prviIndeks = stanje.sudionici.findIndex((sudionik) => sudionik.igracId === prviId);
        const drugiIndeks = stanje.sudionici.findIndex((sudionik) => sudionik.igracId === drugiId);
        return prviIndeks - drugiIndeks;
      });
      istekli.push(...val);
    }

    for (const [igracId, prekid] of istekli) {
      if (stanje.prekidiUTijeku.get(igracId) !== prekid) continue;
      stanje.prekidiUTijeku.delete(igracId);
      sat.otkazi(prekid.timerHandle);
      // Client Ready: istek reconnect grace tijekom pripreme → tehnicki, bez kazne/nagrada.
      if (
        !stanje.pocetakOdbrojavanjaObjavljen
        && koristiClientReady(stanje.kontekst)
        && stanje.runda === 0
      ) {
        prekiniPripremuPocetka(stanje, 'Igra nije započela. Pokušaj ponovno.', 'napustanje');
        zakaziRetryPreostalihPrekida(stanje);
        return;
      }
      if (stanje.kontekst === 'izazov') {
        const sudionik = stanje.sudionici.find((s) => s.igracId === igracId);
        if (sudionik?.upravljac === 'covjek' && !stanje.izazovTerminalHint) {
          stanje.izazovTerminalHint = 'prekid_veze';
        }
      }
      // PR05: istek tolerancije = konačni odlazak (isti put kao partija:izadji).
      obradiPotvrdeniOdlazak(stanje, igracId, prekid);
    }

    zakaziRetryPreostalihPrekida(stanje);
  }

  function zakaziObraduIsteklihPrekida(stanje: StanjeStola): void {
    if (stanje.obradaPrekidaZakazana || stanje.zavrsena) return;
    stanje.obradaPrekidaZakazana = true;
    const handle = odgodaObradePrekidaMs > 0
      ? sat.zakazi(() => obradiIsteklePrekide(stanje), odgodaObradePrekidaMs)
      : setImmediate(() => obradiIsteklePrekide(stanje));
    handle.unref();
  }

  function pokreniCekanjePovratka(socket: KaladontSocket): void {
    const igracId = socket.data.igracId;
    if (!aktivneVeze.jeAktivnaVeza(igracId, socket.id)) return;

    // Mapiranje može nestati prije disconnecta (npr. izadji + odspajanje u istom ticku);
    // soba partije i dalje veže socket za stol, pa grace ne smije tiho izostati.
    const stanje = dohvatiPartijuZaSocket(socket);
    if (!stanje || stanje.zavrsena || !stanje.aktivni.has(igracId)) return;

    ponistiCekanjePovratka(stanje, igracId);
    const sada = sat.sada();
    let istekMs = sada + tolerancijaPrekidaMs;
    // RS-13: asinkroni disconnect na CI-u >25 ms — pridruži se postojećem valu po početku prekida.
    for (const prekid of stanje.prekidiUTijeku.values()) {
      const pocetakDrugog = prekid.istekMs - tolerancijaPrekidaMs;
      if (sada - pocetakDrugog <= PROZOR_ISTODOBNIH_PREKIDA_MS) {
        istekMs = prekid.istekMs;
        break;
      }
    }
    const timerHandle = sat.zakazi(() => naGraceTimer(stanje, igracId), Math.max(0, istekMs - sada));
    timerHandle.unref();
    stanje.prekidiUTijeku.set(igracId, {
      timerHandle,
      istekMs,
      bioNaPotezu: !stanje.izborUToku && stanje.naPotezuId === igracId,
      napadacId: stanje.napadacId,
    });
  }

  function obnoviVezuPartije(socket: KaladontSocket): void {
    const igracId = socket.data.igracId;
    const partijaId = partijaPoIgracu.get(igracId);
    const stanje = partijaId ? partije.get(partijaId) : undefined;
    if (!stanje) return;

    obradiIsteklePrekide(stanje);
    ponistiCekanjePovratka(stanje, igracId);
    socket.join(SOBA_PARTIJE(stanje.partijaId));
    // Terminalna snimka nosi prikazRezultataOdIso + privremeniPlasmani + statusSpremanja.
    posaljiStanje(socket);
    if (stanje.statusSpremanja === 'spremanje_rezultata') {
      // Recovery samo uz stvarni retry backoff (neuspio upis) — ne happy-path flash.
      if (stanje.ponoviZavrsnoSpremanje && stanje.retrySpremanjaHandle) {
        socket.emit('partija:spremanje-rezultata', {
          partijaId: stanje.partijaId,
          poruka: 'Igra je završila. Konačni rezultat se još sprema, pokušavamo ponovno.',
        });
        sat.otkazi(stanje.retrySpremanjaHandle);
        stanje.retrySpremanjaHandle = null;
        stanje.ponoviZavrsnoSpremanje();
      }
    }
    // Konačni partija:kraj tek kad je spremanje gotovo (ne privremeni plasmani).
    if (stanje.statusSpremanja === 'rezultati_spremljeni') {
      const rezultatKraja = stanje.rezultatiKraja.get(igracId);
      if (rezultatKraja) socket.emit('partija:kraj', rezultatKraja);
    }
  }

  function registrirajHandlere(socket: KaladontSocket): void {
    socket.on('tutorial:nastavi', omotajSocketHandler(socket, 'tutorial:nastavi', zapisSocketHandlerGreske, (payload: unknown, ...dodatniArgumenti: unknown[]) => {
      if (!ShemaTreningNastavi.safeParse(payload).success || dodatniArgumenti.length > 0) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Poslana poruka nije ispravna.' });
        return;
      }
      if (!provjeriDogadaj(socket.data.igracId, 'tutorial:nastavi')) return;
      const partijaId = partijaPoIgracu.get(socket.data.igracId);
      const stanje = partijaId ? partije.get(partijaId) : undefined;
      const sudionik = stanje?.sudionici.find((stavka) => stavka.igracId === socket.data.igracId);
      if (!stanje || stanje.kontekst !== 'tutorial' || !sudionik || sudionik.upravljac !== 'covjek') return;
      nastaviTutorialNakonPauze(stanje);
      zakaziNeaktivnostTreninga(stanje);
    }));

    socket.on('trening:nastavi', omotajSocketHandler(socket, 'trening:nastavi', zapisSocketHandlerGreske, (payload: unknown, ...dodatniArgumenti: unknown[]) => {
      if (!ShemaTreningNastavi.safeParse(payload).success || dodatniArgumenti.length > 0) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Poslana poruka nije ispravna.' });
        return;
      }
      if (!provjeriDogadaj(socket.data.igracId, 'trening:nastavi')) return;
      const partijaId = partijaPoIgracu.get(socket.data.igracId);
      const stanje = partijaId ? partije.get(partijaId) : undefined;
      const sudionik = stanje?.sudionici.find((stavka) => stavka.igracId === socket.data.igracId);
      if (!stanje || (stanje.kontekst !== 'trening' && stanje.kontekst !== 'tutorial') || stanje.zavrsena || !sudionik || sudionik.upravljac !== 'covjek' || !stanje.aktivni.has(socket.data.igracId)) return;
      zakaziNeaktivnostTreninga(stanje);
    }));

    socket.on('partija:stanje', omotajSocketHandler(socket, 'partija:stanje', zapisSocketHandlerGreske, (...argumenti: unknown[]) => {
      const ack = argumenti.length > 0 && jeAckCallback(argumenti[argumenti.length - 1])
        ? (argumenti[argumenti.length - 1] as (odgovor: {
            snimka: StanjePartije | null;
            potvrdaNaredbe?: PotvrdaNaredbePoteza;
            razlog?: string;
          }) => void)
        : null;
      const payloadSirow = ack ? (argumenti.length > 1 ? argumenti[0] : undefined) : (argumenti.length > 0 ? argumenti[0] : undefined);
      if (!ack && argumenti.length > 0) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Poslana poruka nije ispravna.' });
        return;
      }
      if (ack && argumenti.length > 2) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Poslana poruka nije ispravna.' });
        return;
      }
      let payload: { partijaId?: string; requestId?: string } | undefined;
      if (payloadSirow !== undefined) {
        const parse = ShemaPartijaStanjeZahtjev.safeParse(payloadSirow);
        if (!parse.success) {
          socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Poslana poruka nije ispravna.' });
          ack?.({ snimka: null, razlog: 'NEVALJAN_PAYLOAD' });
          return;
        }
        payload = parse.data ?? undefined;
      }
      if (!provjeriDogadaj(socket.data.igracId, 'partija:stanje')) {
        ack?.({ snimka: null, razlog: 'PREBRZO' });
        return;
      }
      const partijaIdMap = partijaPoIgracu.get(socket.data.igracId);
      const stanje = partijaIdMap ? partije.get(partijaIdMap) : undefined;
      if (!stanje) {
        ack?.({ snimka: null, razlog: 'NEMA_PARTIJE' });
        return;
      }
      if (payload?.partijaId && payload.partijaId !== stanje.partijaId) {
        ack?.({ snimka: null, razlog: 'KRIVA_PARTIJA' });
        return;
      }
      const snimka = posaljiStanje(socket);
      if (!ack) return;
      let potvrdaNaredbe: PotvrdaNaredbePoteza | undefined;
      if (payload?.requestId) {
        const lista = stanje.cacheIshodaNaredbi.get(socket.data.igracId) ?? [];
        potvrdaNaredbe = lista.find((z) => z.kljuc.requestId === payload.requestId)?.potvrda;
      }
      // Emit ostaje za stare klijente; ACK nosi snimku + ishod naredbe (#142 D).
      ack({
        snimka,
        potvrdaNaredbe,
        razlog: potvrdaNaredbe ? undefined : (payload?.requestId ? 'NEMA_ISHODA' : undefined),
      });
    }));

    socket.on('potez:rijec', omotajSocketHandler(socket, 'potez:rijec', zapisSocketHandlerGreske, (payload: unknown, ...dodatniArgumenti: unknown[]) => {
      const ack = dodatniArgumenti.length === 1 && jeAckCallback(dodatniArgumenti[0])
        ? (dodatniArgumenti[0] as (p: PotvrdaNaredbePoteza) => void)
        : null;
      if (dodatniArgumenti.length > 1 || (dodatniArgumenti.length === 1 && !ack)) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Poslana poruka nije ispravna.' });
        return;
      }
      const rezultatSheme = ShemaPotezRijec.safeParse(payload);
      if (!rezultatSheme.success) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Poslana poruka nije ispravna.' });
        const sirov = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
        const requestId = typeof sirov.requestId === 'string' ? sirov.requestId : null;
        const turnToken = typeof sirov.turnToken === 'string' ? sirov.turnToken : '';
        const partijaIdAck = typeof sirov.partijaId === 'string' ? sirov.partijaId : '';
        if (ack && requestId) {
          ack({
            partijaId: partijaIdAck || '00000000-0000-0000-0000-000000000000',
            requestId,
            turnToken,
            ishod: 'odbijen',
            kod: 'NEVALJAN_PAYLOAD',
            poruka: 'Poslana poruka nije ispravna.',
          });
        }
        return;
      }
      const { rijec, turnToken, partijaId: partijaIdPayload, requestId } = rezultatSheme.data;
      if (!provjeriDogadaj(socket.data.igracId, 'potez:rijec')) {
        if (ack && requestId && turnToken) {
          ack({
            partijaId: partijaIdPayload ?? partijaPoIgracu.get(socket.data.igracId) ?? '00000000-0000-0000-0000-000000000000',
            requestId,
            turnToken,
            ishod: 'odbijen',
            kod: 'PREBRZO',
            poruka: PORUKE.prebrzo,
          });
        }
        return;
      }

      const partijaId = partijaPoIgracu.get(socket.data.igracId);
      const stanje = partijaId ? partije.get(partijaId) : undefined;
      if (!stanje) {
        if (ack && requestId && turnToken && partijaIdPayload) {
          ack({
            partijaId: partijaIdPayload,
            requestId,
            turnToken,
            ishod: 'ignoriran',
            kod: 'NEMA_PARTIJE',
            poruka: 'Nisi u aktivnoj igri.',
          });
        }
        return;
      }
      if (partijaIdPayload && partijaIdPayload !== stanje.partijaId) {
        if (ack && requestId && turnToken) {
          ack({
            partijaId: partijaIdPayload,
            requestId,
            turnToken,
            ishod: 'ignoriran',
            kod: 'KRIVA_PARTIJA',
            poruka: 'Naredba ne pripada aktivnoj igri.',
          });
        }
        return;
      }

      const tokenZahtjeva = turnToken ?? stanje.turnToken;
      if (requestId) {
        const kljuc: KljucNaredbePoteza = {
          requestId,
          igracId: socket.data.igracId,
          vrsta: 'rijec',
          turnToken: tokenZahtjeva,
          rijec,
        };
        const cacheHit = dohvatiIshodNaredbe(stanje.cacheIshodaNaredbi, kljuc);
        if (cacheHit?.vrsta === 'isti') {
          ack?.(cacheHit.potvrda);
          return;
        }
        if (cacheHit?.vrsta === 'konflikt') {
          const konflikt: PotvrdaNaredbePoteza = {
            partijaId: stanje.partijaId,
            requestId,
            turnToken: tokenZahtjeva,
            ishod: 'odbijen',
            kod: 'KONFLIKT_NAREDBE',
            poruka: 'Isti identifikator naredbe s drugim sadržajem.',
            verzijaStanja: stanje.verzijaStanja,
          };
          ack?.(konflikt);
          return;
        }
      }

      if (stanje.zavrsena) {
        if (ack && requestId) {
          const potvrda = potvrdaIzRezultataNaredbe(
            { partijaId: stanje.partijaId, requestId, turnToken: tokenZahtjeva, verzijaStanja: stanje.verzijaStanja },
            { ishod: 'ignoriran', razlog: 'zavrsena' },
          );
          zapamtiIshodNaredbe(stanje.cacheIshodaNaredbi, {
            requestId,
            igracId: socket.data.igracId,
            vrsta: 'rijec',
            turnToken: tokenZahtjeva,
            rijec,
          }, potvrda);
          ack(potvrda);
        }
        return;
      }

      if (turnToken && turnToken !== stanje.turnToken) {
        const potvrdaOdbijen: PotvrdaNaredbePoteza | null = requestId
          ? {
              partijaId: stanje.partijaId,
              requestId,
              turnToken: tokenZahtjeva,
              ishod: 'odbijen',
              kod: 'STARI_TURN_TOKEN',
              poruka: 'Potez je zastario. Osvježi stanje i pokušaj ponovno.',
              verzijaStanja: stanje.verzijaStanja,
            }
          : null;
        if (potvrdaOdbijen && requestId) {
          zapamtiIshodNaredbe(stanje.cacheIshodaNaredbi, {
            requestId,
            igracId: socket.data.igracId,
            vrsta: 'rijec',
            turnToken: tokenZahtjeva,
            rijec,
          }, potvrdaOdbijen);
          ack?.(potvrdaOdbijen);
        }
        socket.emit('potez:odbijen', { kod: 'STARI_TURN_TOKEN', poruka: 'Potez je zastario. Osvježi stanje i pokušaj ponovno.' });
        return;
      }
      if (jePrebrzo(stanje, socket.data.igracId)) {
        socket.emit('greska', { kod: 'PREBRZO', poruka: PORUKE.prebrzo });
        if (ack && requestId) {
          ack({
            partijaId: stanje.partijaId,
            requestId,
            turnToken: tokenZahtjeva,
            ishod: 'odbijen',
            kod: 'PREBRZO',
            poruka: PORUKE.prebrzo,
            verzijaStanja: stanje.verzijaStanja,
          });
        }
        return;
      }
      const verzijaPrije = stanje.verzijaStanja;
      const rezultat = odigrajRijec(stanje, socket.data.igracId, rijec, turnToken, socket);
      // Bump samo ako odigrajRijec nije već povećao verziju (emit/elim/dokaz).
      if (rezultat.ishod === 'prihvacen' && stanje.verzijaStanja === verzijaPrije) {
        povecajVerzijuStanja(stanje);
      }
      if (rezultat.ishod === 'odbijen') socket.emit('potez:odbijen', { kod: rezultat.kod, poruka: rezultat.poruka });
      if (requestId) {
        const potvrda = potvrdaIzRezultataNaredbe(
          { partijaId: stanje.partijaId, requestId, turnToken: tokenZahtjeva, verzijaStanja: stanje.verzijaStanja },
          rezultat,
        );
        zapamtiIshodNaredbe(stanje.cacheIshodaNaredbi, {
          requestId,
          igracId: socket.data.igracId,
          vrsta: 'rijec',
          turnToken: tokenZahtjeva,
          rijec,
        }, potvrda);
        ack?.(potvrda);
      }
    }));

    socket.on('potez:ne-znam', omotajSocketHandler(socket, 'potez:ne-znam', zapisSocketHandlerGreske, (payload: unknown, ...dodatniArgumenti: unknown[]) => {
      const ack = dodatniArgumenti.length === 1 && jeAckCallback(dodatniArgumenti[0])
        ? (dodatniArgumenti[0] as (p: PotvrdaNaredbePoteza) => void)
        : null;
      if (dodatniArgumenti.length > 1 || (dodatniArgumenti.length === 1 && !ack)) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Poslana poruka nije ispravna.' });
        return;
      }
      const rezultatSheme = ShemaNeznam.safeParse(payload);
      if (!rezultatSheme.success) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Poslana poruka nije ispravna.' });
        const sirov = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
        const requestIdSirov = typeof sirov.requestId === 'string' ? sirov.requestId : null;
        const turnTokenSirov = typeof sirov.turnToken === 'string' ? sirov.turnToken : '';
        const partijaIdSirov = typeof sirov.partijaId === 'string' ? sirov.partijaId : '';
        if (ack && requestIdSirov) {
          ack({
            partijaId: partijaIdSirov || '00000000-0000-0000-0000-000000000000',
            requestId: requestIdSirov,
            turnToken: turnTokenSirov,
            ishod: 'odbijen',
            kod: 'NEVALJAN_PAYLOAD',
            poruka: 'Poslana poruka nije ispravna.',
          });
        }
        return;
      }
      const partijaId = partijaPoIgracu.get(socket.data.igracId);
      const stanje = partijaId ? partije.get(partijaId) : undefined;
      const turnToken = rezultatSheme.data?.turnToken;
      const requestId = rezultatSheme.data?.requestId;
      const partijaIdPayload = rezultatSheme.data?.partijaId;
      if (!provjeriDogadaj(socket.data.igracId, 'potez:ne-znam')) {
        if (ack && requestId && turnToken) {
          ack({
            partijaId: partijaIdPayload ?? partijaId ?? '00000000-0000-0000-0000-000000000000',
            requestId,
            turnToken,
            ishod: 'odbijen',
            kod: 'PREBRZO',
            poruka: PORUKE.prebrzo,
          });
        }
        return;
      }
      if (!stanje) {
        if (ack && requestId && turnToken && partijaIdPayload) {
          ack({
            partijaId: partijaIdPayload,
            requestId,
            turnToken,
            ishod: 'ignoriran',
            kod: 'NEMA_PARTIJE',
            poruka: 'Nisi u aktivnoj igri.',
          });
        }
        return;
      }
      if (partijaIdPayload && partijaIdPayload !== stanje.partijaId) {
        if (ack && requestId && turnToken) {
          ack({
            partijaId: partijaIdPayload,
            requestId,
            turnToken,
            ishod: 'ignoriran',
            kod: 'KRIVA_PARTIJA',
            poruka: 'Naredba ne pripada aktivnoj igri.',
          });
        }
        return;
      }
      const tokenZahtjeva = turnToken ?? stanje.turnToken;
      if (requestId) {
        const kljuc: KljucNaredbePoteza = {
          requestId,
          igracId: socket.data.igracId,
          vrsta: 'ne-znam',
          turnToken: tokenZahtjeva,
        };
        const cacheHit = dohvatiIshodNaredbe(stanje.cacheIshodaNaredbi, kljuc);
        if (cacheHit?.vrsta === 'isti') {
          ack?.(cacheHit.potvrda);
          return;
        }
        if (cacheHit?.vrsta === 'konflikt') {
          ack?.({
            partijaId: stanje.partijaId,
            requestId,
            turnToken: tokenZahtjeva,
            ishod: 'odbijen',
            kod: 'KONFLIKT_NAREDBE',
            poruka: 'Isti identifikator naredbe s drugim sadržajem.',
            verzijaStanja: stanje.verzijaStanja,
          });
          return;
        }
      }
      if (stanje.zavrsena) {
        if (ack && requestId) {
          const potvrda = potvrdaIzRezultataNaredbe(
            { partijaId: stanje.partijaId, requestId, turnToken: tokenZahtjeva, verzijaStanja: stanje.verzijaStanja },
            { ishod: 'ignoriran', razlog: 'zavrsena' },
          );
          zapamtiIshodNaredbe(stanje.cacheIshodaNaredbi, {
            requestId,
            igracId: socket.data.igracId,
            vrsta: 'ne-znam',
            turnToken: tokenZahtjeva,
          }, potvrda);
          ack(potvrda);
        }
        return;
      }
      const verzijaPrijeOdustani = stanje.verzijaStanja;
      const rezultat = odustani(stanje, socket.data.igracId, turnToken);
      if (rezultat.ishod === 'prihvacen' && stanje.verzijaStanja === verzijaPrijeOdustani) {
        povecajVerzijuStanja(stanje);
      }
      if (rezultat.ishod === 'odbijen') socket.emit('potez:odbijen', { kod: rezultat.kod, poruka: rezultat.poruka });
      if (requestId) {
        const potvrda = potvrdaIzRezultataNaredbe(
          { partijaId: stanje.partijaId, requestId, turnToken: tokenZahtjeva, verzijaStanja: stanje.verzijaStanja },
          rezultat,
        );
        zapamtiIshodNaredbe(stanje.cacheIshodaNaredbi, {
          requestId,
          igracId: socket.data.igracId,
          vrsta: 'ne-znam',
          turnToken: tokenZahtjeva,
        }, potvrda);
        ack?.(potvrda);
      }
    }));

    socket.on('reakcija:posalji', omotajSocketHandler(socket, 'reakcija:posalji', zapisSocketHandlerGreske, (payload: unknown, ...dodatniArgumenti: unknown[]) => {
      const rezultatSheme = ShemaReakcija.safeParse(payload);
      if (!rezultatSheme.success || dodatniArgumenti.length > 0) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Poslana poruka nije ispravna.' });
        return;
      }
      if (!provjeriDogadaj(socket.data.igracId, 'reakcija:posalji')) return;
      const { poruka } = rezultatSheme.data;

      const stanje = dohvatiPartijuZaSocket(socket);
      if (!stanje || stanje.zavrsena) return;
      const sada = sat.sada();
      const zadnja = stanje.zadnjeReakcije.get(socket.data.igracId) ?? 0;
      if (sada - zadnja < 2000) return; // RS-22: tiho ignoriraj
      stanje.zadnjeReakcije.set(socket.data.igracId, sada);
      io.to(SOBA_PARTIJE(stanje.partijaId)).emit('reakcija:nova', { igracId: socket.data.igracId, poruka });
    }));

    socket.on('partija:spreman', omotajSocketHandler(socket, 'partija:spreman', zapisSocketHandlerGreske, (payload: unknown, ...dodatni: unknown[]) => {
      if (dodatni.length > 0) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Poslana poruka nije ispravna.' });
        return;
      }
      const parse = ShemaPartijaSpreman.safeParse(payload);
      if (!parse.success) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Poslana poruka nije ispravna.' });
        return;
      }
      if (!provjeriDogadaj(socket.data.igracId, 'partija:spreman')) return;
      obradiPartijaSpreman(socket, parse.data.partijaId);
    }));

    socket.on('partija:izadji', omotajSocketHandler(socket, 'partija:izadji', zapisSocketHandlerGreske, (...argumenti: unknown[]) => {
      if (argumenti.length > 0) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Poslana poruka nije ispravna.' });
        return;
      }
      if (!provjeriDogadaj(socket.data.igracId, 'partija:izadji')) return;
      const partijaId = partijaPoIgracu.get(socket.data.igracId);
      const stanje = partijaId ? partije.get(partijaId) : undefined;
      if (!stanje) return;

      if (prekiniPrazanPocetak(stanje, socket.data.igracId)) return;

      // Napuštanje tijekom Client Ready pripreme — čist retry bez kazne (Izazov → tehnicki).
      if (
        !stanje.zavrsena
        && !stanje.pocetakOdbrojavanjaObjavljen
        && koristiClientReady(stanje.kontekst)
        && stanje.runda === 0
      ) {
        prekiniPripremuPocetka(stanje, 'Igra nije započela. Pokušaj ponovno.', 'napustanje');
        socket.leave(SOBA_PARTIJE(stanje.partijaId));
        if (partijaPoIgracu.get(socket.data.igracId) === stanje.partijaId) {
          partijaPoIgracu.delete(socket.data.igracId);
        }
        return;
      }

      if (!stanje.zavrsena && stanje.aktivni.has(socket.data.igracId)) {
        if (stanje.kontekst === 'izazov') {
          const sudionik = stanje.sudionici.find((s) => s.igracId === socket.data.igracId);
          if (sudionik?.upravljac === 'covjek' && !stanje.izazovTerminalHint) {
            stanje.izazovTerminalHint = 'odustao';
          }
        }
        obradiPotvrdeniOdlazak(stanje, socket.data.igracId, {
          bioNaPotezu: !stanje.izborUToku && stanje.naPotezuId === socket.data.igracId,
          napadacId: stanje.napadacId,
        });
      }

      socket.leave(SOBA_PARTIJE(stanje.partijaId));
      if (partijaPoIgracu.get(socket.data.igracId) === stanje.partijaId) {
        partijaPoIgracu.delete(socket.data.igracId);
      }
    }));

    socket.on('disconnect', omotajSocketHandler(socket, 'disconnect', zapisSocketHandlerGreske, () => {
      const stav = dohvatiPartijuZaSocket(socket);
      if (stav && prekiniPrazanPocetak(stav, socket.data.igracId)) return;
      // Tijekom pripreme dopusti reconnect grace; istekom → tehnicki prekid (vidi obradiIsteklePrekide).
      pokreniCekanjePovratka(socket);
    }));

    obnoviVezuPartije(socket);
  }

  async function zapocniPrivatnuPartiju(
    sudioniciUlaz: StavkaReda[],
    postavkeSobe: PostavkePrivatneSobe,
    kodSobe: string,
  ): Promise<string> {
    if (zaustavljanje || partije.size >= maksimalnoAktivnihPartija) return '';
    const izmjesano = promijesajNiz(sudioniciUlaz);
    const pravilaSobe = postavkeSobe.pravila ?? ZADANI_PRAVILNIK;
    // Obrana: botovi samo uz Klasični (privatne sobe inače nemaju botove).
    if (sudioniciUlaz.some((s) => (s.upravljac ?? 'covjek') === 'bot') && pravilaSobe !== 'klasicni') {
      console.error(`zapocniPrivatnuPartiju: botovi nisu dopušteni uz pravilnik ${pravilaSobe}.`);
      return '';
    }
    const sudionici: SudionikPartije[] = izmjesano.map((s, sjedalo) => {
      const rangNaziv = javniRangIzPolja(s).rang;
      return {
        igracId: s.igracId,
        vrsta: s.vrsta,
        upravljac: s.upravljac ?? 'covjek',
        nadimak: s.nadimak,
        avatarId: s.avatarId,
        avatarConfig: s.avatarConfig,
        avatarRevision: s.avatarRevision,
        rang: rangNaziv === 'Piskaralo' ? null : rangNaziv,
        sjedalo,
        razina: stanjeIskustva(s.iskustvoUkupno ?? 0).razina,
        trenutniNiz: 0,
        razinaVatre: 0,
        odabranaPravila: pravilaSobe,
      };
    });
    const partijaId = randomUUID();
    const prviIgracId = sudionici[0]!.igracId;
    const brojLjudiPrivatna = sudionici.filter((s) => s.upravljac === 'covjek').length;
    const brojBotovaPrivatna = sudionici.filter((s) => s.upravljac === 'bot').length;
    const analitikaBotSnimkaPrivatna: SnimkaBotovaPocetka = brojBotovaPrivatna === 0
      ? {
        brojLjudi: brojLjudiPrivatna,
        brojBotova: 0,
        profilBotova: null,
        verzijaBotPolitike: null,
        verzijaProfilaBota: null,
      }
      : {
        brojLjudi: brojLjudiPrivatna,
        brojBotova: brojBotovaPrivatna,
        profilBotova: 'prilagodeno',
        verzijaBotPolitike: null,
        verzijaProfilaBota: null,
      };

    const stanje: StanjeStola = {
      partijaId,
      pocetakPartijeMs: sat.sada(),
      mod: 'cetiri_igraca',
      pravila: pravilaSobe,
      spojeniDvoboj: false,
      kontekst: 'privatna',
      politika: politikaZaKontekst('privatna'),
      analitikaBotSnimka: analitikaBotSnimkaPrivatna,
      sudionici,
      aktivni: new Set(sudionici.map((s) => s.igracId)),
      eliminirani: [],
      turnToken: randomUUID(),
      brojacRedovnihPoteza: noviBrojacRedovnihPoteza(),
      verzijaStanja: 1,
      cacheIshodaNaredbi: stvoriCacheIshodaNaredbi(),
      naPotezuId: prviIgracId,
      napadacId: null,
      trazenaSlova: null,
      zadnjaRijec: null,
      zadnjaRijecIgracId: null,
      zadnjaRijecVrsta: null,
      zadnjiIzvorPocetne: null,
      analitikaOtvaranjaRedni: 0,
      analitikaProzor: null,
      iskoristeneGrupe: new Set(),
      potrosioGrupu: new Map(),
      brojOdigranih: 0,
      runda: 0,
      redniBroj: 0,
      tutorialPauza: null,
      tutorialCestitkaOdradena: false,
      tutorialSamostalniDio: false,
      tutorialIspadanjeOdradena: false,
      tutorialPrilikaRijec: null,
      tutorialPrilikaOdradena: false,
      tutorialPrvaRijecMs: null,
      tutorialPomocIzbacilaBota: null,
      tutorialOdgodjenaRadnja: null,
      tutorialOdgodiZakljucak: false,
      tutorialOdgodjenaEliminacija: null,
      vrijemePocetkaPotezaMs: sat.sada(),
      timerHandle: null,
      izborUToku: true,
      izborHandle: null,
      istekIzboraIso: null,
      sljedeciNaPotezuId: prviIgracId,
      fazaPocetka: 'odbrojavanje',
      pocetakOdbrojavanjaObjavljen: false,
      clientReadyPrihvatljiv: true,
      spremanostHandle: null,
      izazovAttemptId: null,
      eliminacije: [],
      eliminacijeBrojac: new Map(),
      zadnjiPotezi: new Map(),
      zadnjeReakcije: new Map(),
      grupeSNagradom: new Map(sudionici.map((s) => [s.igracId, new Map<string, number | null>()])),
      grupeZaDostignuca: new Map(sudionici.map((s) => [s.igracId, new Set<string>()])),
      pocetneKolekcijskeGrupe: new Map(sudionici.map((s) => [s.igracId, new Set<string>()])),
      noveGrupeSNagradom: new Map(sudionici.map((s) => [s.igracId, new Map<string, number | null>()])),
      noveGrupeKolekcije: new Map(sudionici.map((s) => [s.igracId, new Map<string, MetapodatakOtkljucanjaKolekcije>()])),
      streakovi: new Map(sudionici.map((s) => [s.igracId, 0])),
      statistikeRijeci: new Map(sudionici.map((s) => [s.igracId, novaStatistikaRijeci()])),
      iskustvoPrije: new Map(sudionici.map((s) => [s.igracId, 0])),
      stavkeIskustva: new Map(sudionici.map((s) => [s.igracId, []])),
      napredakDostignuca: new Map(sudionici.map((s) => [s.igracId, {}])),
      napredakDostignucaPrije: new Map(sudionici.map((s) => [s.igracId, { razina: s.razina }])),
      najavljenaDostignuca: new Map(sudionici.map((s) => [s.igracId, new Set<string>()])),
      statusSpremanja: 'nije_zavrsena',
      brojPokusajaSpremanja: 0,
      retrySpremanjaHandle: null,
      zavrsnoSpremanje: null,
      ponoviZavrsnoSpremanje: null,
      upisiPotezaUTijeku: [],
      zapisiPotezaZaOsigurati: [],
      zapisiUcinakaZaOsigurati: [],
      zapisiEliminacijaZaOsigurati: [],
      osigurajPocetakPartije: null,
      treningNeaktivnost: null,
      treningRokovi: null,
      treningGeneration: 0,
      treningUpozorenjeHandle: null,
      treningZatvaranjeHandle: null,
      razloziEliminacije: new Map(),
      prekidiUTijeku: new Map(),
      obradaPrekidaZakazana: false,
      obradaPrekidaRetryHandle: null,
      rezultatiKraja: new Map(),
      prikazRezultataOdIso: null,
      privremeniPlasmani: null,
      ishodGamifikacijeRijeci: null,
      zavrsena: false,
      dokaz: null,
      jePrivatna: true,
      kodSobe,
      trajanjePotezaSek: timerOnemogucen ? 0 : postavkeSobe.trajanjePotezaSek,
      dopusteneVrste: new Set(postavkeSobe.dopusteneVrste),
      postavkePrivatneSobe: postavkeSobe,
    };

    partije.set(partijaId, stanje);
    for (const s of sudionici) partijaPoIgracu.set(s.igracId, partijaId);
    for (const s of sudionici) {
      aktivneVeze.dohvatiSocket(s.igracId)?.join(SOBA_PARTIJE(partijaId));
    }

    let pocetakPrivatneUspio = false;
    const osigurajPocetakPrivatne = async () => {
      if (pocetakPrivatneUspio) return;
      await zapisiPocetakPartije(
        partijaId,
        sudionici,
        new Map(sudionici.map((s) => [s.igracId, 0])),
        'cetiri_igraca',
        0,
        { pravila: pravilaSobe, spojeniDvoboj: false },
      );
      pocetakPrivatneUspio = true;
    };
    stanje.osigurajPocetakPartije = osigurajPocetakPrivatne;

    try {
      const [, grupe, grupeDostignuca] = await Promise.all([
        osigurajPocetakPrivatne(),
        ucitajOtkljucaneGrupe(sudionici),
        ucitajGrupeZaDostignuca(sudionici),
      ]);
      if (stanje.zavrsena || !partije.has(partijaId)) {
        throw new Error('Privatna partija je poništena prije najave početka.');
      }
      stanje.grupeSNagradom = grupe;
      stanje.grupeZaDostignuca = grupeDostignuca;
      stanje.pocetneKolekcijskeGrupe = new Map(
        [...grupe].map(([igracId, mape]) => [igracId, new Set([...mape.keys()].map(kolekcijskiKljucGrupe))]),
      );

      // Privatne sobe: bez Client Ready — UI je već na stolu/sobi.
      objaviPocetnoOdbrojavanje(stanje);
      return partijaId;
    } catch (greska) {
      console.error(`Neuspjelo pokretanje privatne partije ${partijaId}:`, greska);
      if (stanje.izborHandle) sat.otkazi(stanje.izborHandle);
      if (stanje.timerHandle) sat.otkazi(stanje.timerHandle);
      partije.delete(partijaId);
      for (const sudionik of sudionici) {
        if (partijaPoIgracu.get(sudionik.igracId) === partijaId) partijaPoIgracu.delete(sudionik.igracId);
        const socket = aktivneVeze.dohvatiSocket(sudionik.igracId);
        socket?.leave(SOBA_PARTIJE(partijaId));
        socket?.emit('greska', {
          kod: 'UPIS_PARTIJE_NEUSPJEO',
          poruka: 'Igru nije moguće pokrenuti zbog pogreške pri spremanju. Pokušaj ponovno.',
        });
      }
      throw greska;
    }
  }

  return {
    zapocniPartiju,
    zapocniPrivatnuPartiju,
    /** Tehnički prekid živog stola (npr. CAS Izazova nije uspio nakon starta). */
    ponistiPartiju: (partijaId: string, poruka: string) => {
      const stanje = partije.get(partijaId);
      if (stanje) ponistiStol(stanje, poruka);
    },
    /** Izazov: nakon CAS + sesije omogući partija:spreman (timeout već teče od prep_start). */
    otkljucajClientReady,
    jePartijaAktivna: (partijaId: string) => {
      const stanje = partije.get(partijaId);
      return Boolean(stanje && !stanje.zavrsena);
    },
    registrirajHandlere,
    zaustavi,
    naredbaBota,
    mozePokrenutiPartiju: () => !zaustavljanje,
    nadimak,
    nadimakIgraca: (partijaId: string, igracId: string) => {
      const stanje = partije.get(partijaId);
      return stanje ? nadimak(stanje, igracId) : igracId;
    },
    kontekstPartije: (partijaId: string) => partije.get(partijaId)?.kontekst ?? null,
    jeSudionikPartije: (partijaId: string, igracId: string) => {
      const stanje = partije.get(partijaId);
      return Boolean(stanje?.sudionici.some((s) => s.igracId === igracId));
    },
    partijaIdZaIgraca: (igracId: string) => partijaPoIgracu.get(igracId) ?? null,
    imaAktivnuPartiju: (igracId: string) => {
      const partijaId = partijaPoIgracu.get(igracId);
      const stanje = partijaId ? partije.get(partijaId) : undefined;
      return Boolean(stanje && !stanje.zavrsena);
    },
    /** Istina dok partija traje ili se njezin rezultat još sprema; fond botova tek tada oslobađa identitet. */
    imaNezavrsenuObradu: (igracId: string) => {
      const partijaId = partijaPoIgracu.get(igracId);
      const stanje = partijaId ? partije.get(partijaId) : undefined;
      return Boolean(stanje && (!stanje.zavrsena || stanje.statusSpremanja !== 'rezultati_spremljeni'));
    },
    brojAktivnihPartija: () => partije.size,
    brojAktivnihTreninga,
    brojIstekaBota: () => brojIstekaBota,
    brojNamjernihIstekaBota: () => brojNamjernihIstekaBota,
    botoviPartije: (partijaId: string) => partije.get(partijaId)?.sudionici.filter((sudionik) => sudionik.upravljac === 'bot').map((sudionik) => sudionik.igracId) ?? [],
    pregledBotova: () => [...partije.values()].filter((stanje) => !stanje.zavrsena || stanje.statusSpremanja !== 'rezultati_spremljeni').flatMap((stanje) => stanje.sudionici.filter((sudionik) => sudionik.upravljac === 'bot').map((sudionik) => ({
      igracId: sudionik.igracId,
      partijaId: stanje.partijaId,
      mod: stanje.mod,
      kontekst: stanje.kontekst,
      pocetakPartijeMs: stanje.pocetakPartijeMs,
      aktivan: stanje.aktivni.has(sudionik.igracId),
      naPotezu: !stanje.zavrsena && !stanje.izborUToku && stanje.naPotezuId === sudionik.igracId,
      status: stanje.zavrsena ? stanje.statusSpremanja : stanje.runda === 0 ? 'pokretanje' : stanje.izborUToku ? 'izbor_rijeci' : 'u_partiji',
    }))),
    oznaciNamjerniIstek,
    dohvatiPotez: (partijaId: string) => {
      const stanje = partije.get(partijaId);
      return stanje ? snimkaPoteza(stanje) : null;
    },
    prekiniZbogGreskeBota,
    /** Interni ulaz za bot kontroler; poštuje RS-22 cooldown, dopušta i kratko nakon kraja dok soba živi. */
    posaljiReakcijuSudionika(partijaId: string, igracId: string, poruka: BrzaPoruka): boolean {
      const stanje = partije.get(partijaId);
      if (!stanje || !stanje.sudionici.some((s) => s.igracId === igracId)) return false;
      const sada = sat.sada();
      const zadnja = stanje.zadnjeReakcije.get(igracId) ?? 0;
      if (sada - zadnja < 2000) return false;
      stanje.zadnjeReakcije.set(igracId, sada);
      io.to(SOBA_PARTIJE(stanje.partijaId)).emit('reakcija:nova', { igracId, poruka });
      return true;
    },
    nadopuniPotroseneGrupe(rjecnikRef: Pick<RjecnikSucelje, 'grupeZa'>): number {
      let ukupno = 0;
      for (const stanje of partije.values()) {
        if (stanje.zavrsena) continue;
        const odigrani = [...new Set(stanje.potrosioGrupu.values())];
        ukupno += nadopuniIskoristeneGrupe(rjecnikRef, stanje.iskoristeneGrupe, odigrani);
      }
      return ukupno;
    },
  };
}
