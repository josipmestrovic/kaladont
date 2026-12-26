/**
 * Klijentski filteri feeda `/obavijesti` (#349).
 * Nema novog API-ja: max 20 poruka već stiže u jednom GET-u.
 */
import {
  TIP_SANDUCIC_DOBRODOSLICA,
  TIP_SANDUCIC_EMAIL_POTVRDEN,
  TIP_SANDUCIC_FEEDBACK,
  TIP_SANDUCIC_FORMA_10,
  TIP_SANDUCIC_GOST_SAZETAK_5,
  TIP_SANDUCIC_IZAZOV_MILESTONE,
  TIP_SANDUCIC_NAJOPASNIJE_SAVJET,
  TIP_SANDUCIC_NOVA_KOLEKCIONARSKA_RAZINA,
  TIP_SANDUCIC_NOVA_XP_RAZINA,
  TIP_SANDUCIC_NOVA_ZVJEZDICA,
  TIP_SANDUCIC_PRIJAVA_IGRACA_NIJE_UVAZENA,
  TIP_SANDUCIC_PRIJAVA_IGRACA_UVAZENA,
  TIP_SANDUCIC_PRIJAVA_RIJEC_DODANA,
  TIP_SANDUCIC_PRIJAVA_RIJEC_NIJE_DODANA,
  TIP_SANDUCIC_PRIJAVA_RIJEC_NIJE_UKLONJENA,
  TIP_SANDUCIC_PRIJAVA_RIJEC_UKLONJENA,
  TIP_SANDUCIC_PROMJENA_RANGA,
  TIP_SANDUCIC_PRVA_IGRA,
  TIP_SANDUCIC_TEST,
} from 'zajednicko';

export const FILTERI_SANUCICA = ['sve', 'nagrade', 'sistem', 'igra'] as const;
export type FilterSanducica = (typeof FILTERI_SANUCICA)[number];

export const NATPISI_FILTERA_SANUCICA: Record<FilterSanducica, string> = {
  sve: 'Sve',
  nagrade: 'Nagrade',
  sistem: 'Sistem',
  igra: 'Igra',
};

const TIPOVI_NAGRADA = new Set<string>([
  TIP_SANDUCIC_NOVA_XP_RAZINA,
  TIP_SANDUCIC_NOVA_ZVJEZDICA,
  TIP_SANDUCIC_NOVA_KOLEKCIONARSKA_RAZINA,
  TIP_SANDUCIC_PROMJENA_RANGA,
  TIP_SANDUCIC_IZAZOV_MILESTONE,
]);

const TIPOVI_IGRE = new Set<string>([
  TIP_SANDUCIC_PRVA_IGRA,
  TIP_SANDUCIC_FORMA_10,
  TIP_SANDUCIC_GOST_SAZETAK_5,
  TIP_SANDUCIC_NAJOPASNIJE_SAVJET,
]);

const TIPOVI_SISTEMA = new Set<string>([
  TIP_SANDUCIC_DOBRODOSLICA,
  TIP_SANDUCIC_EMAIL_POTVRDEN,
  TIP_SANDUCIC_FEEDBACK,
  TIP_SANDUCIC_PRIJAVA_RIJEC_DODANA,
  TIP_SANDUCIC_PRIJAVA_RIJEC_UKLONJENA,
  TIP_SANDUCIC_PRIJAVA_RIJEC_NIJE_DODANA,
  TIP_SANDUCIC_PRIJAVA_RIJEC_NIJE_UKLONJENA,
  TIP_SANDUCIC_PRIJAVA_IGRACA_UVAZENA,
  TIP_SANDUCIC_PRIJAVA_IGRACA_NIJE_UVAZENA,
  TIP_SANDUCIC_TEST,
]);

export function jeFilterSanducica(vrijednost: string | null | undefined): vrijednost is FilterSanducica {
  return FILTERI_SANUCICA.includes(vrijednost as FilterSanducica);
}

export function filterSanducicaIzUpita(vrijednost: string | null | undefined): FilterSanducica {
  return jeFilterSanducica(vrijednost) ? vrijednost : 'sve';
}

export function skupinaPorukeSanducica(tip: string): Exclude<FilterSanducica, 'sve'> {
  if (TIPOVI_NAGRADA.has(tip)) return 'nagrade';
  if (TIPOVI_IGRE.has(tip)) return 'igra';
  if (TIPOVI_SISTEMA.has(tip)) return 'sistem';
  return 'sistem';
}

export function porukaProlaziFilterSanducica(tip: string, filter: FilterSanducica): boolean {
  if (filter === 'sve') return true;
  return skupinaPorukeSanducica(tip) === filter;
}

export function filtrirajPorukeSanducica<T extends { tip: string }>(
  poruke: readonly T[],
  filter: FilterSanducica,
): T[] {
  return poruke.filter((poruka) => porukaProlaziFilterSanducica(poruka.tip, filter));
}
