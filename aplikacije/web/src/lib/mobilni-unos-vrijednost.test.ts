import { describe, expect, it, beforeEach } from 'vitest';
import {
  imeKontekstVrijedi,
  izracunajRestoreSelekciju,
  jeImePotvrdaEnter,
  jeLegitimniTipkovnickiZnak,
  normalizirajNastavak,
  odlukaBeforeInputNakonOdbaceneIme,
  odlukaSlanjaNakonIme,
  odlukaUlazaNakonImeSesije,
  prihvatiIzmjenuNastavka,
  resetirajImeSesijaIdZaTest,
  smijeZapocetiIme,
} from './mobilni-unos-vrijednost.js';

beforeEach(() => {
  resetirajImeSesijaIdZaTest(1);
});

describe('normalizirajNastavak / selekcija', () => {
  it('C02: NFC + hr lowercase i kombinirani znakovi', () => {
    expect(normalizirajNastavak('AB')).toBe('ab');
    expect(normalizirajNastavak('e\u0301').length).toBe(1);
  });

  it('C02 FIX: mapira kursor kroz NFC', () => {
    const stara = 'abE\u0301cd';
    const nova = normalizirajNastavak(stara);
    const mapped = izracunajRestoreSelekciju({
      staraVrijednost: stara,
      novaVrijednost: nova,
      selectionStart: 'abE\u0301'.length,
      selectionEnd: 'abE\u0301'.length,
    });
    expect(nova.slice(0, mapped.start)).toBe('abé');
  });
});

describe('prihvatiIzmjenuNastavka', () => {
  it('C03: blokira izvan poteza i tijekom IME', () => {
    expect(
      prihvatiIzmjenuNastavka({ mozeUrediti: false, kandidat: 'ab', maxlength: 10 }),
    ).toBeNull();
    expect(
      prihvatiIzmjenuNastavka({
        mozeUrediti: true,
        kandidat: 'ab',
        maxlength: 10,
        imeUTijeku: true,
      }),
    ).toBeNull();
  });
});

describe('IME sesija A→B residual', () => {
  it('C03: kompozicija na A, zakašnjeli kraj na B — kontekst ne vrijedi', () => {
    const sesija = smijeZapocetiIme({
      mozeUrediti: true,
      partijaId: 'p1',
      turnToken: 'tok-a',
    });
    expect(sesija).toEqual({ id: 1, partijaId: 'p1', turnToken: 'tok-a' });
    expect(imeKontekstVrijedi(sesija, 'p1', 'tok-b')).toBe(false);
  });

  it('C03: zakašnjeli input s istom residual vrijednošću ostaje odbijen', () => {
    expect(
      odlukaUlazaNakonImeSesije({
        imeUTijeku: false,
        odbaciRep: true,
        mozeUrediti: true,
        kandidat: 'stara',
        residualVrijednost: 'stara',
        inputType: 'insertText',
      }),
    ).toEqual({ primijeni: false, zadrziOdbacivanje: true, ocistiResidual: false });
  });

  it('C03: izmijenjena vrijednost na novom potezu bez pointerdowna se prihvaća', () => {
    expect(
      odlukaUlazaNakonImeSesije({
        imeUTijeku: false,
        odbaciRep: true,
        mozeUrediti: true,
        kandidat: 'nova',
        residualVrijednost: 'stara',
        inputType: 'insertText',
      }),
    ).toEqual({ primijeni: true, zadrziOdbacivanje: false, ocistiResidual: true });
  });

  it('C03: token-diff sam ne skida odbacivanje dok je residual isti', () => {
    // Simulacija: već smo na B, residual još stiže kao 'stara'
    expect(
      odlukaUlazaNakonImeSesije({
        imeUTijeku: false,
        odbaciRep: true,
        mozeUrediti: true,
        kandidat: 'stara',
        residualVrijednost: 'stara',
        inputType: 'insertCompositionText',
      }),
    ).toEqual({ primijeni: false, zadrziOdbacivanje: true, ocistiResidual: false });
  });

  it('C03: nova valjana compositionstart sesija ima novi id', () => {
    const a = smijeZapocetiIme({ mozeUrediti: true, partijaId: 'p1', turnToken: 't1' });
    const b = smijeZapocetiIme({ mozeUrediti: true, partijaId: 'p1', turnToken: 't2' });
    expect(a?.id).toBe(1);
    expect(b?.id).toBe(2);
  });

  it('C03: beforeinput ne skida odbacivanje', () => {
    expect(
      odlukaBeforeInputNakonOdbaceneIme({ mozeUrediti: true, cancelable: true }),
    ).toEqual({ preventDefault: false });
  });

  it('C03: izvan poteza blokira uređivanje', () => {
    expect(
      odlukaUlazaNakonImeSesije({
        imeUTijeku: false,
        odbaciRep: false,
        mozeUrediti: false,
        kandidat: 'x',
        residualVrijednost: null,
        inputType: 'insertText',
      }).primijeni,
    ).toBe(true); // odlukaUlaza propušta; prihvatiIzmjenuNastavka odbija
    expect(
      prihvatiIzmjenuNastavka({ mozeUrediti: false, kandidat: 'x', maxlength: 5 }),
    ).toBeNull();
  });
});

