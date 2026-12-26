import { describe, expect, it } from 'vitest';
import type { StavkaIskustva } from '../src/iskustvo.js';
import {
  filtrirajSadrzajToastaNagrade,
  odlukaToastaEliminacije,
  redakToastaPobjede,
  sastaviToastNagradePoteza,
  redakToastaEliminacije,
  spojiRetkeToastaNagrade,
  spojiSadrzajToastaNagrade,
  spojiUzastopneNagradePoteza,
  toastNagradeSmijeBitVidljiv,
  trajanjeToastaNagrade,
  TRAJANJE_TOASTA_NAGRADE_MS,
  TRAJANJE_TOASTA_RIJECI_MS,
  xpPobjedeIzStavki,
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

describe('toast eliminacije i pobjede', () => {
  it('prikazuje eliminaciju samo napadaču koji ima stvarni XP', () => {
    expect(odlukaToastaEliminacije({ jaSam: 'ana', bodZa: 'ana', xp: 25 })).toEqual({
      vrsta: 'eliminacija',
      tekst: 'Bravo, izazvao si eliminaciju! +25 XP',
    });
    expect(odlukaToastaEliminacije({ jaSam: 'ana', bodZa: 'bruno', xp: 25 })).toBeNull();
    expect(odlukaToastaEliminacije({ jaSam: 'ana', bodZa: null, xp: 25 })).toBeNull();
    expect(odlukaToastaEliminacije({ jaSam: 'ana', bodZa: 'ana', xp: null })).toBeNull();
    expect(odlukaToastaEliminacije({ jaSam: 'ana', bodZa: 'ana', xp: 0 })).toBeNull();
  });

  it('pobjeda zbraja samo tri vrste i ne hardkodira iznos', () => {
    expect(
      xpPobjedeIzStavki([
        stavka('pobjeda', 50),
        stavka('pobjeda_protiv_botova', 30),
        stavka('pobjednicki_niz', 12),
        stavka('streak', 9),
        stavka('potezi', 4),
      ]),
    ).toBe(92);
    expect(xpPobjedeIzStavki([stavka('streak', 9), stavka('potezi', 4)])).toBe(0);
    expect(redakToastaPobjede(92)?.tekst).toBe('Pobjeda! +92 XP');
    expect(redakToastaPobjede(0)).toBeNull();
  });

  it('1 na 1 spaja eliminaciju i pobjedu u jedan toast, dva retka', () => {
    const elim = odlukaToastaEliminacije({ jaSam: 'ana', bodZa: 'ana', xp: 25 });
    const pobjeda = redakToastaPobjede(50);
    expect(spojiSadrzajToastaNagrade({ retci: elim ? [elim] : [] }, { retci: pobjeda ? [pobjeda] : [] })).toEqual({
      retci: [
        { vrsta: 'eliminacija', tekst: 'Bravo, izazvao si eliminaciju! +25 XP' },
        { vrsta: 'pobjeda', tekst: 'Pobjeda! +50 XP' },
      ],
    });
  });

  it('C07 na mobitelu skida redak riječi, a eliminaciju i pobjedu pušta', () => {
    const sadrzaj = {
      retci: [
        { vrsta: 'potez' as const, tekst: 'Prihvaćena riječ +4 XP' },
        { vrsta: 'eliminacija' as const, tekst: 'Bravo, izazvao si eliminaciju! +25 XP' },
        { vrsta: 'pobjeda' as const, tekst: 'Pobjeda! +50 XP' },
      ],
    };
    expect(filtrirajSadrzajToastaNagrade(sadrzaj, true)).toEqual({
      retci: [
        { vrsta: 'eliminacija', tekst: 'Bravo, izazvao si eliminaciju! +25 XP' },
        { vrsta: 'pobjeda', tekst: 'Pobjeda! +50 XP' },
      ],
    });
    expect(filtrirajSadrzajToastaNagrade(sadrzaj, false)).toEqual(sadrzaj);
    const prva = redakToastaEliminacije(25);
    const druga = redakToastaEliminacije(25);
    expect(spojiRetkeToastaNagrade(prva ? [prva] : [], druga ? [druga] : [])).toEqual([
      { vrsta: 'eliminacija', tekst: 'Bravo, izazvao si eliminaciju! +50 XP' },
    ]);
    expect(
      filtrirajSadrzajToastaNagrade(
        { retci: [{ vrsta: 'potez', tekst: 'Prihvaćena riječ +4 XP' }] },
        true,
      ),
    ).toBeNull();
  });
});

describe('batch uzastopnih nagrada (#349)', () => {
  it('tri obična XP tosta sažima u +30 XP', () => {
    const a = { retci: [{ vrsta: 'potez' as const, tekst: 'Prihvaćena riječ +10 XP' }] };
    const b = spojiUzastopneNagradePoteza(a, a);
    const c = spojiUzastopneNagradePoteza(b, a);
    expect(c).toEqual({ retci: [{ vrsta: 'potez', tekst: '+30 XP' }] });
  });

  it('dvije uzastopne kategorije zadrže zadnju i XP ranije', () => {
    const prva = {
      retci: [{ vrsta: 'kategorija' as const, tekst: 'Bravo! Odigrana duga riječ donijela ti je +10 XP' }],
    };
    const druga = {
      retci: [{ vrsta: 'kategorija' as const, tekst: 'Bravo! Odigrana rijetka riječ donijela ti je +15 XP' }],
    };
    expect(spojiUzastopneNagradePoteza(prva, druga)).toEqual({
      retci: [
        { vrsta: 'kategorija', tekst: 'Bravo! Odigrana rijetka riječ donijela ti je +15 XP' },
        { vrsta: 'potez', tekst: '+10 XP' },
      ],
    });
  });

  it('kaladont ostaje istaknut i ne ulazi u goli XP sažetak', () => {
    const kaladont = {
      retci: [{ vrsta: 'kaladont' as const, tekst: 'BRAVO! ODIGRAO SI KALADONT! +20 XP' }],
    };
    const potez = { retci: [{ vrsta: 'potez' as const, tekst: 'Prihvaćena riječ +4 XP' }] };
    expect(spojiUzastopneNagradePoteza(kaladont, potez)?.retci.map((r) => r.vrsta)).toEqual([
      'kaladont',
    ]);
  });

  it('riječ traje 3 s, pobjeda 5 s', () => {
    expect(
      trajanjeToastaNagrade({ retci: [{ vrsta: 'potez', tekst: 'Prihvaćena riječ +4 XP' }] }),
    ).toBe(TRAJANJE_TOASTA_RIJECI_MS);
    expect(
      trajanjeToastaNagrade({ retci: [{ vrsta: 'pobjeda', tekst: 'Pobjeda! +50 XP' }] }),
    ).toBe(TRAJANJE_TOASTA_NAGRADE_MS);
  });
});
