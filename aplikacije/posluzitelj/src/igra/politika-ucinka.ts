import type { KontekstPartije } from 'zajednicko';

/**
 * Što partija smije trajno upisati i nagraditi (ADR-017). Odabire se pri stvaranju stola;
 * klijent je ne može promijeniti.
 */
export interface PolitikaUcinkaPartije {
  kontekst: KontekstPartije;
  /** partije, sudionici_partije, potezi i završni upis u bazu */
  zapisujePovijest: boolean;
  /**
   * XP stavke tijekom partije i zbroj u iskustvoUkupno.
   * Rang, DNK, forma, bodovi i rani poraz i dalje samo u javnom završnom upisu.
   */
  dajeNapredak: boolean;
  /** kolekcije riječi i dostignuća (svi konteksti) */
  dajeDostignucaIKolekcije: boolean;
  /** Ako true, registrirani ljudski trening-sudionik trajno sprema vlastite riječi (legacy; kolekcija ide preko dajeDostignucaIKolekcije). */
  zapisujeKolekcijuTreninga: boolean;
}

const POLITIKE: Record<KontekstPartije, PolitikaUcinkaPartije> = {
  javna: { kontekst: 'javna', zapisujePovijest: true, dajeNapredak: true, dajeDostignucaIKolekcije: true, zapisujeKolekcijuTreninga: false },
  privatna: { kontekst: 'privatna', zapisujePovijest: true, dajeNapredak: true, dajeDostignucaIKolekcije: true, zapisujeKolekcijuTreninga: false },
  /**
   * Povijest partije i poteza treba prijavi riječi (FK), kao izazov.
   * Završni marker privatna_gamifikacija i dalje isključuje rang, DNK i formu.
   */
  trening: { kontekst: 'trening', zapisujePovijest: true, dajeNapredak: true, dajeDostignucaIKolekcije: true, zapisujeKolekcijuTreninga: false },
  /**
   * Pokušaji/završeci Izazova su autoritet za challenge XP (PR04); riječi dodaju i profilni XP.
   * zapisujePovijest: partije+potezi radi prijave riječi (FK).
   * Kolekcija i opća dostignuća riječi uključeni; bez ranga/DNK/forme.
   */
  izazov: { kontekst: 'izazov', zapisujePovijest: true, dajeNapredak: true, dajeDostignucaIKolekcije: true, zapisujeKolekcijuTreninga: false },
  /**
   * Onboarding: povijest radi prijave riječi (FK), bez XP-a, kolekcije, ranga i dostignuća.
   */
  tutorial: { kontekst: 'tutorial', zapisujePovijest: true, dajeNapredak: false, dajeDostignucaIKolekcije: false, zapisujeKolekcijuTreninga: false },
};

export function politikaZaKontekst(kontekst: KontekstPartije): PolitikaUcinkaPartije {
  return POLITIKE[kontekst];
}

export type RezultatPokretanja = 'pokrenuta' | 'limit' | 'zaustavljanje' | 'greska';

export type RezultatNaredbe =
  | { ishod: 'prihvacen' }
  | { ishod: 'odbijen'; kod: import('zajednicko').OdbijenPotez['kod']; poruka: string }
  | { ishod: 'ignoriran'; razlog: 'nema_partije' | 'zavrsena' | 'nije_na_potezu' | 'sustav_bira' | 'nije_sudionik' };

/** Snimka poteza za promatrače motora (bot kontroler). `iskoristeneGrupe` je živi skup partije: samo čitati. */
export interface DogadajPoteza {
  partijaId: string;
  kontekst: KontekstPartije;
  zavrsena: boolean;
  izborUToku: boolean;
  /**
   * PR05: eksplicitna faza. Bot (PR07) planira jednu odluku po tokenu;
   * novi token u dokaz_nastavka dopušta isti bot da odigra dokaz nakon vlastite riječi.
   */
  faza?: import('zajednicko').FazaPoteza;
  /** PR05: pravilnik stola — bot bira politiku „ka” / dokaza po pravilniku. */
  pravila?: import('zajednicko').PravilnikPartije;
  naPotezuId: string | null;
  turnToken: string;
  trazenaSlova: string | null;
  zadnjaRijec: string | null;
  /** Autor zadnje riječi; `null` za sustavsku početnu. */
  zadnjaRijecIgracId?: string | null;
  /** `rijec` = ljudski/bot potez; `sustav_rijec` = otvaranje runde. */
  zadnjaRijecVrsta?: 'rijec' | 'sustav_rijec' | null;
  /** Snimljeni profil botova partije (`pocetnik` / `iskusni` / … / `prilagodeno`). */
  profileIdBota?: import('zajednicko').ProfilBotaIzazova | 'prilagodeno' | null;
  istekPotezaMs: number | null;
  pocetakPotezaMs: number;
  trajanjePotezaMs: number;
  iskoristeneGrupe: ReadonlySet<string>;
  dopusteneVrste?: ReadonlySet<import('zajednicko').VrstaRijeci>;
  /** Koliko je redovnih poteza igrač na redu već razriješio u ovoj partiji. */
  zavrseniRedovniPoteziBota?: number;
  sudionici: readonly { igracId: string; upravljac: 'covjek' | 'bot'; aktivan: boolean }[];
  /** Tutorial: prvi krug (čovjek + 2 bota) još nije završen — botovi ne izbacuju nikoga. */
  tutorialPrviKrug?: boolean;
  /** Tutorial: botovi ne igraju dok igrač ne potvrdi objašnjenje. */
  tutorialPauza?: boolean;
  /** Broj prihvaćenih riječi igrača/botova (bez sustavske početne). */
  brojOdigranihPoteza?: number;
  /** PR05: tko dokazuje / tko čeka — bot ne emitira ispadanje čekača prije potvrde. */
  dokaz?: {
    autorId: string;
    cekateljId: string;
    cekateljVecIspao: boolean;
  } | null;
}
