import type { UmamiIzvor } from '../umami.js';

export type NacinDijeljenja = 'native' | 'clipboard' | 'legacy';

export type IshodDijeljenja =
  | { status: 'podijeljeno'; nacin: 'native' }
  | { status: 'kopirano'; nacin: 'clipboard' | 'legacy' }
  | { status: 'otkazano' }
  | { status: 'neuspjeh' };

/** Vrste dijeljenja; dnevni izazov ostaje za kasniji PR. */
export type VrstaDijeljenja =
  | 'partija'
  | 'ljestvica'
  | 'izazovi_ukupno'
  | 'izazov_pojedinacno'
  | 'profil'
  | 'dostignuce'
  | 'kolekcija'
  | 'dnevni_izazov'
  | 'privatna_soba';

export type KontekstDijeljenjaPartije = 'javna' | 'privatna' | 'trening';

export type ModDijeljenjaPartije = 'dva_igraca' | 'tri_igraca' | 'cetiri_igraca';

export interface UlazDijeljenjaPartije {
  kontekst: KontekstDijeljenjaPartije;
  mod: ModDijeljenjaPartije;
  pobjeda: boolean;
  mjesto: number;
  /** `null` kad broj vlastitih riječi nije pouzdan. */
  brojRijeci: number | null;
  kaladont: boolean;
}

export type RazdobljeDijeljenjaLjestvice =
  | 'dnevno'
  | 'tjedno'
  | 'mjesecno'
  | 'godisnje'
  | 'svih_vremena';

export interface UlazDijeljenjaLjestvice {
  mjesto: number;
  nazivMetrike: string;
  razdoblje: RazdobljeDijeljenjaLjestvice | null;
  format: 'Dvoboj' | 'Troboj' | null;
}

export interface UlazDijeljenjaIzazovaUkupno {
  zavrseno: number;
  ukupno: number;
}

export interface UlazDijeljenjaIzazovaPojedinacno {
  razina: string;
  format: string;
  varijanta: string;
}

export interface UlazDijeljenjaDnevnogIzazova {
  razina: string;
  format: string;
  varijanta: string;
}

export interface UlazDijeljenjaProfila {
  nadimak: string;
  razina: number;
  rang: string;
  odigraneJavne: number;
  /** Javni ID registriranog igrača; `null` za gosta (nema javnog URL-a). */
  javniIgracId: string | null;
}

export interface UlazDijeljenjaDostignuca {
  naziv: string;
  razina: number;
  maksimalnaRazina: number;
  /** Javni ID prikazanog registriranog profila; `null` za gosta. */
  javniIgracId: string | null;
}

export interface UlazDijeljenjaKolekcije {
  razina: string;
  brojRijeci: number;
  /** Javni ID registriranog igrača; `null` za gosta (nema javnog URL-a). */
  javniIgracId: string | null;
}

export interface PayloadUmamiDijeljenja {
  vrsta: VrstaDijeljenja;
  izvor: UmamiIzvor;
  nacin: NacinDijeljenja;
}

export interface PotezZaDijeljenje {
  igracId: string | null;
  rijec: string | null;
  /** Stabilni ključ poteza; isti `kaladont` smije se pojaviti više puta. */
  kljuc?: string;
}
