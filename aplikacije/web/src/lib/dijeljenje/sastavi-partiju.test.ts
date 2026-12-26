import { describe, expect, it } from 'vitest';
import {
  brojMojihPrihvacenihRijeci,
  jaSamOdigraoKaladont,
  odaberiBrojRijeciZaDijeljenje,
  odaberiPotezeZaBrojanje,
  sastaviUlazDijeljenjaPartije,
} from './sastavi-partiju.js';

describe('brojMojihPrihvacenihRijeci', () => {
  it('broji samo vlastite prihvaćene riječi', () => {
    expect(
      brojMojihPrihvacenihRijeci(
        [
          { igracId: 'ja', rijec: 'auto' },
          { igracId: 'drugi', rijec: 'orah' },
          { igracId: 'ja', rijec: 'kaladont' },
        ],
        'ja',
      ),
    ).toBe(2);
  });

  it('vraća 0 kad je popis prazan', () => {
    expect(brojMojihPrihvacenihRijeci([], 'ja')).toBe(0);
  });

  it('broji 0 kad su tuđe riječi poznate, a mojih nema', () => {
    expect(
      brojMojihPrihvacenihRijeci(
        [
          { igracId: 'bot', rijec: 'mis' },
          { igracId: null, rijec: 'radnik' },
        ],
        'ja',
      ),
    ).toBe(0);
  });

  it('vraća null kad riječi postoje, ali igracId nedostaje', () => {
    expect(
      brojMojihPrihvacenihRijeci(
        [
          { igracId: null, rijec: 'auto' },
          { igracId: null, rijec: 'orah' },
        ],
        'ja',
      ),
    ).toBeNull();
  });
});

describe('jaSamOdigraoKaladont', () => {
  it('prepoznaje vlastiti kaladont i kalodont', () => {
    expect(jaSamOdigraoKaladont([{ igracId: 'ja', rijec: 'Kaladont' }], 'ja')).toBe(true);
    expect(jaSamOdigraoKaladont([{ igracId: 'ja', rijec: 'kalodont' }], 'ja')).toBe(true);
    expect(jaSamOdigraoKaladont([{ igracId: 'drugi', rijec: 'kaladont' }], 'ja')).toBe(false);
  });
});

describe('odaberiBrojRijeciZaDijeljenje', () => {
  it('uzima popis kad je pouzdan, i kad je brojač manji', () => {
    expect(odaberiBrojRijeciZaDijeljenje(3, 1)).toBe(3);
    expect(odaberiBrojRijeciZaDijeljenje(0, 0)).toBe(0);
  });

  it('koristi brojač samo kad popis ne može pripisati riječi', () => {
    expect(odaberiBrojRijeciZaDijeljenje(null, 0)).toBe(0);
    expect(odaberiBrojRijeciZaDijeljenje(null, 2)).toBe(2);
    expect(odaberiBrojRijeciZaDijeljenje(null, null)).toBeNull();
  });

  it('nepotpun popis ne smije smanjiti pouzdaniji brojač', () => {
    expect(odaberiBrojRijeciZaDijeljenje(0, 4, false)).toBe(4);
    expect(odaberiBrojRijeciZaDijeljenje(2, 5, false)).toBe(5);
  });
});

describe('brojMojihPrihvacenihRijeci ponavljanja', () => {
  it('broji dva prihvaćena kaladonta istog igrača', () => {
    expect(
      brojMojihPrihvacenihRijeci(
        [
          { igracId: 'ja', rijec: 'kaladont', kljuc: '1' },
          { igracId: 'ja', rijec: 'kaladont', kljuc: '2' },
        ],
        'ja',
      ),
    ).toBe(2);
  });
});

describe('odaberiPotezeZaBrojanje', () => {
  it('koristi spremljene poteze kad popis prijave nema igracId', () => {
    expect(
      odaberiPotezeZaBrojanje(
        [{ igracId: null, rijec: 'slatkis' }],
        [
          { igracId: 'bot', rijec: 'slatkis' },
          { igracId: 'ja', rijec: 'auto' },
        ],
      ),
    ).toEqual([
      { igracId: 'bot', rijec: 'slatkis' },
      { igracId: 'ja', rijec: 'auto' },
    ]);
  });
});

describe('sastaviUlazDijeljenjaPartije', () => {
  it('slaže pobjedu i mjesto iz plasmana', () => {
    expect(
      sastaviUlazDijeljenjaPartije({
        kontekst: 'javna',
        mod: 'tri_igraca',
        mojIgracId: 'ja',
        plasmani: [
          { igracId: 'ja', plasman: 1 },
          { igracId: 'bot', plasman: 2 },
        ],
        potezi: [{ igracId: 'ja', rijec: 'more' }],
      }),
    ).toEqual({
      kontekst: 'javna',
      mod: 'tri_igraca',
      pobjeda: true,
      mjesto: 1,
      brojRijeci: 1,
      kaladont: false,
    });
  });
});
