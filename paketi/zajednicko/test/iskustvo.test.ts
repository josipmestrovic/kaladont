import { describe, expect, it } from 'vitest';
import {
  ISKUSTVO_KALADONT,
  MAKSIMALNO_ISKUSTVO,
  MAKSIMALNA_RAZINA,
  izracunajObracunIskustva,
  iskustvoDoIduceRazina,
  iskustvoZaPrihvacenuRijec,
  kljucStavkeIskustva,
  mnoziteljZaStreak,
  stanjeIskustva,
  tierDuljineIskustva,
  tierRijetkostiIskustva,
  type StavkaIskustva,
} from '../src/iskustvo.js';

describe('iskustvo', () => {
  it('određuje prve razine i plafon razine 100', () => {
    expect(stanjeIskustva(0)).toMatchObject({ razina: 1, uRazini: 0, doIduce: 100 });
    expect(stanjeIskustva(100)).toMatchObject({ razina: 2, uRazini: 0, doIduce: 150 });
    expect(stanjeIskustva(250)).toMatchObject({ razina: 3, uRazini: 0, doIduce: 240 });
    expect(stanjeIskustva(MAKSIMALNO_ISKUSTVO + 1)).toEqual({ razina: MAKSIMALNA_RAZINA, ukupno: MAKSIMALNO_ISKUSTVO, uRazini: 0, doIduce: null });
    expect(iskustvoDoIduceRazina(3)).toBe(240);
  });

  it('računa grafemske i frekvencijske tierove', () => {
    expect(tierDuljineIskustva('nadživljavanje')).toBe('srednje_duga');
    expect(tierRijetkostiIskustva(0, 3)).toBeNull();
    expect(tierRijetkostiIskustva(0, 4)).toBe('jako_rijetka');
    expect(tierRijetkostiIskustva(9, 2)).toBe('srednje_rijetka');
    expect(tierRijetkostiIskustva(99, 2)).toBe('rijetka');
  });

  it('PR02-01: duljinski pragovi po grafemima uključuju nj/lj/dž', () => {
    expect(tierDuljineIskustva('abcdefghi')).toBeNull(); // 9
    expect(tierDuljineIskustva('abcdefghij')).toBe('duga'); // 10
    expect(tierDuljineIskustva('abcdefghijk')).toBe('duga'); // 11
    expect(tierDuljineIskustva('abcdefghijkl')).toBe('srednje_duga'); // 12
    expect(tierDuljineIskustva('abcdefghijklmn')).toBe('srednje_duga'); // 14
    expect(tierDuljineIskustva('abcdefghijklmno')).toBe('jako_duga'); // 15
    // digrafi broje kao jedan grafem: 9×nj → null, 10×nj → duga
    expect(tierDuljineIskustva('njnjnjnjnjnjnjnjnj')).toBeNull();
    expect(tierDuljineIskustva('njnjnjnjnjnjnjnjnjnj')).toBe('duga');
    expect(tierDuljineIskustva('ljljljljljljljljljlj')).toBe('duga');
    expect(tierDuljineIskustva('dždždždždždždždždždž')).toBe('duga');
  });

  it('PR02-02: rijetkost ne laže za freq 0 uz <4 grafema', () => {
    expect(tierRijetkostiIskustva(null, 5)).toBeNull();
    expect(tierRijetkostiIskustva(undefined, 5)).toBeNull();
    expect(tierRijetkostiIskustva(0, 3)).toBeNull();
    expect(tierRijetkostiIskustva(0, 4)).toBe('jako_rijetka');
    expect(tierRijetkostiIskustva(1, 2)).toBe('srednje_rijetka');
    expect(tierRijetkostiIskustva(9, 2)).toBe('srednje_rijetka');
    expect(tierRijetkostiIskustva(10, 2)).toBe('rijetka');
    expect(tierRijetkostiIskustva(99, 2)).toBe('rijetka');
    expect(tierRijetkostiIskustva(100, 2)).toBeNull();
  });

  it('#207: osnovni XP = broj grafema (nj/lj/dž = 1)', () => {
    expect(iskustvoZaPrihvacenuRijec('na')).toBe(2);
    expect(iskustvoZaPrihvacenuRijec('konj')).toBe(3);
    expect(iskustvoZaPrihvacenuRijec('džep')).toBe(3);
    expect(iskustvoZaPrihvacenuRijec('ljubav')).toBe(5);
    expect(iskustvoZaPrihvacenuRijec('kaladont')).toBe(8);
    expect(iskustvoZaPrihvacenuRijec('njegovatelj')).toBe(9);
    expect(iskustvoZaPrihvacenuRijec('enciklopedija')).toBe(13);
  });

  it('razdvaja osnovni XP poteza (po grafemima) od bonusa rijetke riječi', () => {
    const osnovni = iskustvoZaPrihvacenuRijec('konj'); // 3
    const obracun = izracunajObracunIskustva(0, [
      { vrsta: 'potezi', naziv: 'Pogođena riječ', kolicina: 1, poStavci: osnovni, iskustvo: osnovni },
      { vrsta: 'rijetke_rijeci', naziv: 'Rijetka riječ', kolicina: 1, poStavci: 15, iskustvo: 15 },
    ], 1);
    expect(obracun.stavke).toEqual([
      expect.objectContaining({ naziv: 'Pogođena riječ', iskustvo: 3 }),
      expect.objectContaining({ naziv: 'Rijetka riječ', iskustvo: 15 }),
    ]);
    expect(obracun.osvojenoIskustvo).toBe(18);
  });

  it('#194: XP pobjede protiv botova ne množi se streakom', () => {
    const obracun = izracunajObracunIskustva(0, [
      { vrsta: 'potezi', naziv: 'Pogođena riječ', kolicina: 1, poStavci: 10, iskustvo: 10 },
      {
        vrsta: 'pobjeda_protiv_botova',
        naziv: 'Pobjeda protiv 1 iskusnog bota',
        kolicina: 1,
        poStavci: null,
        iskustvo: 50,
      },
    ], 6);
    expect(mnoziteljZaStreak(6)).toBe(1.6);
    // streak samo na 10 → +6; bot XP ostaje 50
    expect(obracun.osvojenoIskustvo).toBe(66);
    expect(obracun.stavke.find((s) => s.vrsta === 'pobjeda_protiv_botova')?.iskustvo).toBe(50);
  });

  it('#207/#194: Pogođena riječ različitih duljina imaju različite ključeve (kao server)', () => {
    const kratka: StavkaIskustva = {
      vrsta: 'potezi', naziv: 'Pogođena riječ', kolicina: 1,
      poStavci: iskustvoZaPrihvacenuRijec('konj'), iskustvo: 3,
    };
    const duga: StavkaIskustva = {
      vrsta: 'potezi', naziv: 'Pogođena riječ', kolicina: 1,
      poStavci: iskustvoZaPrihvacenuRijec('njegovatelj'), iskustvo: 9,
    };
    expect(kljucStavkeIskustva(kratka)).not.toBe(kljucStavkeIskustva(duga));
    expect(kljucStavkeIskustva(kratka)).toBe('potezi-Pogođena riječ-3');
    expect(kljucStavkeIskustva(duga)).toBe('potezi-Pogođena riječ-9');
    const obracun = izracunajObracunIskustva(0, [kratka, duga], 1);
    expect(obracun.stavke.filter((s) => s.naziv === 'Pogođena riječ')).toHaveLength(2);
    expect(obracun.osvojenoIskustvo).toBe(12);
  });

  it('#207: streak množi zbroj stavki uključujući grafemski osnovni XP', () => {
    const obracun = izracunajObracunIskustva(0, [
      { vrsta: 'potezi', naziv: 'Pogođena riječ', kolicina: 1, poStavci: 9, iskustvo: 9 },
      { vrsta: 'duge_rijeci', naziv: 'Duga riječ', kolicina: 1, poStavci: 10, iskustvo: 10 },
    ], 3);
    expect(mnoziteljZaStreak(3)).toBe(1.1);
    expect(obracun.brutoIskustvo).toBe(21); // round(19 * 1.1)
    expect(obracun.osvojenoIskustvo).toBe(21);
  });

  it('množi subtotal streakom i ograničava ga na plafon', () => {
    const obracun = izracunajObracunIskustva(0, [
      { vrsta: 'potezi', naziv: 'Potezi', kolicina: 5, poStavci: 5, iskustvo: 25 },
      { vrsta: 'duge_rijeci', naziv: 'Duge riječi', kolicina: 2, poStavci: 10, iskustvo: 20 },
      { vrsta: 'rijetke_rijeci', naziv: 'Rijetka riječ', kolicina: 1, poStavci: 15, iskustvo: 15 },
      { vrsta: 'eliminacije', naziv: 'Eliminacije', kolicina: 2, poStavci: 25, iskustvo: 50 },
      { vrsta: 'pobjeda', naziv: 'Pobjeda', kolicina: 1, poStavci: 50, iskustvo: 50 },
    ], 6);
    expect(mnoziteljZaStreak(6)).toBe(1.6);
    expect(obracun.brutoIskustvo).toBe(256);
    expect(obracun.osvojenoIskustvo).toBe(256);
    expect(obracun.stavke.at(-1)).toEqual(
      expect.objectContaining({ naziv: 'Prihvaćene riječi za redom +60 %', iskustvo: 96 }),
    );
    expect(ISKUSTVO_KALADONT).toBe(100);

    const naMaksimumu = izracunajObracunIskustva(MAKSIMALNO_ISKUSTVO - 10, [{ vrsta: 'kaladont', naziv: 'Kaladont', kolicina: 1, poStavci: 100, iskustvo: 100 }], 1);
    expect(naMaksimumu.osvojenoIskustvo).toBe(10);
  });
});