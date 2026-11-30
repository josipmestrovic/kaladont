/**
 * XP bonus za pobjedu protiv botova u Treningu i Izazovima (#194).
 * Homogena težina po partiji; faktor formata samo na ovaj bonus.
 */
import type { ProfilBotaIzazova } from './izazovi.js';
import { NAZIVI_PROFILA_BOTA } from './izazovi.js';

/** Osnovni XP za dvoboj (1 bot) po težini. */
export const OSNOVNI_XP_POBJEDA_BOT: Readonly<Record<ProfilBotaIzazova, number>> = {
  pocetnik: 20,
  iskusni: 50,
  majstor: 100,
  velemajstor: 200,
};

/** Broj protivničkih botova → faktor formata (2/3/4 igrača ukupno). */
export function faktorFormataPobjedeBotova(brojBotova: number): number {
  if (brojBotova <= 1) return 1;
  if (brojBotova === 2) return 1.5;
  return 2;
}

export function iskustvoPobjedeProtivBotova(
  tezina: ProfilBotaIzazova,
  brojBotova: number,
): number {
  const n = Math.max(0, Math.floor(brojBotova));
  if (n <= 0) return 0;
  const osnovni = OSNOVNI_XP_POBJEDA_BOT[tezina];
  return Math.round(osnovni * faktorFormataPobjedeBotova(n));
}

/** Gramatički naziv stavke, npr. „Pobjeda protiv 2 iskusna bota”. */
export function nazivStavkePobjedeProtivBotova(
  tezina: ProfilBotaIzazova,
  brojBotova: number,
): string {
  const n = Math.max(1, Math.floor(brojBotova));
  const oblik = oblikTezineZaPobjedu(tezina, n);
  return `Pobjeda protiv ${n} ${oblik}`;
}

function oblikTezineZaPobjedu(tezina: ProfilBotaIzazova, broj: number): string {
  if (broj === 1) {
    switch (tezina) {
      case 'pocetnik':
        return 'početnika';
      case 'iskusni':
        return 'iskusnog bota';
      case 'majstor':
        return 'majstora';
      case 'velemajstor':
        return 'velemajstora';
    }
  }
  switch (tezina) {
    case 'pocetnik':
      return 'početnika';
    case 'iskusni':
      return 'iskusna bota';
    case 'majstor':
      return 'majstora';
    case 'velemajstor':
      return 'velemajstora';
  }
}

export function kratkiNazivTezine(tezina: ProfilBotaIzazova): string {
  return NAZIVI_PROFILA_BOTA[tezina];
}
