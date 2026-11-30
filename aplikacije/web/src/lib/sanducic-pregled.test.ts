import { describe, expect, it } from 'vitest';
import {
  granicaProcitanoNakonPregledaSanducica,
  porukeKojeOznacavaPregled,
  porukeKojeOstajuNeprocitaneNakonPregleda,
  smijeOznacitiPregledSanducicaPriIzlasku,
} from './sanducic-pregled.js';

describe('sanducic-pregled (#183)', () => {
  const ulazak = new Date('2026-11-30T10:00:00.000Z');

  it('ne označava pri izlasku ako učitavanje nije uspjelo', () => {
    expect(
      smijeOznacitiPregledSanducicaPriIzlasku({
        ucitavanjeUspjelo: false,
        granicaUlaska: ulazak,
      }),
    ).toBe(false);
    expect(
      smijeOznacitiPregledSanducicaPriIzlasku({
        ucitavanjeUspjelo: true,
        granicaUlaska: null,
      }),
    ).toBe(false);
    expect(
      smijeOznacitiPregledSanducicaPriIzlasku({
        ucitavanjeUspjelo: true,
        granicaUlaska: ulazak,
      }),
    ).toBe(true);
  });

  it('granica za API je ISO trenutka ulaska', () => {
    expect(granicaProcitanoNakonPregledaSanducica(ulazak)).toBe('2026-11-30T10:00:00.000Z');
  });

  it('označava samo nepročitane stvorene do ulaska', () => {
    const poruke = [
      { id: 'a', stvorenaAt: '2026-11-30T09:59:00.000Z', procitano: false },
      { id: 'b', stvorenaAt: '2026-11-30T10:00:00.000Z', procitano: false },
      { id: 'c', stvorenaAt: '2026-11-30T09:00:00.000Z', procitano: true },
      { id: 'd', stvorenaAt: '2026-11-30T10:01:00.000Z', procitano: false },
    ];
    expect(porukeKojeOznacavaPregled(poruke, ulazak).map((p) => p.id)).toEqual(['a', 'b']);
  });

  it('poruke stigle nakon ulaska ostaju nepročitane', () => {
    const poruke = [
      { id: 'stara', stvorenaAt: '2026-11-30T09:00:00.000Z', procitano: false },
      { id: 'nova', stvorenaAt: '2026-11-30T10:05:00.000Z', procitano: false },
    ];
    expect(porukeKojeOstajuNeprocitaneNakonPregleda(poruke, ulazak).map((p) => p.id)).toEqual([
      'nova',
    ]);
  });
});
