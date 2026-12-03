import { describe, expect, it } from 'vitest';
import {
  pragIkonePosalji,
  putanjaIkonePosalji,
  sljedecaPutanjaIkonePosalji,
} from './ikona-posalji.js';

describe('ikona-posalji', () => {
  it.each([
    [-1, 0],
    [0, 0],
    [2, 0],
    [3, 3],
    [5, 3],
    [6, 6],
    [8, 6],
    [9, 9],
    [11, 9],
    [12, 12],
    [30, 12],
  ])('prag za niz %s je %s', (niz, ocekivaniPrag) => {
    expect(pragIkonePosalji(niz)).toBe(ocekivaniPrag);
  });

  it('odabire zasebnu desktop i mobilnu osnovnu ikonu', () => {
    expect(putanjaIkonePosalji('desktop', 2)).toBe('/ikone/enter-desktop.webp');
    expect(putanjaIkonePosalji('mobilni', 2)).toBe('/ikone/enter-mobile.webp');
  });

  it('odabire stvarni asset za svaki stupanj vatre', () => {
    expect(putanjaIkonePosalji('desktop', 3)).toBe(
      '/ikone/enter-desktop-streak-3.webp',
    );
    expect(putanjaIkonePosalji('mobilni', 6)).toBe(
      '/ikone/enter-mobile-streak-6.webp',
    );
    expect(putanjaIkonePosalji('desktop', 9)).toBe(
      '/ikone/enter-desktop-streak-9.webp',
    );
    expect(putanjaIkonePosalji('mobilni', 12)).toBe(
      '/ikone/enter-mobile-streak-12.webp',
    );
  });

  it('predviđa samo sljedeći stupanj za učitavanje u mirovanju', () => {
    expect(sljedecaPutanjaIkonePosalji('desktop', 0)).toBe(
      '/ikone/enter-desktop-streak-3.webp',
    );
    expect(sljedecaPutanjaIkonePosalji('mobilni', 6)).toBe(
      '/ikone/enter-mobile-streak-9.webp',
    );
    expect(sljedecaPutanjaIkonePosalji('mobilni', 12)).toBeNull();
  });
});