describe('IME Enter / gumb', () => {
  it('C03: Enter koji potvrđuje IME kandidat (isComposing / 229)', () => {
    expect(jeImePotvrdaEnter({ isComposing: true, key: 'Enter' })).toBe(true);
    expect(jeImePotvrdaEnter({ isComposing: false, key: 'Enter', keyCode: 229 })).toBe(true);
    expect(jeImePotvrdaEnter({ isComposing: false, key: 'Enter', keyCode: 13 })).toBe(false);
  });

  it('C03: IME Enter ne šalje; sljedeći legitimni Enter šalje', () => {
    expect(
      odlukaSlanjaNakonIme({
        mozePoslati: true,
        imeUTijeku: false,
        blokirajSljedeciSubmit: false,
        zadnjiEnterBioImePotvrda: true,
        izricitaAktivacijaGumba: false,
      }),
    ).toEqual({ posalji: false, potrosiBlokadu: false, potrosiImeEnter: true });

    expect(
      odlukaSlanjaNakonIme({
        mozePoslati: true,
        imeUTijeku: false,
        blokirajSljedeciSubmit: false,
        zadnjiEnterBioImePotvrda: false,
        izricitaAktivacijaGumba: false,
      }),
    ).toEqual({ posalji: true, potrosiBlokadu: false, potrosiImeEnter: false });
  });

  it('C03: izričiti Enter gumb šalje i čisti IME flagove; ne zaobilazi aktivnu kompoziciju', () => {
    expect(
      odlukaSlanjaNakonIme({
        mozePoslati: true,
        imeUTijeku: true,
        blokirajSljedeciSubmit: false,
        zadnjiEnterBioImePotvrda: false,
        izricitaAktivacijaGumba: true,
      }),
    ).toEqual({ posalji: false, potrosiBlokadu: false, potrosiImeEnter: false });

    expect(
      odlukaSlanjaNakonIme({
        mozePoslati: true,
        imeUTijeku: false,
        blokirajSljedeciSubmit: true,
        zadnjiEnterBioImePotvrda: true,
        izricitaAktivacijaGumba: true,
      }),
    ).toEqual({ posalji: true, potrosiBlokadu: true, potrosiImeEnter: true });
  });

  it('C03: izvan poteza ne šalje ni gumbom ni Enterom', () => {
    expect(
      odlukaSlanjaNakonIme({
        mozePoslati: false,
        imeUTijeku: false,
        blokirajSljedeciSubmit: false,
        zadnjiEnterBioImePotvrda: false,
        izricitaAktivacijaGumba: true,
      }).posalji,
    ).toBe(false);
  });

  it('C03: legitimni tipkovnički znak skida residual (bez timeouta)', () => {
    expect(
      jeLegitimniTipkovnickiZnak({ key: 'a', isComposing: false }),
    ).toBe(true);
    expect(
      jeLegitimniTipkovnickiZnak({ key: 'a', isComposing: true }),
    ).toBe(false);
  });
});

describe('sekvenca: promjena poteza tijekom kompozicije', () => {
  it('C03: start A → token B → end → residual input → novi insertText', () => {
    const sesija = smijeZapocetiIme({
      mozeUrediti: true,
      partijaId: 'p1',
      turnToken: 'a',
    });
    expect(imeKontekstVrijedi(sesija, 'p1', 'b')).toBe(false);

    const residual = odlukaUlazaNakonImeSesije({
      imeUTijeku: false,
      odbaciRep: true,
      mozeUrediti: true,
      kandidat: 'kompozicija',
      residualVrijednost: 'kompozicija',
      inputType: 'insertCompositionText',
    });
    expect(residual.primijeni).toBe(false);

    const novi = odlukaUlazaNakonImeSesije({
      imeUTijeku: false,
      odbaciRep: true,
      mozeUrediti: true,
      kandidat: 'k',
      residualVrijednost: 'kompozicija',
      inputType: 'insertText',
    });
    expect(novi).toEqual({
      primijeni: true,
      zadrziOdbacivanje: false,
      ocistiResidual: true,
    });
  });
});
