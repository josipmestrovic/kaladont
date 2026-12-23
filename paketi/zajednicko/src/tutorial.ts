/**
 * Onboarding tutorial (#317): fiksna početna riječ, koraci vodilje i lokalni ključ.
 * `suh` je u hrLexu 1.3: 590 igrivih uh- nastavaka, nijedan nije mrtav, min. 21 daljnji nastavak.
 */
export const TUTORIAL_POCETNA_RIJEC = 'suh';

export const TUTORIAL_KORACI = [
  'avatar',
  'unos',
  'bot1',
  'bot2',
  'samostalno',
  'ispadanje',
  'zavrsetak',
] as const;

export type TutorialKorak = (typeof TUTORIAL_KORACI)[number];

export const KLJUC_TUTORIAL_ODRADEN = 'kaladont_tutorial_odraden';

export function jeTutorialKorak(vrijednost: string | null | undefined): vrijednost is TutorialKorak {
  return Boolean(vrijednost && (TUTORIAL_KORACI as readonly string[]).includes(vrijednost));
}
