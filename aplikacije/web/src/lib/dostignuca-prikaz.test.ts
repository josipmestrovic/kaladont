import { describe, expect, it } from 'vitest';
import {
  ariaTekstNapretka,
  filtrirajDostignuca,
  gostNeMozeNapredovati,
  izracunajNapredakPojasa,
  odaberiBlizuOtkljucavanja,
  tekstMaksimalneRazine,
  tekstSljedeceZvjezdice,
} from './dostignuca-prikaz.js';

const rijetkolovac = {
  id: 'rijetkolovac',
  naziv: 'Rijetkolovac',
  kategorija: 'rijeci' as const,
  razina: 0,
  vrijednost: 0,
  pragovi: [1, 5, 15, 40, 100],
  sljedeciPrag: 1,
};

describe('izracunajNapredakPojasa', () => {
  it('0→1★ s pragom 1 ostaje 0 % dok se ne otključa', () => {
    expect(izracunajNapredakPojasa(rijetkolovac)).toMatchObject({
      postotak: 0,
      blizu: false,
      maksimalno: false,
    });
  });

  it('računa pojas 1→5, ne apsolutni omjer prema sljedećem pragu', () => {
    const napredak = izracunajNapredakPojasa({
      ...rijetkolovac,
      razina: 1,
      vrijednost: 4,
      sljedeciPrag: 5,
    });
    expect(napredak.postotak).toBe(75);
    expect(napredak.blizu).toBe(false);
  });

  it('označava Iskusnjaru na LVL 8 kao blizu prve zvjezdice', () => {
    const napredak = izracunajNapredakPojasa({
      id: 'iskusnjara',
      naziv: 'Iskusnjara',
      razina: 0,
      vrijednost: 8,
      pragovi: [10, 20, 40, 70, 100],
      sljedeciPrag: 10,
    });
    expect(napredak.postotak).toBe(80);
    expect(napredak.blizu).toBe(true);
  });

  it('maksimalna razina Utreniranog ima 4★ i 100 %', () => {
    const ulaz = {
      id: 'utrenirani',
      naziv: 'Utrenirani',
      razina: 4,
      vrijednost: 4,
      pragovi: [1, 2, 3, 4],
      sljedeciPrag: null,
    };
    expect(izracunajNapredakPojasa(ulaz)).toMatchObject({ postotak: 100, maksimalno: true, blizu: false });
    expect(tekstMaksimalneRazine(4)).toBe('Maksimalna razina (4★)');
    expect(tekstSljedeceZvjezdice(ulaz)).toBe('Maksimalna razina (4★)');
    expect(ariaTekstNapretka(ulaz)).toContain('Maksimalna razina (4★)');
  });
});

describe('filtrirajDostignuca', () => {
  const popis = [
    rijetkolovac,
    {
      id: 'iskusnjara',
      naziv: 'Iskusnjara',
      kategorija: 'napredak' as const,
      razina: 2,
      vrijednost: 25,
      pragovi: [10, 20, 40, 70, 100],
      sljedeciPrag: 40,
    },
    {
      id: 'kaladont',
      naziv: 'Kaladont!',
      kategorija: 'kaladont' as const,
      razina: 5,
      vrijednost: 50,
      pragovi: [1, 3, 10, 25, 50],
      sljedeciPrag: null,
    },
  ];

  it('sva ne duplicira kartice', () => {
    const sva = filtrirajDostignuca(popis, { kategorija: 'sve', status: 'sva', upit: '' });
    expect(sva.map((d) => d.id)).toEqual(['rijetkolovac', 'iskusnjara', 'kaladont']);
  });

  it('otkljucano i u_tijeku namjerno dijele djelomično otključana dostignuća', () => {
    const otkljucano = filtrirajDostignuca(popis, { kategorija: 'sve', status: 'otkljucano', upit: '' });
    const uTijeku = filtrirajDostignuca(popis, { kategorija: 'sve', status: 'u_tijeku', upit: '' });
    expect(otkljucano.map((d) => d.id)).toEqual(['iskusnjara', 'kaladont']);
    expect(uTijeku.map((d) => d.id)).toEqual(['iskusnjara']);
  });

  it('filtrira kategoriju i pretragu po nazivu', () => {
    expect(
      filtrirajDostignuca(popis, { kategorija: 'rijeci', status: 'sva', upit: 'rijet' }).map((d) => d.id),
    ).toEqual(['rijetkolovac']);
    expect(
      filtrirajDostignuca(popis, { kategorija: 'sve', status: 'zakljucano', upit: '' }).map((d) => d.id),
    ).toEqual(['rijetkolovac']);
  });
});

describe('odaberiBlizuOtkljucavanja', () => {
  it('sortira po postotku i reže na limit', () => {
    const blizu = odaberiBlizuOtkljucavanja(
      [
        { ...rijetkolovac, id: 'a', naziv: 'A', razina: 0, vrijednost: 8, pragovi: [10], sljedeciPrag: 10 },
        { ...rijetkolovac, id: 'b', naziv: 'B', razina: 0, vrijednost: 9, pragovi: [10], sljedeciPrag: 10 },
        { ...rijetkolovac, id: 'c', naziv: 'C', razina: 0, vrijednost: 4, pragovi: [10], sljedeciPrag: 10 },
      ],
      1,
    );
    expect(blizu.map((d) => d.id)).toEqual(['b']);
  });
});

describe('gost napomena', () => {
  it('označava samo dostignuća rezervirana za registrirane', () => {
    expect(gostNeMozeNapredovati('stalno_si_tu', true)).toBe(true);
    expect(gostNeMozeNapredovati('zagrijan', true)).toBe(false);
    expect(gostNeMozeNapredovati('stalno_si_tu', false)).toBe(false);
  });
});
