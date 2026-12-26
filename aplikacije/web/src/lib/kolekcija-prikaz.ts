/** Prikaz stranice /kolekcija: filteri, oznake, a11y progress i prazan ekran. */
import { oblikRijeci } from '$lib/dijeljenje/gramatika.js';
import type { KolekcijaSazetak } from '$lib/komponente/kolekcija-sazetak.js';

export const CILJ_LEGENDA_RJECNIKA = 10_000;
export const DEBOUNCE_PRETRAGE_KOLEKCIJE_MS = 350;

export type FilterKategorijeKolekcije =
  | 'sve'
  | 'imenica'
  | 'glagol'
  | 'pridjev_prilog'
  | 'zamjenica'
  | 'broj'
  | 'prijedlog'
  | 'veznik'
  | 'cestica'
  | 'uzvik';

export type FilterRijetkostiKolekcije =
  | 'sve'
  | 'rijetka'
  | 'srednje_rijetka'
  | 'jako_rijetka'
  | 'nije_rijetka';

export type FilterDuljineKolekcije = 'sve' | 'duga' | 'srednje_duga' | 'jako_duga';
export type SortKolekcije = 'najnovije' | 'abecedno' | 'najrjedje';
export type RijetkostStavkeKolekcije = 'rijetka' | 'srednje_rijetka' | 'jako_rijetka';

export const KATEGORIJE_KOLEKCIJE_REDOM: readonly FilterKategorijeKolekcije[] = [
  'sve',
  'imenica',
  'glagol',
  'pridjev_prilog',
  'zamjenica',
  'broj',
  'prijedlog',
  'veznik',
  'cestica',
  'uzvik',
];

export const NAZIVI_KATEGORIJA_KOLEKCIJE: Record<FilterKategorijeKolekcije, string> = {
  sve: 'Sve vrste',
  imenica: 'Imenice',
  glagol: 'Glagoli',
  pridjev_prilog: 'Pridjevi i prilozi',
  zamjenica: 'Zamjenice',
  broj: 'Brojevi',
  prijedlog: 'Prijedlozi',
  veznik: 'Veznici',
  cestica: 'Čestice',
  uzvik: 'Usklici',
};

export const NAZIVI_RIJETKOSTI_KOLEKCIJE: Record<FilterRijetkostiKolekcije, string> = {
  sve: 'Sve rijetkosti',
  rijetka: 'Rijetke',
  srednje_rijetka: 'Srednje rijetke',
  jako_rijetka: 'Jako rijetke',
  nije_rijetka: 'Ostale',
};

export const NAZIVI_DULJINE_KOLEKCIJE: Record<FilterDuljineKolekcije, string> = {
  sve: 'Sve duljine',
  duga: 'Duge (10–11)',
  srednje_duga: 'Srednje duge (12–14)',
  jako_duga: 'Jako duge (15+)',
};

export const NAZIVI_SORTA_KOLEKCIJE: Record<SortKolekcije, string> = {
  najnovije: 'Najnovije',
  abecedno: 'Abecedno',
  najrjedje: 'Najrjeđe',
};

export interface StavkaKolekcijePrikaz {
  kljuc: string;
  rijec: string;
  vrsta: string;
  otkljucano: string;
  rijetkost: RijetkostStavkeKolekcije | null;
  brojGrafema: number;
  novo: boolean;
}

export function tekstBrojaRijeci(broj: number): string {
  const n = Math.max(0, Math.floor(broj));
  return `${n.toLocaleString('hr-HR')} ${oblikRijeci(n)}`;
}

export function tekstJosRijeci(broj: number): string {
  const n = Math.max(0, Math.floor(broj));
  return `Još ${n.toLocaleString('hr-HR')} ${oblikRijeci(n)}`;
}

