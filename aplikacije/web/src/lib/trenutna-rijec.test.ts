import { describe, expect, it } from 'vitest';
import { podijeliTrenutnuRijec } from './trenutna-rijec.js';

describe('podijeliTrenutnuRijec', () => {
  it('istice točno završetak koji je autoritativno poslao server', () => {
    expect(podijeliTrenutnuRijec('slobodan', 'an')).toEqual({
      tijelo: 'slobod',
      zavrsetak: 'an',
    });
  });

  it('ne izmišljava završetak kad riječ i tražena slova nisu u skladu', () => {
    expect(podijeliTrenutnuRijec('konj', 'xy')).toEqual({
      tijelo: 'konj',
      zavrsetak: null,
    });
  });

  it('ne ističe ništa bez traženih slova ili riječi', () => {
    expect(podijeliTrenutnuRijec('konj', null)).toEqual({
      tijelo: 'konj',
      zavrsetak: null,
    });
    expect(podijeliTrenutnuRijec(null, 'ko')).toEqual({
      tijelo: null,
      zavrsetak: null,
    });
  });
});
