import { describe, expect, it } from 'vitest';
import {
  dopuniCelijeSjedala,
  izvediUloguSjedala,
  jeValjaniIstekIsoZaMobilniPrikaz,
  trebaSiromiBubbleRed,
} from './mobilni-stol.js';

describe('jeValjaniIstekIsoZaMobilniPrikaz', () => {
  it('null / prazno / samo razmaci → false', () => {
    expect(jeValjaniIstekIsoZaMobilniPrikaz(null)).toBe(false);
    expect(jeValjaniIstekIsoZaMobilniPrikaz(undefined)).toBe(false);
    expect(jeValjaniIstekIsoZaMobilniPrikaz('')).toBe(false);
    expect(jeValjaniIstekIsoZaMobilniPrikaz('   ')).toBe(false);
  });

  it('nevaljani ISO → false', () => {
    expect(jeValjaniIstekIsoZaMobilniPrikaz('nije-datum')).toBe(false);
  });

  it('valjani ISO (s trimom) → true', () => {
    expect(jeValjaniIstekIsoZaMobilniPrikaz('2099-01-01T00:00:00.000Z')).toBe(true);
    expect(jeValjaniIstekIsoZaMobilniPrikaz('  2099-01-01T00:00:00.000Z  ')).toBe(true);
  });
});

describe('trebaSiromiBubbleRed', () => {
  it('2 sjedala: prag 14', () => {
    expect(trebaSiromiBubbleRed({ brojSjedala: 2, duljinaRijeci: 13 })).toBe(false);
    expect(trebaSiromiBubbleRed({ brojSjedala: 2, duljinaRijeci: 14 })).toBe(true);
  });

  it('3 sjedala: prag 10', () => {
    expect(trebaSiromiBubbleRed({ brojSjedala: 3, duljinaRijeci: 9 })).toBe(false);
    expect(trebaSiromiBubbleRed({ brojSjedala: 3, duljinaRijeci: 10 })).toBe(true);
  });

  it('4+ sjedala: prag 8', () => {
    expect(trebaSiromiBubbleRed({ brojSjedala: 4, duljinaRijeci: 7 })).toBe(false);
    expect(trebaSiromiBubbleRed({ brojSjedala: 4, duljinaRijeci: 8 })).toBe(true);
    expect(trebaSiromiBubbleRed({ brojSjedala: 5, duljinaRijeci: 8 })).toBe(true);
  });
});

describe('dopuniCelijeSjedala', () => {
  it('ne pomiče postojeće id-eve — null samo na kraju', () => {
    expect(dopuniCelijeSjedala(['a', 'b'], 4)).toEqual(['a', 'b', null, null]);
    expect(dopuniCelijeSjedala(['a', 'b', 'c', 'd'], 4)).toEqual(['a', 'b', 'c', 'd']);
    // Rupa u sredini se ne „krpa” — to bi pomaknulo pozicije; roster mora ostati potpun.
    expect(dopuniCelijeSjedala(['a', 'c'], 3)).toEqual(['a', 'c', null]);
  });

  it('potpuni roster s eliminiranim u sredini zadržava indekse (null se ne ubacuje)', () => {
    // Ugovor C05: autoritativni stanje.sjedala tijekom partije ostaje potpun;
    // eliminacija je zaseban skup id-eva, ne brisanje iz niza sjedala.
    const potpun = ['ja', 'bot', 'protivnik'];
    expect(dopuniCelijeSjedala(potpun, 3)).toEqual(potpun);
    expect(izvediUloguSjedala({ eliminiran: true, aktivan: false })).toBe('eliminiran');
  });
});

describe('izvediUloguSjedala', () => {
  const valjaniIstek = '2099-06-01T12:00:00.000Z';

  it('prazno i eliminiran imaju prednost', () => {
    expect(izvediUloguSjedala({ prazno: true, aktivan: true })).toBe('prazno');
    expect(izvediUloguSjedala({ eliminiran: true, aktivan: true })).toBe('eliminiran');
  });

  it('aktivan-bot', () => {
    expect(
      izvediUloguSjedala({
        aktivan: true,
        jeBot: true,
        trajanjePotezaSek: 30,
        istekIso: valjaniIstek,
      }),
    ).toBe('aktivan-bot');
  });

  it('aktivan-timer samo uz trajanje > 0 i valjani istek', () => {
    expect(
      izvediUloguSjedala({
        aktivan: true,
        jeBot: false,
        trajanjePotezaSek: 30,
        istekIso: valjaniIstek,
      }),
    ).toBe('aktivan-timer');
    expect(
      izvediUloguSjedala({
        aktivan: true,
        jeBot: false,
        trajanjePotezaSek: 0,
        istekIso: valjaniIstek,
      }),
    ).toBe('aktivan-staticki');
    expect(
      izvediUloguSjedala({
        aktivan: true,
        jeBot: false,
        trajanjePotezaSek: 30,
        istekIso: null,
      }),
    ).toBe('aktivan-staticki');
  });

  it('neaktivni inače', () => {
    expect(izvediUloguSjedala({ aktivan: false, eliminiran: false })).toBe('neaktivni');
  });
});
