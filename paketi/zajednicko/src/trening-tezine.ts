import type { ProfilBotaIzazova } from './izazovi.js';

/** Bitovi za Utrenirani (#194): Početnik=1, Iskusni=2, Majstor=4, Velemajstor=8. */
export const BIT_TEZINE_TRENINGA: Readonly<Record<ProfilBotaIzazova, number>> = {
  pocetnik: 1,
  iskusni: 2,
  majstor: 4,
  velemajstor: 8,
};

export function brojTezinaIzMaske(maska: number): number {
  let n = 0;
  let m = Math.max(0, Math.floor(maska)) & 0xf;
  while (m > 0) {
    n += m & 1;
    m >>= 1;
  }
  return n;
}

export function spojiTezinuUMasku(maska: number, tezina: ProfilBotaIzazova): {
  maska: number;
  nova: boolean;
  broj: number;
} {
  const bit = BIT_TEZINE_TRENINGA[tezina];
  const prije = Math.max(0, Math.floor(maska)) & 0xf;
  if ((prije & bit) !== 0) {
    return { maska: prije, nova: false, broj: brojTezinaIzMaske(prije) };
  }
  const poslije = prije | bit;
  return { maska: poslije, nova: true, broj: brojTezinaIzMaske(poslije) };
}
