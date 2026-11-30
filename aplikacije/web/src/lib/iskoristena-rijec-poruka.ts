import { PORUKE } from 'zajednicko';

const UZORAK_OBLIKA = PORUKE.rijecIskoristenaOblik('{oblik}');
const [UVOD_OBLIKA = '', KRAJ_OBLIKA = ''] = UZORAK_OBLIKA.split('{oblik}');

/** Uvod/kraj serverske poruke o prethodno odigranom obliku (RS-28 / desktop prikaz). */
export const uvodPorukeIskoristenogOblika = UVOD_OBLIKA;
export const krajPorukeIskoristenogOblika = KRAJ_OBLIKA;

/**
 * Izvlači prethodno odigrani oblik iz serverske `RIJEC_ISKORISTENA` poruke.
 * Točna ponovna riječ (bez oblika) vraća null — UI tada prikazuje poslanu riječ.
 */
export function izvuciIskoristeniOblikIzPoruke(poruka: string): string | null {
  if (!UVOD_OBLIKA || !KRAJ_OBLIKA) return null;
  if (!poruka.startsWith(UVOD_OBLIKA) || !poruka.endsWith(KRAJ_OBLIKA)) return null;
  const oblik = poruka.slice(UVOD_OBLIKA.length, poruka.length - KRAJ_OBLIKA.length);
  return oblik.length > 0 ? oblik : null;
}
