/** Teaseri prečaca naslovnice za gosta dok je prikazana suha nula. */

export const TEASER_MISIJE_GOSTA = 'Odigraj prvu partiju';
export const TEASER_KOLEKCIJE_GOSTA = 'Odigraj prvu partiju i započni kolekciju';
export const TEASER_DOSTIGNUCA_GOSTA = 'Odigraj prvu partiju i skupljaj zvjezdice';

export function prikaziTeaserPrecacaGosta(jeGost: boolean, suhaNula: boolean): boolean {
  return jeGost && suhaNula;
}
