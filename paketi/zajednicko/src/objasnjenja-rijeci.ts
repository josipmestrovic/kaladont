/**
 * Objašnjenja riječi za najopasnije riječi: normalizacija, duljina i izvori.
 * Oblik riječi mora odgovarati `jeDopustenOblikRijeci` nakon NFC + lower.
 */
import { jeDopustenOblikRijeci } from './grafemi.js';

export const MAKSIMALNA_DULJINA_OBJASNJENJA_RIJECI = 400;

export const IZVORI_OBJASNJENJA_RIJECI = ['llm_nacrt', 'admin'] as const;
export type IzvorObjasnjenjaRijeci = (typeof IZVORI_OBJASNJENJA_RIJECI)[number];

export const FILTERI_ADMIN_OBJASNJENJA_RIJECI = ['sve', 'bez', 'llm_nacrt', 'admin'] as const;
export type FilterAdminObjasnjenjaRijeci = (typeof FILTERI_ADMIN_OBJASNJENJA_RIJECI)[number];

export function jeIzvorObjasnjenjaRijeci(
  vrijednost: string | null | undefined,
): vrijednost is IzvorObjasnjenjaRijeci {
  return !!vrijednost && (IZVORI_OBJASNJENJA_RIJECI as readonly string[]).includes(vrijednost);
}

export function jeFilterAdminObjasnjenjaRijeci(
  vrijednost: string | null | undefined,
): vrijednost is FilterAdminObjasnjenjaRijeci {
  return !!vrijednost && (FILTERI_ADMIN_OBJASNJENJA_RIJECI as readonly string[]).includes(vrijednost);
}

/** NFC, trim i mala slova — isti ključ kao rječnik i `eliminacije_po_rijeci`. */
export function normalizirajRijecObjasnjenja(ulaz: string): string {
  return ulaz.normalize('NFC').trim().toLowerCase();
}

export function jeValjanaRijecObjasnjenja(ulaz: string): boolean {
  const rijec = normalizirajRijecObjasnjenja(ulaz);
  return rijec.length > 0 && jeDopustenOblikRijeci(rijec);
}

/**
 * Trim, ukloni kontrolne znakove, odbaci prazan tekst, HTML zagrade i predugačak unos.
 * Vraća `null` ako unos nije prihvatljiv.
 */
export function normalizirajObjasnjenjeRijeci(ulaz: unknown): string | null {
  if (typeof ulaz !== 'string') return null;
  const bezKontrole = ulaz.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  const tekst = bezKontrole.trim();
  if (!tekst) return null;
  if (tekst.length > MAKSIMALNA_DULJINA_OBJASNJENJA_RIJECI) return null;
  if (tekst.includes('<') || tekst.includes('>')) return null;
  return tekst;
}

export interface StavkaAdminObjasnjenjaRijeci {
  mjesto: number | null;
  rijec: string;
  brojEliminacija: number | null;
  objasnjenje: string | null;
  izvor: IzvorObjasnjenjaRijeci | null;
  azuriranoU: string | null;
  imaObjasnjenje: boolean;
}

export interface OdgovorAdminObjasnjenjaRijeci {
  ok: true;
  rijeci: StavkaAdminObjasnjenjaRijeci[];
}
