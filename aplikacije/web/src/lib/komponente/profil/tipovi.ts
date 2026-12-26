import type { AvatarConfigV1, BrojacDostignuca, DnkProfil, ModPartije } from 'zajednicko';

export interface StatistikaRijeci {
  najduziStreak: number;
  otkriveneJakoRijetkeGrupe: number;
  otkriveneSrednjeRijetkeGrupe: number;
  otkriveneRijetkeGrupe: number;
  upisaneDugeRijeci: number;
  upisaneSrednjeDugeRijeci: number;
  upisaneJakoDugeRijeci: number;
  najduzaRijec: string | null;
  najduzaRijecGrafemi: number;
  najrjedaRijec: string | null;
  najrjedaRijecFrekvencija: number | null;
}

export interface FormaProfil {
  status: 'nema_podataka' | 'prikupljanje' | 'pocetna_procjena' | 'puna_procjena';
  naziv: string | null;
  razina: number | null;
  vrijednost: number | null;
  brojPobjeda: number;
  brojPartija: number;
  trend: { smjer: 'gore' | 'dolje' | 'isto'; razlika: number; prethodnaVrijednost: number } | null;
  rezultati: { partijaId: string; kraj: string; plasman: number; bodovi: number; eliminacije: number }[];
  trenutniNiz: number;
  najboljiNiz: number;
  razinaVatre: 0 | 1 | 2 | 3;
  sljedeciBonusPostotak: number;
}

export interface DnkMetrike {
  eliminacijePoPartiji: number;
  nizPrihvacenihRijeci: number;
  prosjekPrihvacenogPotezaMs: number;
  dugeRijeciPoPartiji: number;
  rijetkeRijeciPoPartiji: number;
}

export interface Dostignuce {
  id: string;
  naziv: string;
  opis: string;
  kategorija: 'napredak' | 'rijeci' | 'vjestina' | 'kaladont' | 'igra';
  pragovi: readonly number[];
  vrijediUPrivatnoj: boolean;
  brojac: BrojacDostignuca;
  razina: number;
  vrijednost: number;
  sljedeciPrag: number | null;
  novo?: boolean;
  /** Udio igrača (0–100) koji su ostvarili prikazanu zvjezdicu; null = nedostupno. */
  ostvarenostGlobalno?: number | null;
}

export interface OsobniRekordi {
  najboljiNizPobjeda: number;
  nizPrihvacenihRijeci: number;
  najduzaRijec: string | null;
  najduzaRijecGrafemi: number;
  najbrziPrihvaceniPotezMs: number | null;
}

export interface NapredakIzazovaProfil {
  trenutniLevel: number;
  zavrseniIzazovi: number;
  zvjezdice: 0 | 1 | 2 | 3 | 4 | 5;
  napredakDoSljedeceg: { zavrseno: number; ukupno: number } | null;
  milestoneNagrade?: { prag: 15 | 30 | 45 | 60; osvojeno: boolean; awardedXp: number | null; naziv: string }[];
}

export interface FormatStatistika {
  odigrane: number;
  pobjede: number;
  eliminacije: number;
  bodovi: number;
  prosjekBodova: number;
  forma: FormaProfil;
}

/** Zajednički javni dio profila (vlastiti i javni). */
export interface JavniDioProfila {
  igracId: string;
  nadimak: string;
  avatarId: number;
  avatarConfig: AvatarConfigV1 | null;
  avatarSlikaHash?: string | null;
  odigrane: number;
  pobjede: number;
  eliminacijeUkupno: number;
  bodoviUkupno: number;
  prosjekBodova: number;
  rang: string;
  odigrane1v1: number;
  pobjede1v1: number;
  eliminacije1v1: number;
  bodovi1v1: number;
  prosjekBodova1v1: number;
  rang1v1: string;
  rangBrojPartija?: number;
  rangUcinak?: number;
  odigraneJavne?: number;
  pobjedeJavne?: number;
  eliminacijeJavne?: number;
  dnk: DnkProfil & { metrike: DnkMetrike };
  formati?: Record<ModPartije, FormatStatistika>;
  forma: { cetiriIgraca: FormaProfil; triIgraca?: FormaProfil; dvaIgraca: FormaProfil };
  prosjecnaOcjenaIgre: number | null;
  iskustvo: { razina: number; ukupno: number; uRazini: number; doIduce: number | null };
  stilIgre: 'agresivan' | 'uravnotežen' | 'dobrica' | 'neodređen';
  statistikaRijeci: StatistikaRijeci | null;
  ciljeviRijeci: { rijetke: { ukupno: number }; duge: { ukupno: number } };
  dostignuca: {
    ukupnoZvjezdica: number;
    maksimalnoZvjezdica: number;
    ukupnoOtkljucanih: number;
    dostignuca: Dostignuce[];
  };
  osobniRekordi?: OsobniRekordi;
  napredakIzazova?: NapredakIzazovaProfil;
}

