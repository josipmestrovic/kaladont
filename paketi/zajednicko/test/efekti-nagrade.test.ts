import { describe, expect, it } from 'vitest';
import {
  odrediEfektPrihvacenogPoteza,
  trebaPljesakPobjede,
} from '../src/efekti-nagrade.js';
import type { StavkaIskustva } from '../src/iskustvo.js';
import type { NagradaZaRijec } from '../src/protokol.js';

const nagrada = (intenzitet: NagradaZaRijec['intenzitet']): NagradaZaRijec => ({
  intenzitet,
  rijetkost: null,
  duljina: 'duga',
  tekst: 'test',
  kategorija: 'duge',
  otkljucano: null,
  ukupno: null,
});

function stavka(
  vrsta: StavkaIskustva['vrsta'],
  iskustvo: number,
): StavkaIskustva {
  return { vrsta, naziv: vrsta, kolicina: 1, poStavci: iskustvo, iskustvo };
}

describe('odrediEfektPrihvacenogPoteza', () => {
  it('obična riječ bez nagrade ne daje efekt', () => {
    expect(odrediEfektPrihvacenogPoteza('stol', [], null)).toBeNull();
  });

  it('duga/rijetka iz XP daje proporcionalni intenzitet', () => {
    expect(odrediEfektPrihvacenogPoteza('prepoznavanje', [stavka('duge_rijeci', 10)], null)).toEqual({
      vrsta: 'duza_rijetka',
      intenzitetKonfeta: 'mali',
      zvuk: null,
    });
    expect(
      odrediEfektPrihvacenogPoteza('x', [stavka('rijetke_rijeci', 20)], null)?.intenzitetKonfeta,
    ).toBe('srednji');
    expect(
      odrediEfektPrihvacenogPoteza('x', [stavka('duge_rijeci', 35)], null)?.intenzitetKonfeta,
    ).toBe('veliki');
  });

  it('samo rijetke_rijeci bez nagrade i dalje okida konfete (Brza igra)', () => {
    expect(odrediEfektPrihvacenogPoteza('rijetka', [stavka('rijetke_rijeci', 15)], null)).toEqual({
      vrsta: 'duza_rijetka',
      intenzitetKonfeta: 'mali',
      zvuk: null,
    });
  });

  it('kombinira XP i nagradu u jedan jači intenzitet', () => {
    expect(
      odrediEfektPrihvacenogPoteza('rijec', [stavka('duge_rijeci', 10)], nagrada('srednji')),
    ).toEqual({
      vrsta: 'duza_rijetka',
      intenzitetKonfeta: 'srednji',
      zvuk: null,
    });
  });

  it('Kaladont ima prednost i daje pljesak', () => {
    expect(
      odrediEfektPrihvacenogPoteza('Kaladont', [stavka('duge_rijeci', 35)], nagrada('veliki')),
    ).toEqual({
      vrsta: 'kaladont',
      intenzitetKonfeta: 'veliki',
      zvuk: 'aplauz-kaladont',
    });
  });

  it('u dokazi_nastavak Kaladont nije poseban efekt', () => {
    expect(
      odrediEfektPrihvacenogPoteza('kaladont', [], null, { pravila: 'dokazi_nastavak' }),
    ).toBeNull();
    expect(
      odrediEfektPrihvacenogPoteza('kaladont', [stavka('duge_rijeci', 20)], null, {
        pravila: 'dokazi_nastavak',
      }),
    ).toEqual({
      vrsta: 'duza_rijetka',
      intenzitetKonfeta: 'srednji',
      zvuk: null,
    });
  });

  it('nova osnovna riječ bez kategorije daje mali burst', () => {
    expect(odrediEfektPrihvacenogPoteza('stol', [], null, { novaOsnovnaRijec: true })).toEqual({
      vrsta: 'duza_rijetka',
      intenzitetKonfeta: 'mali',
      zvuk: null,
    });
  });

  it('kategorija ima prednost nad samom kolekcijom (jedan burst)', () => {
    expect(
      odrediEfektPrihvacenogPoteza('carevina', [stavka('duge_rijeci', 20)], null, {
        novaOsnovnaRijec: true,
      }),
    ).toEqual({
      vrsta: 'duza_rijetka',
      intenzitetKonfeta: 'srednji',
      zvuk: null,
    });
  });
});

describe('trebaPljesakPobjede', () => {
  it('samo kad je lokalni igrač pobjednik', () => {
    expect(trebaPljesakPobjede('ja', 'ja')).toBe(true);
    expect(trebaPljesakPobjede('ja', 'bot')).toBe(false);
    expect(trebaPljesakPobjede(null, 'ja')).toBe(false);
  });
});
