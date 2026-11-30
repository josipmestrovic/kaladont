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
  it('sastavlja Bravo! kategoriju za dugu i jako dugu riječ', () => {
    expect(sastaviToastNagradePoteza({ nagrada: nagrada({ duljina: 'duga' }) })).toEqual({
      retci: [{ vrsta: 'kategorija', tekst: 'Bravo! Odigrao si dugu riječ!' }],
    });
    expect(sastaviToastNagradePoteza({ nagrada: nagrada({ duljina: 'jako_duga' }) })).toEqual({
      retci: [{ vrsta: 'kategorija', tekst: 'Bravo! Odigrao si jako dugu riječ!' }],
    });
  });

  it('sastavlja Bravo! za rijetku i jako rijetku riječ', () => {
    expect(sastaviToastNagradePoteza({ nagrada: nagrada({ rijetkost: 'rijetka' }) })).toEqual({
      retci: [{ vrsta: 'kategorija', tekst: 'Bravo! Odigrao si rijetku riječ!' }],
    });
    expect(sastaviToastNagradePoteza({ nagrada: nagrada({ rijetkost: 'jako_rijetka' }) })).toEqual({
      retci: [{ vrsta: 'kategorija', tekst: 'Bravo! Odigrao si jako rijetku riječ!' }],
    });
  });

  it('objedinjuje duljinu i rijetkost u jedan kategorijski redak', () => {
    expect(
      sastaviToastNagradePoteza({
        nagrada: nagrada({ duljina: 'jako_duga', rijetkost: 'rijetka' }),
      }),
    ).toEqual({
      retci: [{ vrsta: 'kategorija', tekst: 'Bravo! Odigrao si jako dugu i rijetku riječ!' }],
    });
  });

  it('uzima kategoriju i iz otključavanja kad nagrada nedostaje', () => {
    expect(
      sastaviToastNagradePoteza({
        otkljucavanje: {
          novaOsnovnaRijec: false,
          oblik: 'prepoznavanje',
          osnovneRijeci: [],
          dugaKategorija: 'duga',
          rijetkaKategorija: 'rijetka',
        },
      }),
    ).toEqual({
      retci: [{ vrsta: 'kategorija', tekst: 'Bravo! Odigrao si dugu i rijetku riječ!' }],
    });
  });

  it('dodaje kolekciju samo za stvarno novu osnovnu riječ, ispred kategorije', () => {
    expect(
      sastaviToastNagradePoteza({
        nagrada: nagrada({ duljina: 'duga' }),
        otkljucavanje: {
          novaOsnovnaRijec: true,
          oblik: 'prepoznavanje',
          osnovneRijeci: ['prepoznavanje'],
          dugaKategorija: 'duga',
          rijetkaKategorija: null,
        },
      }),
    ).toEqual({
      retci: [
        { vrsta: 'kolekcija', tekst: 'Riječ ‘prepoznavanje’ dodana je u tvoju kolekciju!' },
        { vrsta: 'kategorija', tekst: 'Bravo! Odigrao si dugu riječ!' },
      ],
    });

    expect(
      sastaviToastNagradePoteza({
        otkljucavanje: {
          novaOsnovnaRijec: false,
          oblik: 'stol',
          osnovneRijeci: [],
          dugaKategorija: null,
          rijetkaKategorija: null,
        },
      }),
    ).toBeNull();
  });

  it('ne proizvodi toast bez nagrade/kategorije i bez nove kolekcije', () => {
    expect(sastaviToastNagradePoteza({})).toBeNull();
    expect(sastaviToastNagradePoteza({ nagrada: nagrada({}) })).toBeNull();
  });
});

describe('spojiSadrzajToastaNagrade', () => {
  it('spaja retke bez duplikata i drži kolekciju ispred', () => {
    const a = { retci: [{ vrsta: 'kategorija' as const, tekst: 'Bravo! Odigrao si dugu riječ!' }] };
    const b = {
      retci: [
        { vrsta: 'kolekcija' as const, tekst: 'Riječ ‘x’ dodana je u tvoju kolekciju!' },
        { vrsta: 'kategorija' as const, tekst: 'Bravo! Odigrao si dugu riječ!' },
      ],
    };
    expect(spojiSadrzajToastaNagrade(a, b)).toEqual({
      retci: [
        { vrsta: 'kolekcija', tekst: 'Riječ ‘x’ dodana je u tvoju kolekciju!' },
        { vrsta: 'kategorija', tekst: 'Bravo! Odigrao si dugu riječ!' },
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