export function ariaTekstNapretkaKolekcije(kolekcija: KolekcijaSazetak): string {
  const ukupno = Math.max(0, Math.floor(kolekcija.ukupnoOtkljucano));
  const prag = kolekcija.kolekcionarskaRazina.sljedeciPrag;
  const razina = kolekcija.kolekcionarskaRazina.naziv;
  if (prag === null) {
    return `${tekstBrojaRijeci(ukupno)}, razina ${razina}, najviša razina dosegnuta`;
  }
  const doSljedece = Math.max(0, prag - ukupno);
  const sljedeca = kolekcija.kolekcionarskaRazina.sljedeciNaziv ?? 'sljedeće razine';
  return `${ukupno.toLocaleString('hr-HR')} od ${prag.toLocaleString('hr-HR')} ${oblikRijeci(prag)}, razina ${razina}, još ${doSljedece.toLocaleString('hr-HR')} ${oblikRijeci(doSljedece)} do ${sljedeca}`;
}

export function postotakNapretkaKolekcije(kolekcija: KolekcijaSazetak): number {
  const prag = kolekcija.kolekcionarskaRazina.sljedeciPrag;
  if (prag === null || prag <= 0) return 100;
  return Math.min(100, (Math.max(0, kolekcija.ukupnoOtkljucano) / prag) * 100);
}

export function tekstCiljaLegende(ukupno: number): string {
  const n = Math.max(0, Math.floor(ukupno));
  if (n >= CILJ_LEGENDA_RJECNIKA) return 'Cilj 10.000 — Legenda rječnika dosegnut.';
  const fali = CILJ_LEGENDA_RJECNIKA - n;
  return `Cilj: 10.000 — Legenda rječnika. ${tekstJosRijeci(fali)} do cilja.`;
}

export function oznakaRijetkosti(rijetkost: RijetkostStavkeKolekcije | null): string | null {
  if (rijetkost === 'jako_rijetka') return 'Jako rijetka';
  if (rijetkost === 'srednje_rijetka') return 'Srednje rijetka';
  if (rijetkost === 'rijetka') return 'Rijetka';
  return null;
}

export function nazivVrsteKolekcije(vrsta: string): string {
  if (vrsta === 'pridjev' || vrsta === 'prilog') return 'Pridjev / prilog';
  if (vrsta === 'vlastito_ime') return 'Vlastito ime';
  const kljuc = vrsta as FilterKategorijeKolekcije;
  return NAZIVI_KATEGORIJA_KOLEKCIJE[kljuc] ?? vrsta;
}

export function jePraznaKolekcija(ukupnoOtkljucano: number): boolean {
  return ukupnoOtkljucano <= 0;
}

export function prikaziGostRegistracijuKolekcije(jeGost: boolean, imaNapredak: boolean, ukupno: number): boolean {
  return jeGost && (imaNapredak || ukupno > 0);
}

export function jePrekinutZahtjev(greska: unknown): boolean {
  return greska instanceof DOMException
    ? greska.name === 'AbortError'
    : greska instanceof Error && greska.name === 'AbortError';
}

export function sastaviUpitStavkiKolekcije(ulaz: {
  kategorija: FilterKategorijeKolekcije;
  rijetkost: FilterRijetkostiKolekcije;
  duljina: FilterDuljineKolekcije;
  q: string;
  sort: SortKolekcije;
  cursor?: string | null;
  limit?: number;
}): string {
  const parametri = new URLSearchParams();
  if (ulaz.kategorija !== 'sve') parametri.set('kategorija', ulaz.kategorija);
  if (ulaz.rijetkost !== 'sve') parametri.set('rijetkost', ulaz.rijetkost);
  if (ulaz.duljina !== 'sve') parametri.set('duljina', ulaz.duljina);
  const q = ulaz.q.trim();
  if (q) parametri.set('q', q.slice(0, 40));
  parametri.set('sort', ulaz.sort);
  parametri.set('limit', String(ulaz.limit ?? 40));
  if (ulaz.cursor) parametri.set('cursor', ulaz.cursor);
  return parametri.toString();
}

export function tekstPraznogFiltera(): string {
  return 'Nema riječi u ovom filteru.';
}
