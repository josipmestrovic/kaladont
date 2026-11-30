import { describe, expect, it } from 'vitest';
import type { StavkaIskustva } from '../src/iskustvo.js';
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

function stavka(vrsta: StavkaIskustva['vrsta'], iskustvo: number): StavkaIskustva {
  return { vrsta, naziv: vrsta, kolicina: 1, poStavci: iskustvo, iskustvo };
}

describe('sastaviToastNagradePoteza', () => {
  it('običan potez: Prihvaćena riječ +XP', () => {
    expect(
      sastaviToastNagradePoteza({
        stavke: [stavka('potezi', 5)],
      }),
    ).toEqual({
      retci: [{ vrsta: 'potez', tekst: 'Prihvaćena riječ +5 XP' }],
    });
  });

  it('kolekcija + običan potez: kolekcija pa Prihvaćena riječ', () => {
    expect(
      sastaviToastNagradePoteza({
        stavke: [stavka('potezi', 5)],
        otkljucavanje: {
          novaOsnovnaRijec: true,
          oblik: 'stol',
          osnovneRijeci: ['stol'],
          dugaKategorija: null,
          rijetkaKategorija: null,
        },
      }),
    ).toEqual({
      retci: [
        { vrsta: 'kolekcija', tekst: 'Riječ ‘stol’ dodana je u tvoju kolekciju!' },
        { vrsta: 'potez', tekst: 'Prihvaćena riječ +5 XP' },
      ],
    });
  });

  it('duga/rijetka: Bravo s tierom i XP, bez Prihvaćena riječ', () => {
    expect(
      sastaviToastNagradePoteza({
        nagrada: nagrada({ duljina: 'duga', rijetkost: 'jako_rijetka' }),
        stavke: [stavka('potezi', 5), stavka('duge_rijeci', 10), stavka('rijetke_rijeci', 50)],
      }),
    ).toEqual({
      retci: [
        {
          vrsta: 'kategorija',
          tekst: 'Bravo! Odigrana duga i jako rijetka riječ donijela ti je +60 XP',
        },
      ],
    });
  });

  it('kolekcija + kategorija: kolekcija pa Bravo s XP', () => {
    expect(
      sastaviToastNagradePoteza({
        nagrada: nagrada({ duljina: 'srednje_duga' }),
        stavke: [stavka('potezi', 5), stavka('duge_rijeci', 20)],
        otkljucavanje: {
          novaOsnovnaRijec: true,
          oblik: 'carevina',
          osnovneRijeci: ['carevina'],
          dugaKategorija: 'srednje_duga',
          rijetkaKategorija: null,
        },
      }),
    ).toEqual({
      retci: [
        { vrsta: 'kolekcija', tekst: 'Riječ ‘carevina’ dodana je u tvoju kolekciju!' },
        {
          vrsta: 'kategorija',
          tekst: 'Bravo! Odigrana srednje duga riječ donijela ti je +20 XP',
        },
      ],
    });
  });

  it('kategoriju uzima i iz otključavanja kad nagrada nedostaje', () => {
    expect(
      sastaviToastNagradePoteza({
        stavke: [stavka('rijetke_rijeci', 50)],
        otkljucavanje: {
          novaOsnovnaRijec: false,
          oblik: 'đeđa',
          osnovneRijeci: [],
          dugaKategorija: null,
          rijetkaKategorija: 'jako_rijetka',
        },
      }),
    ).toEqual({
      retci: [
        {
          vrsta: 'kategorija',
          tekst: 'Bravo! Odigrana jako rijetka riječ donijela ti je +50 XP',
        },
      ],
    });
  });

  it('ne proizvodi toast bez sadržaja', () => {
    expect(sastaviToastNagradePoteza({})).toBeNull();
  });

  it('kaladont: poseban caps toast s XP, ne jako rijetka', () => {
    expect(
      sastaviToastNagradePoteza({
        rijec: 'kaladont',
        nagrada: nagrada({ rijetkost: 'jako_rijetka' }),
        stavke: [stavka('kaladont', 100)],
        otkljucavanje: {
          novaOsnovnaRijec: false,
          oblik: 'kaladont',
          osnovneRijeci: [],
          dugaKategorija: null,
          rijetkaKategorija: 'jako_rijetka',
        },
      }),
    ).toEqual({
      retci: [{ vrsta: 'kaladont', tekst: 'BRAVO! ODIGRAO SI KALADONT! +100 XP' }],
    });
  });

  it('kalodont: isti posebni toast kao kaladont', () => {
    expect(
      sastaviToastNagradePoteza({
        rijec: 'kalodont',
        stavke: [stavka('kaladont', 100)],
      }),
    ).toEqual({
      retci: [{ vrsta: 'kaladont', tekst: 'BRAVO! ODIGRAO SI KALADONT! +100 XP' }],
    });
  });

  it('u dokazi_nastavak kaladont nije poseban toast', () => {
    expect(
      sastaviToastNagradePoteza({
        rijec: 'kaladont',
        pravila: 'dokazi_nastavak',
        nagrada: nagrada({ rijetkost: 'jako_rijetka' }),
        stavke: [stavka('potezi', 5), stavka('rijetke_rijeci', 50)],
      }),
    ).toEqual({
      retci: [
        {
          vrsta: 'kategorija',
          tekst: 'Bravo! Odigrana jako rijetka riječ donijela ti je +50 XP',
        },
      ],
    });
  });
});

describe('spojiSadrzajToastaNagrade', () => {
  it('isti tip retka se zamjenjuje, ne gomila kolekcije iz različitih poteza', () => {
    const a = {
      retci: [{ vrsta: 'kolekcija' as const, tekst: 'Riječ ‘pt’ dodana je u tvoju kolekciju!' }],
    };
    const b = {
      retci: [
        { vrsta: 'kolekcija' as const, tekst: 'Riječ ‘carevina’ dodana je u tvoju kolekciju!' },
        { vrsta: 'kategorija' as const, tekst: 'Bravo! Odigrana jako rijetka riječ!' },
      ],
    };
    expect(spojiSadrzajToastaNagrade(a, b)).toEqual({
      retci: [
        { vrsta: 'kolekcija', tekst: 'Riječ ‘carevina’ dodana je u tvoju kolekciju!' },
        { vrsta: 'kategorija', tekst: 'Bravo! Odigrana jako rijetka riječ!' },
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
