import { describe, expect, it } from 'vitest';
import {
  DESKTOP_TIJELA_ENTERA,
  pomakDesktopIkonePosalji,
  pragIkonePosalji,
  putanjaIkonePosalji,
  sljedecaPutanjaIkonePosalji,
  transformDesktopIkonePosalji,
  type PragIkonePosalji,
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

  it('desktop tijelo ostaje iste visine i na istoj osi u svakom streaku', () => {
    const visinaKutije = 56;
    const hladno = DESKTOP_TIJELA_ENTERA[0];
    const pomakHladnog = pomakDesktopIkonePosalji(0);
    const visinaHladnog =
      (hladno.visina / hladno.visinaPlatna) * visinaKutije * pomakHladnog.skala;

    expect(pomakHladnog.skala).toBeCloseTo(1.3333, 4);
    expect(pomakHladnog.pomakX).toBeCloseTo(0, 4);
    expect(pomakHladnog.pomakY).toBeCloseTo(0, 4);

    for (const prag of [0, 3, 6, 9, 12] as PragIkonePosalji[]) {
      const tijelo = DESKTOP_TIJELA_ENTERA[prag];
      const pomak = pomakDesktopIkonePosalji(prag);
      const visina = (tijelo.visina / tijelo.visinaPlatna) * visinaKutije * pomak.skala;
      expect(visina).toBeCloseTo(visinaHladnog, 4);
      expect(pomak.skala).toBeGreaterThan(1);
    }
  });

  it('desktop transform ne dira mobilne putanje', () => {
    expect(transformDesktopIkonePosalji('/ikone/enter-mobile.webp')).toBeUndefined();
    expect(transformDesktopIkonePosalji('/ikone/enter-mobile-streak-6.webp')).toBeUndefined();
    expect(transformDesktopIkonePosalji('/ikone/enter-desktop.webp')).toContain('scale(1.3333)');
    expect(transformDesktopIkonePosalji('/ikone/enter-desktop-streak-3.webp')).toContain('scale(');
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
