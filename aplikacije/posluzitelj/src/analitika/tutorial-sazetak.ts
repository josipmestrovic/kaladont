import type { IshodTutoriala } from './tutorial.js';

export function ishodTutorialaIzKraja(ulaz: {
  covjekPobijedio: boolean;
  nacinIspadanja: string | null;
}): IshodTutoriala {
  if (ulaz.covjekPobijedio) return 'win';
  if (ulaz.nacinIspadanja === 'ne_znam') return 'surrender';
  return 'loss';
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
