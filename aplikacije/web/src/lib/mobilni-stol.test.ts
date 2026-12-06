import { describe, expect, it } from 'vitest';
import {
  brojStupacaMobilnogStola,
  dopuniCelijeSjedala,
  izvediUloguSjedala,
  jeValjaniIstekIsoZaMobilniPrikaz,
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

describe('brojStupacaMobilnogStola', () => {
  it('2–4 ostaju jedan red, 5–8 idu u četiri stupca', () => {
    expect(brojStupacaMobilnogStola(2)).toBe(2);
    expect(brojStupacaMobilnogStola(3)).toBe(3);
    expect(brojStupacaMobilnogStola(4)).toBe(4);
    expect(brojStupacaMobilnogStola(5)).toBe(4);
    expect(brojStupacaMobilnogStola(8)).toBe(4);
  });
});

describe('dopuniCelijeSjedala', () => {
  it('ne pomiče postojeće id-eve — null samo na kraju', () => {
    expect(dopuniCelijeSjedala(['a', 'b'], 4)).toEqual(['a', 'b', null, null]);
    expect(dopuniCelijeSjedala(['a', 'b', 'c', 'd'], 4)).toEqual(['a', 'b', 'c', 'd']);
    // Rupa u sredini se ne „krpa” — to bi pomaknulo pozicije; roster mora ostati potpun.
    expect(dopuniCelijeSjedala(['a', 'c'], 3)).toEqual(['a', 'c', null]);
  });

  it('5–8 sjedala ostaju cijela i prelamaju se, eliminirani ne mijenjaju stupce', () => {
    const pet = ['a', 'b', 'c', 'd', 'e'];
    const osam = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    expect(dopuniCelijeSjedala(pet, brojStupacaMobilnogStola(5))).toEqual(pet);
    expect(dopuniCelijeSjedala(osam, brojStupacaMobilnogStola(8))).toEqual(osam);
    const nakonIspadanja = pet;
    expect(brojStupacaMobilnogStola(5)).toBe(4);
    expect(dopuniCelijeSjedala(nakonIspadanja, 4)).toEqual(pet);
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
