import type { StanjeReda } from 'zajednicko';

export const TEKST_BOTOVI_POPUNJAVAJU =
  'Ako nema dovoljno igrača, botovi popunjavaju slobodna mjesta.';
export const TEKST_POPUNI_ODMAH = 'Popuni odmah botovima';
export const TEKST_POPUNA_SAMO_SAM =
  'Popuna odmah dostupna je samo kad si jedini igrač u redu.';
export const TEKST_CEKAMO_SLOBODNOG_BOTA = 'Čekamo slobodnog bota.';

export function brojLjudiURedu(stanje: StanjeReda): number {
  if (typeof stanje.brojLjudiURedu === 'number') return stanje.brojLjudiURedu;
  return stanje.mjesta.filter((mjesto) => mjesto !== null && !mjesto.jeBot).length;
}

export function popunaBotovaAktivna(stanje: StanjeReda): boolean {
  if (stanje.popunaBotovimaOmogucena === true) return true;
  if (stanje.popunaBotovimaOmogucena === false) return false;
  return stanje.smijePopunitiBotovima === true
    || Boolean(stanje.sljedeciBotUlazIso)
    || stanje.cekaSlobodnogBota === true;
}

export function smijePrikazatiGumbPopune(stanje: StanjeReda): boolean {
  return stanje.smijePopunitiBotovima === true && brojLjudiURedu(stanje) === 1;
}

export function trebaObjasnjenjePopune(stanje: StanjeReda): boolean {
  return popunaBotovaAktivna(stanje) && brojLjudiURedu(stanje) >= 2;
}

export function tekstOdbrojavanjaBota(sekunde: number): string {
  return `Botovi ulaze za ${sekunde} s`;
}

export function tekstOnlineIgraca(broj: number): string {
  return `Online igrača: ${broj}`;
}

export function tekstOnlineIgracaPopup(broj: number): string {
  return `Trenutno ${broj} igrača online`;
}

export type UmamiKantaOnline = '1' | '2-5' | '6-20' | '21plus';
export type UmamiKantaLjudi = '1' | '2' | '3';
export type UmamiKantaCekanja = '0-5' | '6-10' | '11-20' | '21plus';

export function kantaOnlineLjudi(broj: number): UmamiKantaOnline {
  if (broj <= 1) return '1';
  if (broj <= 5) return '2-5';
  if (broj <= 20) return '6-20';
  return '21plus';
}

export function kantaLjudiURedu(broj: number): UmamiKantaLjudi {
  if (broj <= 1) return '1';
  if (broj === 2) return '2';
  return '3';
}

export function kantaCekanjaSek(sekunde: number): UmamiKantaCekanja {
  if (sekunde <= 5) return '0-5';
  if (sekunde <= 10) return '6-10';
  if (sekunde <= 20) return '11-20';
  return '21plus';
}

export function sekundeDoUlaskaBota(preostaloMs: number): number | null {
  if (!(preostaloMs > 0)) return null;
  return Math.max(1, Math.ceil(preostaloMs / 1000));
}

export function preostaloDoUlaskaBotaMs(ulaz: {
  sljedeciBotUlazIso: string | null | undefined;
  serverVrijemeIso: string | null | undefined;
  primljenoUMs: number;
  sadaMs: number;
}): number | null {
  if (!ulaz.sljedeciBotUlazIso) return null;
  const rok = Date.parse(ulaz.sljedeciBotUlazIso);
  if (!Number.isFinite(rok)) return null;
  const serverUTrenutku = ulaz.serverVrijemeIso ? Date.parse(ulaz.serverVrijemeIso) : Number.NaN;
  const pomak = Number.isFinite(serverUTrenutku) ? serverUTrenutku - ulaz.primljenoUMs : 0;
  return Math.max(0, rok - (ulaz.sadaMs + pomak));
}
