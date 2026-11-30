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
  it('potroši namjeru jednokratno', () => {
    expect(potrosiNamjeruUlaskaURed()).toBe(false);
    postaviNamjeruUlaskaURed();
    expect(imaNamjeruUlaskaURed()).toBe(true);
    expect(potrosiNamjeruUlaskaURed()).toBe(true);
    expect(potrosiNamjeruUlaskaURed()).toBe(false);
    expect(imaNamjeruUlaskaURed()).toBe(false);
  });

  it('aktivni pokušaj preživljava oznaku u sessionu', () => {
    expect(imaAktivniPokusajReda()).toBe(false);
    oznaciAktivniPokusajReda();
    expect(imaAktivniPokusajReda()).toBe(true);
    ocistiAktivniPokusajReda();
    expect(imaAktivniPokusajReda()).toBe(false);
  });

  it('smijeUcitiURed samo uz namjeru ili aktivni pokušaj', () => {
    expect(smijeUcitiURed({ imaNamjeru: false, imaAktivniPokusaj: false })).toBe(false);
    expect(smijeUcitiURed({ imaNamjeru: true, imaAktivniPokusaj: false })).toBe(true);
    expect(smijeUcitiURed({ imaNamjeru: false, imaAktivniPokusaj: true })).toBe(true);
  });
});
