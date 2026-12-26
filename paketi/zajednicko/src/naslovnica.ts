/**
 * Ugovor za objedinjeni sažetak naslovnice (`GET /api/naslovnica/sazetak`).
 * Namijenjen isključivo prikazu naslovnice / Headera — detaljne stranice zadržavaju svoje endpointe.
 * Sekcije osim `profil` smiju biti `null` kad podservis padne — klijent zadržava zadnji uspješan prikaz.
 */
import type { AvatarConfigV1 } from './avatar.js';
import type { StanjeIskustva } from './iskustvo.js';
import type { StatusSazetkaLjestvice } from './ljestvice.js';
import type { SanducicPorukaDetalj, SanducicPorukaSazetak } from './sanducic.js';

export type VrstaIgracaNaslovnice = 'gost' | 'registriran' | 'admin';

export interface NaslovnicaProfilSazetak {
  igracId: string;
  nadimak: string;
  vrsta: VrstaIgracaNaslovnice;
  avatarId: number;
  avatarConfig: AvatarConfigV1 | null;
  /** Hash generirane WebP slike; `null` ako nije dostupna. */
  avatarSlikaHash?: string | null;
  email: string | null;
  rang: string | null;
  rang1v1: string | null;
  iskustvo: StanjeIskustva;
  /**
   * Završene javne partije: Dvoboj + Troboj + Četveroboj (N2+N3+N4).
   * Ne uključuje tutorial, trening, privatne sobe ni izazove.
   */
  odigraneJavne: number;
}

export interface NaslovnicaIzazoviSazetak {
  omogucen: boolean;
  zavrseno: number;
  ukupno: number;
}

export interface NaslovnicaDnevniIzazovSazetak {
  lokalniDatum: string;
  challengeId: string;
  naziv: string;
  opisCilja: string;
  level: 1 | 2 | 3 | 4;
  format: 'DV' | 'TR' | 'CE';
  varijanta: string;
  xpBonusa: number;
  dovrsenDanas: boolean;
  statusKataloga: 'zakljucan' | 'dostupan' | 'zavrsen';
}

export interface NaslovnicaMisijeSazetak {
  dnevneAktivne: number;
  tjedneAktivne: number;
  ukupnoAktivnih: number;
  novosti: { dnevne: boolean; tjedne: boolean };
}

export interface NaslovnicaDostignucaSazetak {
  ukupnoZvjezdica: number;
  maksimalnoZvjezdica: number;
}

export interface NaslovnicaLjestviceSazetak {
  status: StatusSazetkaLjestvice;
  izracunatoU: string;
}

export interface NaslovnicaObavijestiSazetak {
  brojNeprocitanih: number;
  zaNajavu: SanducicPorukaSazetak[];
  neprocitane: SanducicPorukaDetalj[];
  sljedeciCursor: string | null;
}

export interface OdgovorNaslovnicaSazetka {
  ok: true;
  igracId: string;
  profil: NaslovnicaProfilSazetak;
  /** `null` = podservis nije uspio; klijent zadržava prethodni prikaz. */
  izazovi: NaslovnicaIzazoviSazetak | null;
  /** `null` kad izazovi nisu dostupni ili podservis padne. */
  dnevniIzazov: NaslovnicaDnevniIzazovSazetak | null;
  /**
   * `null` za gosta (misije nedostupne) ili kad podservis padne za registriranog.
   * Gost vs greška: klijent razlikuje po `profil.vrsta`.
   */
  misije: NaslovnicaMisijeSazetak | null;
  kolekcija: { ukupnoOtkljucano: number } | null;
  dostignuca: NaslovnicaDostignucaSazetak | null;
  ljestvice: NaslovnicaLjestviceSazetak | null;
  obavijesti: NaslovnicaObavijestiSazetak | null;
}
