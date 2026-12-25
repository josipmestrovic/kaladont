/**
 * Onboarding tutorial (#317): fiksna početna riječ, koraci vodilje i lokalni ključ.
 * `suh` je u hrLexu 1.3: 590 igrivih uh- nastavaka, nijedan nije mrtav, min. 21 daljnji nastavak.
 */
export const TUTORIAL_POCETNA_RIJEC = 'suh';

/** Verzija onboarding toka za analitiku; diže se kad se mijenja lijevak koraka. */
export const TUTORIAL_VERZIJA = '2';

export const TUTORIAL_KORACI = [
  'avatar',
  'unos',
  'predaja',
  'cestitka',
  'prilika',
  'ispadanje',
  'zavrsetak',
] as const;

/** Prijedlozi za prvi tutorial potez na uh; postoje i u CI fixtureu. */
export const TUTORIAL_PRVI_POTEZ_PRIJEDLOZI = ['uho', 'uha'] as const;

export type TutorialKorak = (typeof TUTORIAL_KORACI)[number];

/** Zašto je tutorial partija pauzirana dok igrač ne klikne Razumijem. */
export const TUTORIAL_PAUZA_RAZLOZI = ['uvod', 'cestitka', 'prilika', 'ispadanje'] as const;

export type TutorialPauzaRazlog = (typeof TUTORIAL_PAUZA_RAZLOZI)[number];

export const KLJUC_TUTORIAL_ODRADEN = 'kaladont_tutorial_odraden';

export function jeTutorialKorak(vrijednost: string | null | undefined): vrijednost is TutorialKorak {
  return Boolean(vrijednost && (TUTORIAL_KORACI as readonly string[]).includes(vrijednost));
}
