import { describe, expect, it } from 'vitest';
import {
  imeKontekstVrijedi,
  normalizirajNastavak,
  prihvatiIzmjenuNastavka,
  smijeZapocetiIme,
} from './mobilni-unos-vrijednost.js';

describe('normalizirajNastavak', () => {
  it('C02: NFC + hr lowercase', () => {
    expect(normalizirajNastavak('AB')).toBe('ab');
    expect(normalizirajNastavak('ČĆ')).toBe('čć');
  });
});

describe('prihvatiIzmjenuNastavka', () => {
  it('C02: odbija kad nije dopušteno uređivanje', () => {
    expect(
      prihvatiIzmjenuNastavka({
        mozeUrediti: false,
        kandidat: 'ab',
        maxlength: 10,
      }),
    ).toBeNull();
  });

  it('C02: odbija tijekom IME kompozicije', () => {
    expect(
      prihvatiIzmjenuNastavka({
        mozeUrediti: true,
        kandidat: 'ab',
        maxlength: 10,
        imeUTijeku: true,
      }),
    ).toBeNull();
  });

  it('C02: prihvaća i skraćuje na maxlength', () => {
    expect(
      prihvatiIzmjenuNastavka({
        mozeUrediti: true,
        kandidat: 'ABCDEF',
        maxlength: 3,
      }),
    ).toBe('abc');
  });

  it('C02: prihvaća prazan nastavak (prefiks-only na submitu)', () => {
    expect(
      prihvatiIzmjenuNastavka({
        mozeUrediti: true,
        kandidat: '',
        maxlength: 5,
      }),
    ).toBe('');
  });
});

describe('IME kontekst', () => {
  it('C02: započinje samo uz uređivanje i valjane ID-eve', () => {
    expect(
      smijeZapocetiIme({
        mozeUrediti: false,
        partijaId: 'p1',
        turnToken: 't1',
      }),
    ).toBeNull();
    expect(
      smijeZapocetiIme({
        mozeUrediti: true,
        partijaId: 'p1',
        turnToken: null,
      }),
    ).toBeNull();
    expect(
      smijeZapocetiIme({
        mozeUrediti: true,
        partijaId: 'p1',
        turnToken: 't1',
      }),
    ).toEqual({ partijaId: 'p1', turnToken: 't1' });
  });

  it('C02: zakašnjeli compositionend nakon novog tokena nije valjan', () => {
    expect(
      imeKontekstVrijedi({ partijaId: 'p1', turnToken: 't1' }, 'p1', 't2'),
    ).toBe(false);
    expect(
      imeKontekstVrijedi({ partijaId: 'p1', turnToken: 't1' }, 'p1', 't1'),
    ).toBe(true);
  });
});
