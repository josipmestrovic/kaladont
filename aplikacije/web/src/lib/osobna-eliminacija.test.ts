import { describe, expect, it } from 'vitest';
import { osobnaPorukaMrtvihSlova } from './osobna-eliminacija.js';

describe('osobnaPorukaMrtvihSlova', () => {
  it('oba razloga mrtvih slova koriste uzročnu riječ lokalnog igrača', () => {
    expect(
      osobnaPorukaMrtvihSlova(
        [{ igracId: 'ja', razlog: 'mrtva_slova_baza', rijecUzrok: 'cement' }],
        'ja',
      ),
    ).toBe('ISPAO SI JER NE POSTOJI NASTAVAK NA CEMENT');
    expect(
      osobnaPorukaMrtvihSlova(
        [{ igracId: 'ja', razlog: 'mrtva_slova_iskoristeno', rijecUzrok: 'kuća' }],
        'ja',
      ),
    ).toBe('ISPAO SI JER NE POSTOJI NASTAVAK NA KUĆA');
  });

  it('bez riječi ostaje siguran tekst, a tuđa eliminacija se ne pripisuje', () => {
    expect(
      osobnaPorukaMrtvihSlova(
        [{ igracId: 'ja', razlog: 'mrtva_slova_baza', rijecUzrok: null }],
        'ja',
      ),
    ).toBe('ISPAO SI JER NE POSTOJI NASTAVAK');
    expect(
      osobnaPorukaMrtvihSlova(
        [{ igracId: 'drugi', razlog: 'mrtva_slova_baza', rijecUzrok: 'cement' }],
        'ja',
      ),
    ).toBeNull();
  });

  it('istek, ne znam i kaladont ne tvrde da nastavak ne postoji', () => {
    for (const razlog of ['istek', 'ne_znam', 'kaladont', 'prekid'] as const) {
      expect(
        osobnaPorukaMrtvihSlova([{ igracId: 'ja', razlog, rijecUzrok: 'cement' }], 'ja'),
      ).toBeNull();
    }
  });
});
