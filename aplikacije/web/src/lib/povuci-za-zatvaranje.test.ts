import { describe, expect, it, vi } from 'vitest';
import {
  ciljJeKontrola,
  swipeTrebaZatvoriti,
  zadrziFokusUnosaPriDodiruToasta,
} from './povuci-za-zatvaranje.js';

describe('swipe zatvaranje tosta (#349)', () => {
  it('zatvara samo dovoljno dug vodoravni potez', () => {
    expect(swipeTrebaZatvoriti(80, 10)).toBe(true);
    expect(swipeTrebaZatvoriti(-70, 20)).toBe(true);
    expect(swipeTrebaZatvoriti(40, 5)).toBe(false);
    expect(swipeTrebaZatvoriti(80, 90)).toBe(false);
  });

  it('pointerdown na kartici zove preventDefault da mobilni unos zadrži fokus', () => {
    const preventDefault = vi.fn();
    expect(
      zadrziFokusUnosaPriDodiruToasta({
        preventDefault,
        target: null,
      }),
    ).toBe(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);
  });

  it('dodir na kontrolu ne zove preventDefault, da gumb ostane klikabilan', () => {
    const preventDefault = vi.fn();
    const lazniGumb = {
      closest: (sel: string) => (sel.includes('button') ? lazniGumb : null),
    } as unknown as EventTarget;
    expect(ciljJeKontrola(lazniGumb)).toBe(true);
    expect(
      zadrziFokusUnosaPriDodiruToasta({
        preventDefault,
        target: lazniGumb,
      }),
    ).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
  });
});
