import { describe, expect, it } from 'vitest';
import {
  faktorFormataPobjedeBotova,
  iskustvoPobjedeProtivBotova,
  nazivStavkePobjedeProtivBotova,
  OSNOVNI_XP_POBJEDA_BOT,
} from '../src/iskustvo-pobjede-botova.js';
import type { ProfilBotaIzazova } from '../src/izazovi.js';

describe('iskustvo pobjede protiv botova (#194)', () => {
  it('tablica 12 kombinacija (homogena težina)', () => {
    const tezine = Object.keys(OSNOVNI_XP_POBJEDA_BOT) as ProfilBotaIzazova[];
    const ocekivano: Record<ProfilBotaIzazova, [number, number, number]> = {
      pocetnik: [20, 30, 40],
      iskusni: [50, 75, 100],
      majstor: [100, 150, 200],
      velemajstor: [200, 300, 400],
    };
    for (const tezina of tezine) {
      expect(iskustvoPobjedeProtivBotova(tezina, 1)).toBe(ocekivano[tezina][0]);
      expect(iskustvoPobjedeProtivBotova(tezina, 2)).toBe(ocekivano[tezina][1]);
      expect(iskustvoPobjedeProtivBotova(tezina, 3)).toBe(ocekivano[tezina][2]);
    }
  });

  it('faktor formata i nula botova', () => {
    expect(faktorFormataPobjedeBotova(1)).toBe(1);
    expect(faktorFormataPobjedeBotova(2)).toBe(1.5);
    expect(faktorFormataPobjedeBotova(3)).toBe(2);
    expect(iskustvoPobjedeProtivBotova('iskusni', 0)).toBe(0);
  });

  it('gramatički nazivi stavke', () => {
    expect(nazivStavkePobjedeProtivBotova('pocetnik', 1)).toBe('Pobjeda protiv 1 početnika');
    expect(nazivStavkePobjedeProtivBotova('iskusni', 2)).toBe('Pobjeda protiv 2 iskusna bota');
    expect(nazivStavkePobjedeProtivBotova('velemajstor', 3)).toBe('Pobjeda protiv 3 velemajstora');
  });
});
