/** Prikaz napretka, filtera i gost napomena za dostignuća. */
import type { KategorijaDostignuca } from 'zajednicko';

export type FilterKategorijeDostignuca = 'sve' | KategorijaDostignuca;
export type FilterStatusaDostignuca = 'sva' | 'otkljucano' | 'u_tijeku' | 'zakljucano';

export const PRAG_BLIZU_OTKLJUCAVANJA = 80;
export const LIMIT_BLIZU_OTKLJUCAVANJA = 6;

export const NAZIVI_KATEGORIJA_DOSTIGNUCA: Record<KategorijaDostignuca, string> = {
  napredak: 'Napredak',
  rijeci: 'Riječi',
  vjestina: 'Vještina',
  kaladont: 'Kaladont',
  igra: 'Igra',
};

export const KATEGORIJE_DOSTIGNUCA_REDOM: readonly KategorijaDostignuca[] = [
  'napredak',
  'rijeci',
  'vjestina',
  'kaladont',
  'igra',
];

/** Gost ne može pomicati ova dostignuća; napredak kreće nakon registracije. */
export const DOSTIGNUCA_SAMO_ZA_REGISTRIRANE: ReadonlySet<string> = new Set([
  'covjek_na_misiji',
  'tjedan_pod_kontrolom',
  'stalno_si_tu',
  'glas_zajednice',
]);

export interface UlazNapretkaDostignuca {
  id: string;
  naziv: string;
  razina: number;
  vrijednost: number;
  pragovi: readonly number[];
  sljedeciPrag: number | null;
  kategorija?: KategorijaDostignuca;
}

export interface NapredakPojasaDostignuca {
  prethodniPrag: number;
  sljedeciPrag: number | null;
  postotak: number;
  maksimalno: boolean;
  blizu: boolean;
}

export function prethodniPragDostignuca(razina: number, pragovi: readonly number[]): number {
  if (razina <= 0 || pragovi.length === 0) return 0;
  return pragovi[Math.min(razina, pragovi.length) - 1] ?? 0;
}

/** Napredak unutar pojasa od prethodnog praga do sljedeće zvjezdice (0–100). */
export function izracunajNapredakPojasa(ulaz: UlazNapretkaDostignuca): NapredakPojasaDostignuca {
  const sljedeciPrag = ulaz.sljedeciPrag;
  if (sljedeciPrag === null) {
    return {
      prethodniPrag: prethodniPragDostignuca(ulaz.razina, ulaz.pragovi),
      sljedeciPrag: null,
      postotak: 100,
      maksimalno: true,
      blizu: false,
    };
  }
  const prethodniPrag = prethodniPragDostignuca(ulaz.razina, ulaz.pragovi);
  const raspon = sljedeciPrag - prethodniPrag;
  const uPojasu = Math.max(0, ulaz.vrijednost - prethodniPrag);
  const postotak = raspon <= 0 ? 100 : Math.min(100, (uPojasu / raspon) * 100);
  return {
    prethodniPrag,
    sljedeciPrag,
    postotak,
    maksimalno: false,
    blizu: postotak >= PRAG_BLIZU_OTKLJUCAVANJA && postotak < 100,
  };
}

export function tekstMaksimalneRazine(brojZvjezdica: number): string {
  const n = Math.max(0, Math.floor(brojZvjezdica));
  return `Maksimalna razina (${n}★)`;
}

export function tekstSljedeceZvjezdice(ulaz: UlazNapretkaDostignuca): string {
  if (ulaz.sljedeciPrag === null) return tekstMaksimalneRazine(ulaz.pragovi.length);
  if (ulaz.id === 'iskusnjara') return `Sljedeća zvjezdica na LVL ${ulaz.sljedeciPrag}`;
  if (ulaz.id === 'stalno_si_tu') {
    return `Sljedeća zvjezdica nakon ${ulaz.sljedeciPrag} dana zaredom`;
  }
  return `Sljedeća zvjezdica na ${ulaz.sljedeciPrag}`;
}

export function tekstVrijednostiCilja(ulaz: UlazNapretkaDostignuca): string | null {
  if (ulaz.sljedeciPrag === null) return null;
  if (ulaz.id === 'iskusnjara') return `LVL ${ulaz.vrijednost} / LVL ${ulaz.sljedeciPrag}`;
  return `${ulaz.vrijednost} / ${ulaz.sljedeciPrag}`;
}

export function ariaTekstNapretka(ulaz: UlazNapretkaDostignuca): string {
  const napredak = izracunajNapredakPojasa(ulaz);
  const cilj = tekstSljedeceZvjezdice(ulaz);
  if (napredak.maksimalno) return `${ulaz.naziv}: ${cilj}`;
  const vrijednost = tekstVrijednostiCilja(ulaz);
  return vrijednost ? `${ulaz.naziv}: ${cilj} (${vrijednost})` : `${ulaz.naziv}: ${cilj}`;
}

export function odgovaraStatusu(
  dostignuce: Pick<UlazNapretkaDostignuca, 'razina' | 'vrijednost' | 'sljedeciPrag'>,
  status: FilterStatusaDostignuca,
): boolean {
  if (status === 'sva') return true;
  if (status === 'otkljucano') return dostignuce.razina > 0;
  if (status === 'zakljucano') return dostignuce.razina <= 0;
  // u_tijeku: započet napredak koji još nije na maksimalnoj razini.
  return dostignuce.sljedeciPrag !== null && (dostignuce.razina > 0 || dostignuce.vrijednost > 0);
}

export function odgovaraPretrazi(naziv: string, upit: string): boolean {
  const cisti = upit.trim().toLocaleLowerCase('hr-HR');
  if (!cisti) return true;
  return naziv.toLocaleLowerCase('hr-HR').includes(cisti);
}

export function filtrirajDostignuca<T extends UlazNapretkaDostignuca>(
  dostignuca: readonly T[],
  filter: {
    kategorija: FilterKategorijeDostignuca;
    status: FilterStatusaDostignuca;
    upit: string;
  },
): T[] {
  // Namjerno preklapanje: djelomično otključano (razina > 0 && sljedeciPrag !== null)
  // ulazi i u „otkljucano” i u „u_tijeku”. Filter „sva” nikad ne duplicira kartice.
  return dostignuca.filter((dostignuce) => {
    if (filter.kategorija !== 'sve' && dostignuce.kategorija !== filter.kategorija) return false;
    if (!odgovaraStatusu(dostignuce, filter.status)) return false;
    return odgovaraPretrazi(dostignuce.naziv, filter.upit);
  });
}

export function odaberiBlizuOtkljucavanja<T extends UlazNapretkaDostignuca>(
  dostignuca: readonly T[],
  limit = LIMIT_BLIZU_OTKLJUCAVANJA,
): T[] {
  if (limit <= 0) return [];
  return dostignuca
    .map((dostignuce) => ({ dostignuce, napredak: izracunajNapredakPojasa(dostignuce) }))
    .filter((stavka) => stavka.napredak.blizu)
    .sort((a, b) => b.napredak.postotak - a.napredak.postotak)
    .slice(0, limit)
    .map((stavka) => stavka.dostignuce);
}

export function gostNeMozeNapredovati(id: string, jeGost: boolean): boolean {
  return jeGost && DOSTIGNUCA_SAMO_ZA_REGISTRIRANE.has(id);
}

export function tekstGostNapomeneDostignuca(id: string): string | null {
  if (!DOSTIGNUCA_SAMO_ZA_REGISTRIRANE.has(id)) return null;
  return 'Napreduje nakon registracije.';
}
