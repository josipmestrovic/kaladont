/** Pozivnica privatne sobe koristi živi origin, ne fiksni produkcijski host. */

const KOD_SOBE = /^[2-9A-HJ-NP-Z]{6}$/;

export function jeKodPrivatneSobe(kod: string | null | undefined): boolean {
  return typeof kod === 'string' && KOD_SOBE.test(kod.trim().toUpperCase());
}

export function poveznicaPrivatneSobe(origin: string, kod: string): string {
  const baza = origin.replace(/\/+$/, '');
  return `${baza}/soba/${kod.trim().toUpperCase()}`;
}

export function tekstPozivnicePrivatneSobe(origin: string, kod: string): string {
  return ['Igrajmo Kaladont u privatnoj sobi!', poveznicaPrivatneSobe(origin, kod)].join('\n');
}

export function istakniPozivnicuIzQueryja(vrijednost: string | null | undefined): boolean {
  return vrijednost === '1';
}
