import { describe, expect, it } from 'vitest';
import {
  sastaviToastNagradePoteza,
  spojiSadrzajToastaNagrade,
  toastNagradeSmijeBitVidljiv,
} from '../src/obavijest-nagrade-poteza.js';
import type { NagradaZaRijec } from '../src/protokol.js';

const nagrada = (
  dijelovi: Partial<Pick<NagradaZaRijec, 'duljina' | 'rijetkost'>>,
): Pick<NagradaZaRijec, 'duljina' | 'rijetkost'> => ({
  duljina: dijelovi.duljina ?? null,
  rijetkost: dijelovi.rijetkost ?? null,
});

describe('sastaviToastNagradePoteza', () => {
  it('sastavlja Bravo! za dugu i jako dugu riječ', () => {
    expect(sastaviToastNagradePoteza({ nagrada: nagrada({ duljina: 'duga' }) })).toEqual({
      retci: ['Bravo! Odigrao si dugu riječ!'],
    });
    expect(sastaviToastNagradePoteza({ nagrada: nagrada({ duljina: 'jako_duga' }) })).toEqual({
      retci: ['Bravo! Odigrao si jako dugu riječ!'],
    });
  });

  it('sastavlja Bravo! za rijetku i jako rijetku riječ', () => {
    expect(sastaviToastNagradePoteza({ nagrada: nagrada({ rijetkost: 'rijetka' }) })).toEqual({
      retci: ['Bravo! Odigrao si rijetku riječ!'],
    });
    expect(sastaviToastNagradePoteza({ nagrada: nagrada({ rijetkost: 'jako_rijetka' }) })).toEqual({
      retci: ['Bravo! Odigrao si jako rijetku riječ!'],
    });
  });

  it('objedinjuje duljinu i rijetkost u jedan redak', () => {
    expect(
      sastaviToastNagradePoteza({
        nagrada: nagrada({ duljina: 'jako_duga', rijetkost: 'rijetka' }),
      }),
    ).toEqual({
      retci: ['Bravo! Odigrao si jako dugu i rijetku riječ!'],
    });
  });

  it('dodaje kolekciju samo za stvarno novu osnovnu riječ', () => {
    expect(
      sastaviToastNagradePoteza({
        otkljucavanje: {
          novaOsnovnaRijec: true,
          oblik: 'prepoznavanje',
          osnovneRijeci: ['prepoznavanje'],
        },
      }),
    ).toEqual({
      retci: ['Riječ ‘prepoznavanje’ dodana je u tvoju kolekciju!'],
    });

    expect(
      sastaviToastNagradePoteza({
        otkljucavanje: {
          novaOsnovnaRijec: false,
          oblik: 'stol',
          osnovneRijeci: [],
        },
      }),
    ).toBeNull();
  });

  it('kombinira nagradu i kolekciju u više redaka', () => {
    expect(
      sastaviToastNagradePoteza({
        nagrada: nagrada({ duljina: 'duga' }),
        otkljucavanje: {
          novaOsnovnaRijec: true,
          oblik: 'prepoznavanje',
          osnovneRijeci: ['prepoznavanje'],
        },
      }),
    ).toEqual({
      retci: [
        'Bravo! Odigrao si dugu riječ!',
        'Riječ ‘prepoznavanje’ dodana je u tvoju kolekciju!',
      ],
    });
  });

  it('ne proizvodi toast bez nagrade i bez nove kolekcije', () => {
    expect(sastaviToastNagradePoteza({})).toBeNull();
    expect(sastaviToastNagradePoteza({ nagrada: nagrada({}) })).toBeNull();
  });
});

describe('spojiSadrzajToastaNagrade', () => {
  it('spaja retke bez duplikata', () => {
    const a = { retci: ['Bravo! Odigrao si dugu riječ!'] };
    const b = {
      retci: [
        'Bravo! Odigrao si dugu riječ!',
        'Riječ ‘x’ dodana je u tvoju kolekciju!',
      ],
    };
    expect(spojiSadrzajToastaNagrade(a, b)).toEqual({
      retci: [
        'Bravo! Odigrao si dugu riječ!',
        'Riječ ‘x’ dodana je u tvoju kolekciju!',
      ],
    });
  });
});

describe('toastNagradeSmijeBitVidljiv', () => {
  it('zabranjuje prikaz tijekom mobilnog fokusa', () => {
    expect(toastNagradeSmijeBitVidljiv(true)).toBe(false);
    expect(toastNagradeSmijeBitVidljiv(false)).toBe(true);
  });
});
