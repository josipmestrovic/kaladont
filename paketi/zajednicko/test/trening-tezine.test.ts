import { describe, expect, it } from 'vitest';
import { brojTezinaIzMaske, spojiTezinuUMasku } from '../src/trening-tezine.js';

describe('trening težine maska (#194 Utrenirani)', () => {
  it('dodaje jedinstvene težine bez dupliciranja', () => {
    let maska = 0;
    const a = spojiTezinuUMasku(maska, 'pocetnik');
    expect(a).toEqual({ maska: 1, nova: true, broj: 1 });
    maska = a.maska;
    const b = spojiTezinuUMasku(maska, 'pocetnik');
    expect(b.nova).toBe(false);
    expect(b.broj).toBe(1);
    const c = spojiTezinuUMasku(maska, 'velemajstor');
    expect(c).toEqual({ maska: 9, nova: true, broj: 2 });
    expect(brojTezinaIzMaske(15)).toBe(4);
  });
});
