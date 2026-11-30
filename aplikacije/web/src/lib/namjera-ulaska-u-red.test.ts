import { afterEach, describe, expect, it } from 'vitest';
import {
  imaAktivniPokusajReda,
  imaNamjeruUlaskaURed,
  oznaciAktivniPokusajReda,
  ocistiAktivniPokusajReda,
  postaviNamjeruUlaskaURed,
  potrosiNamjeruUlaskaURed,
  resetirajNamjeruUlaskaURedZaTestove,
  smijeUcitiURed,
} from './namjera-ulaska-u-red.js';

afterEach(() => {
  resetirajNamjeruUlaskaURedZaTestove();
});

describe('namjera ulaska u red (#208)', () => {
  it('potroši namjeru jednokratno i odmah označi aktivni pokušaj', () => {
    expect(potrosiNamjeruUlaskaURed()).toBe(false);
    postaviNamjeruUlaskaURed();
    expect(imaNamjeruUlaskaURed()).toBe(true);
    expect(imaAktivniPokusajReda()).toBe(true);
    expect(potrosiNamjeruUlaskaURed()).toBe(true);
    expect(potrosiNamjeruUlaskaURed()).toBe(false);
    expect(imaNamjeruUlaskaURed()).toBe(false);
    expect(imaAktivniPokusajReda()).toBe(true);
  });

  it('aktivni pokušaj preživljava oznaku u sessionu', () => {
    expect(imaAktivniPokusajReda()).toBe(false);
    oznaciAktivniPokusajReda();
    expect(imaAktivniPokusajReda()).toBe(true);
    ocistiAktivniPokusajReda();
    expect(imaAktivniPokusajReda()).toBe(false);
  });

  it('smijeUcitiURed uz namjeru, aktivni pokušaj ili cold-open', () => {
    expect(smijeUcitiURed({ imaNamjeru: false, imaAktivniPokusaj: false })).toBe(false);
    expect(smijeUcitiURed({ imaNamjeru: true, imaAktivniPokusaj: false })).toBe(true);
    expect(smijeUcitiURed({ imaNamjeru: false, imaAktivniPokusaj: true })).toBe(true);
    expect(
      smijeUcitiURed({ imaNamjeru: false, imaAktivniPokusaj: false, dopustiColdOpen: true }),
    ).toBe(true);
  });
});