export interface VlastitiProfil extends JavniDioProfila {
  vrsta: 'gost' | 'registriran' | 'admin';
  email: string | null;
  emailPotvrdjen: boolean;
  aktivnostDana?: { trenutniNiz: number; najboljiNiz: number; zadnjiAktivniDatum: string | null };
}

export interface JavniProfil extends JavniDioProfila {
  mozeVidjetiAktivnost?: boolean;
  jeBot?: boolean;
}

export type PogledProfila = 'pregled' | 'zbirka' | 'povijest';
export type DetaljZbirke = 'kartice' | 'dostignuca' | 'kolekcija';

export type StanjeProfilaPogleda = {
  pogled: PogledProfila;
  detaljZbirke: DetaljZbirke;
};

/** Stari `#dostignuca` i `#rijeci` ostaju u adresi; kanonski hash se piše tek na novi klik. */
export function stanjeIzHasha(hash: string): StanjeProfilaPogleda | null {
  const cisti = hash.replace(/^#/, '');
  if (cisti === '' ) return null;
  if (cisti === 'pregled' || cisti === 'opcenito' || cisti === 'statistika') {
    return { pogled: 'pregled', detaljZbirke: 'kartice' };
  }
  if (cisti === 'zbirka') return { pogled: 'zbirka', detaljZbirke: 'kartice' };
  if (cisti === 'zbirka-dostignuca' || cisti === 'dostignuca') {
    return { pogled: 'zbirka', detaljZbirke: 'dostignuca' };
  }
  if (cisti === 'zbirka-kolekcija' || cisti === 'rijeci') {
    return { pogled: 'zbirka', detaljZbirke: 'kolekcija' };
  }
  if (cisti === 'povijest') return { pogled: 'povijest', detaljZbirke: 'kartice' };
  return null;
}

export function hashZaStanje(stanje: StanjeProfilaPogleda): string {
  if (stanje.pogled === 'zbirka') {
    if (stanje.detaljZbirke === 'dostignuca') return '#zbirka-dostignuca';
    if (stanje.detaljZbirke === 'kolekcija') return '#zbirka-kolekcija';
    return '#zbirka';
  }
  return `#${stanje.pogled}`;
}

/** Strelice i Home/End. Na krajevima tab ostaje, ne omata se. */
export function pomakniTabProfila(
  trenutni: PogledProfila,
  tipka: string,
  tabovi: readonly PogledProfila[],
): PogledProfila | null {
  const indeks = tabovi.indexOf(trenutni);
  if (indeks < 0 || tabovi.length === 0) return null;
  if (tipka === 'Home') return tabovi[0]!;
  if (tipka === 'End') return tabovi[tabovi.length - 1]!;
  if (tipka === 'ArrowRight') return indeks < tabovi.length - 1 ? tabovi[indeks + 1]! : trenutni;
  if (tipka === 'ArrowLeft') return indeks > 0 ? tabovi[indeks - 1]! : trenutni;
  return null;
}

export function formaTroboja(profil: JavniDioProfila): FormaProfil | null {
  if (profil.formati) return profil.formati.tri_igraca?.forma ?? null;
  return profil.forma.triIgraca ?? null;
}

export function formatirajTrajanjeMs(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || ms <= 0) return '—';
  const sekunde = ms / 1000;
  return `${sekunde.toLocaleString('hr-HR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;
}
