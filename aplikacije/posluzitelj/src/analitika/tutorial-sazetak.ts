import type { IshodTutoriala } from './tutorial.js';

export function ishodTutorialaIzKraja(ulaz: {
  covjekPobijedio: boolean;
  nacinIspadanja: string | null;
}): IshodTutoriala {
  if (ulaz.covjekPobijedio) return 'win';
  if (ulaz.nacinIspadanja === 'ne_znam') return 'surrender';
  return 'loss';
}

export function jeZavrseniIshodTutoriala(ishod: string | null | undefined): boolean {
  return ishod === 'win' || ishod === 'loss' || ishod === 'surrender';
}

/** abandoned samo na otvoren red; finalni ishod smije prepisati samo abandoned. */
export function odlukaUpisaKrajaTutoriala(ulaz: {
  postojeciIshod: string | null;
  postojeciZavrsenoU: Date | null;
  noviIshod: IshodTutoriala;
}): 'upisi' | 'prepisi-abandoned' | 'odbij' {
  if (ulaz.noviIshod === 'abandoned') {
    return ulaz.postojeciZavrsenoU == null ? 'upisi' : 'odbij';
  }
  if (ulaz.postojeciZavrsenoU == null) return 'upisi';
  if (ulaz.postojeciIshod === 'abandoned') return 'prepisi-abandoned';
  return 'odbij';
}

export function trajanjeSecOdPocetka(zapocetoU: Date, zavrsenoU: Date): number {
  return Math.max(0, Math.round((zavrsenoU.getTime() - zapocetoU.getTime()) / 1000));
}

export function nastavakUProzoru(ulaz: {
  ishod: string | null;
  zavrsenoU: Date | null;
  prvaStvarnaIgraU: Date | null;
  granicaMs: number;
}): boolean {
  if (!jeZavrseniIshodTutoriala(ulaz.ishod) || !ulaz.zavrsenoU || !ulaz.prvaStvarnaIgraU) return false;
  const delta = ulaz.prvaStvarnaIgraU.getTime() - ulaz.zavrsenoU.getTime();
  return delta >= 0 && delta <= ulaz.granicaMs;
}

export function mapirajGreskuTutoriala(kod: string | undefined): string {
  if (kod === 'RIJEC_NE_POSTOJI' || kod === 'VLASTITO_IME') return 'not_in_dict';
  if (kod === 'KRIVA_SLOVA') return 'wrong_prefix';
  if (kod === 'PREKRATKA_RIJEC') return 'too_short';
  if (kod === 'RIJEC_ISKORISTENA') return 'repeated';
  if (kod === 'TUTORIAL_PRILIKA') return 'tutorial_help';
  if (kod === 'NEDOPUSTENA_VRSTA' || kod === 'NIJE_OSNOVNI_OBLIK') return 'invalid_form';
  return 'other';
}
