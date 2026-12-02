import { describe, expect, it } from 'vitest';
import {
  imeKontekstVrijedi,
  izracunajRestoreSelekciju,
  normalizirajNastavak,
  odlukaBeforeInputNakonOdbaceneIme,
  odlukaPouzdanogGestaZaImeReset,
  odlukaSubmitNakonImeSesije,
  odlukaUlazaNakonImeSesije,
  prihvatiIzmjenuNastavka,
  smijeZapocetiIme,
} from './mobilni-unos-vrijednost.js';

describe('normalizirajNastavak', () => {
  it('C02: NFC + hr lowercase', () => {
    expect(normalizirajNastavak('AB')).toBe('ab');
    expect(normalizirajNastavak('ČĆ')).toBe('čć');
  });

  it('C02 FIX: NFC spaja kombinirane Unicode znakove', () => {
    // e + combining acute → é
    const nfd = 'e\u0301';
    expect(normalizirajNastavak(nfd)).toBe('é');
    expect(normalizirajNastavak(nfd).length).toBe(1);
  });
});

describe('izracunajRestoreSelekciju', () => {
  it('C02 FIX: mapira kursor kroz NFC normalizaciju prefiksa', () => {
    const stara = 'abE\u0301cd'; // ab + é + cd
    const nova = normalizirajNastavak(stara); // abécd
    // kursor nakon 'abE' + combining (UTF-16 indeksi 0..4 prije 'c')
    const selectionStart = 'abE\u0301'.length;
    const mapped = izracunajRestoreSelekciju({
      staraVrijednost: stara,
      novaVrijednost: nova,
      selectionStart,
      selectionEnd: selectionStart,
    });
    expect(nova.slice(0, mapped.start)).toBe('abé');
    expect(mapped.start).toBe(3);
    expect(mapped.end).toBe(3);
  });

  it('C02 FIX: ista vrijednost zadržava selekciju unutar granica', () => {
    expect(
      izracunajRestoreSelekciju({
        staraVrijednost: 'ab',
        novaVrijednost: 'ab',
        selectionStart: 1,
        selectionEnd: 2,
      }),
    ).toEqual({ start: 1, end: 2 });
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

  it('C02 FIX: nedopušteno uređivanje izvan poteza ne mijenja draft kandidatom', () => {
    expect(
      prihvatiIzmjenuNastavka({
        mozeUrediti: false,
        kandidat: 'novi',
        maxlength: 10,
      }),
    ).toBeNull();
  });

  it('C02 FIX: dopušten draft ostaje prihvaćen', () => {
    expect(
      prihvatiIzmjenuNastavka({
        mozeUrediti: true,
        kandidat: 'ča',
        maxlength: 10,
      }),
    ).toBe('ča');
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

  it('C02 FIX: zakašnjeli compositionend nakon novog tokena nije valjan', () => {
    expect(
      imeKontekstVrijedi({ partijaId: 'p1', turnToken: 't1' }, 'p1', 't2'),
    ).toBe(false);
    expect(
      imeKontekstVrijedi({ partijaId: 'p1', turnToken: 't1' }, 'p1', 't1'),
    ).toBe(true);
  });
});

describe('odlukaUlazaNakonImeSesije / submit / gest', () => {
  it('C02 FIX: zakašnjeli input nakon nevaljane IME sesije se odbija', () => {
    expect(
      odlukaUlazaNakonImeSesije({
        imeUTijeku: false,
        odbaciUlazDoGestikulacije: true,
      }),
    ).toEqual({ primijeni: false, zadrziOdbacivanje: true });
  });

  it('C02 FIX: input tijekom kompozicije se ne primjenjuje', () => {
    expect(
      odlukaUlazaNakonImeSesije({
        imeUTijeku: true,
        odbaciUlazDoGestikulacije: false,
      }),
    ).toEqual({ primijeni: false, zadrziOdbacivanje: false });
  });

  it('C02 dorada: beforeinput ne skida odbacivanje niti je nova gesta', () => {
    expect(
      odlukaBeforeInputNakonOdbaceneIme({
        mozeUrediti: true,
        cancelable: true,
      }),
    ).toEqual({ preventDefault: false });
    expect(
      odlukaBeforeInputNakonOdbaceneIme({
        mozeUrediti: false,
        cancelable: true,
      }),
    ).toEqual({ preventDefault: true });
  });

  it('C02 dorada: pouzdani gest skida IME zaštite', () => {
    expect(
      odlukaPouzdanogGestaZaImeReset({
        odbaciUlazDoGestikulacije: true,
        blokirajSljedeciSubmit: true,
        potrosiSubmitNakonKompozicije: true,
      }),
    ).toEqual({
      skiniOdbacivanje: true,
      skiniBlokaduSubmit: true,
      skiniPotrosiKompoziciju: true,
    });
  });

  it('C02 FIX: sistemski Enter nakon nevaljanog compositionend ne šalje', () => {
    expect(
      odlukaSubmitNakonImeSesije({
        mozePoslati: true,
        imeUTijeku: false,
        blokirajSljedeciSubmit: true,
        potrosiSubmitNakonKompozicije: false,
      }),
    ).toEqual({ submit: false, potrosiBlokadu: true, potrosiKompoziciju: false });
  });

  it('C02 dorada: Enter koji zatvara valjanu kompoziciju se potroši bez slanja', () => {
    expect(
      odlukaSubmitNakonImeSesije({
        mozePoslati: true,
        imeUTijeku: false,
        blokirajSljedeciSubmit: false,
        potrosiSubmitNakonKompozicije: true,
      }),
    ).toEqual({ submit: false, potrosiBlokadu: false, potrosiKompoziciju: true });
    expect(
      odlukaSubmitNakonImeSesije({
        mozePoslati: true,
        imeUTijeku: false,
        blokirajSljedeciSubmit: false,
        potrosiSubmitNakonKompozicije: false,
      }),
    ).toEqual({ submit: true, potrosiBlokadu: false, potrosiKompoziciju: false });
  });
});
