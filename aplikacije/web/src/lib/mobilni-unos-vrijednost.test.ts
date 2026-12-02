import { describe, expect, it, beforeEach } from 'vitest';
import {
  imeKontekstVrijedi,
  izracunajRestoreSelekciju,
  jeImePotvrdaEnter,
  jeLegitimniTipkovnickiZnak,
  normalizirajNastavak,
  odlukaBeforeInputNakonOdbaceneIme,
  odlukaInputZaImeEnterZastavicu,
  odlukaKeyupZaImeEnter,
  odlukaPouzdanogGestaZaImeReset,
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
  it('C03: kompozicija na A, zakašnjeli kraj na B — kontekst ne vrijedi; id veže residual', () => {
    const sesija = smijeZapocetiIme({
      mozeUrediti: true,
      partijaId: 'p1',
      turnToken: 'tok-a',
    });
    expect(sesija).toEqual({ id: 1, partijaId: 'p1', turnToken: 'tok-a' });
    expect(imeKontekstVrijedi(sesija, 'p1', 'tok-b')).toBe(false);
    const residual = { sesijaId: sesija!.id, vrijednost: 'stara' };
    expect(residual.sesijaId).toBe(1);
  });

  it('C03: zakašnjeli input s istom residual vrijednošću ostaje odbijen', () => {
    expect(
      odlukaUlazaNakonImeSesije({
        imeUTijeku: false,
        odbaciRep: true,
        mozeUrediti: true,
        kandidat: 'stara',
        residual: { sesijaId: 1, vrijednost: 'stara' },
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
        residual: { sesijaId: 1, vrijednost: 'stara' },
        inputType: 'insertText',
      }),
    ).toEqual({ primijeni: true, zadrziOdbacivanje: false, ocistiResidual: true });
  });

  it('C03: token-diff sam ne skida odbacivanje dok je residual isti', () => {
    expect(
      odlukaUlazaNakonImeSesije({
        imeUTijeku: false,
        odbaciRep: true,
        mozeUrediti: true,
        kandidat: 'stara',
        residual: { sesijaId: 1, vrijednost: 'stara' },
        inputType: 'insertCompositionText',
      }),
    ).toEqual({ primijeni: false, zadrziOdbacivanje: true, ocistiResidual: false });
  });

  it('C03: nova valjana compositionstart sesija ima novi id', () => {
    const a = smijeZapocetiIme({
      mozeUrediti: true,
      partijaId: 'p1',
      turnToken: 't',
    });
    const b = smijeZapocetiIme({
      mozeUrediti: true,
      partijaId: 'p1',
      turnToken: 't',
    });
    expect(a!.id).toBe(1);
    expect(b!.id).toBe(2);
  });

  it('C03 FIX: prazan/nepoznat inputType ne skida residual zaštitu', () => {
    expect(
      odlukaUlazaNakonImeSesije({
        imeUTijeku: false,
        odbaciRep: true,
        mozeUrediti: true,
        kandidat: 'drugo',
        residual: { sesijaId: 1, vrijednost: 'stara' },
        inputType: '',
      }),
    ).toEqual({ primijeni: false, zadrziOdbacivanje: true, ocistiResidual: false });
    expect(
      odlukaUlazaNakonImeSesije({
        imeUTijeku: false,
        odbaciRep: true,
        mozeUrediti: true,
        kandidat: 'drugo',
        residual: { sesijaId: 1, vrijednost: 'stara' },
        inputType: null,
      }),
    ).toEqual({ primijeni: false, zadrziOdbacivanje: true, ocistiResidual: false });
  });

  it('C03 FIX: Samsung/Gboard autospace insertText (kandidat ≠ residual) skida zaštitu', () => {
    expect(
      odlukaUlazaNakonImeSesije({
        imeUTijeku: false,
        odbaciRep: true,
        mozeUrediti: true,
        kandidat: 'stara ',
        residual: { sesijaId: 1, vrijednost: 'stara' },
        inputType: 'insertText',
      }),
    ).toEqual({ primijeni: true, zadrziOdbacivanje: false, ocistiResidual: true });
  });

  it('KT1: beforeinput ne skida IME-Enter (commit sekvenca)', () => {
    expect(
      odlukaBeforeInputNakonOdbaceneIme({
        mozeUrediti: false,
        cancelable: true,
        zadnjiEnterBioImePotvrda: true,
        isComposing: false,
      }),
    ).toEqual({ preventDefault: true, skiniImeEnter: false });
  });
});

describe('IME Enter / gumb', () => {
  it('C03 FIX: samo isComposing Enter je IME potvrda; 229 bez kompozicije nije', () => {
    expect(jeImePotvrdaEnter({ isComposing: true, key: 'Enter' })).toBe(true);
    expect(jeImePotvrdaEnter({ isComposing: false, key: 'Enter', keyCode: 229 })).toBe(false);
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
    expect(jeLegitimniTipkovnickiZnak({ key: 'a', isComposing: false })).toBe(true);
    expect(jeLegitimniTipkovnickiZnak({ key: 'a', isComposing: true })).toBe(false);
  });
});

describe('sekvenca: IME Enter lifecycle (isti pritisak)', () => {
  it('KT1: IME Enter → compositionend → non-compose input → implicitni submit blokiran', () => {
    let zadnjiEnterBioImePotvrda = false;
    let blokirajSljedeciSubmit = false;
    expect(jeImePotvrdaEnter({ isComposing: true, key: 'Enter' })).toBe(true);
    zadnjiEnterBioImePotvrda = true;
    // compositionend (valjana) — flag ostaje
    expect(
      odlukaInputZaImeEnterZastavicu({
        zadnjiEnterBioImePotvrda: true,
        isComposing: false,
      }),
    ).toEqual({ skiniImeEnter: false });
    expect(
      odlukaBeforeInputNakonOdbaceneIme({
        mozeUrediti: true,
        cancelable: true,
        zadnjiEnterBioImePotvrda: true,
        isComposing: false,
      }).skiniImeEnter,
    ).toBe(false);
    // implicitni form submit u istom pritisku
    const submit = odlukaSlanjaNakonIme({
      mozePoslati: true,
      imeUTijeku: false,
      blokirajSljedeciSubmit,
      zadnjiEnterBioImePotvrda,
      izricitaAktivacijaGumba: false,
    });
    expect(submit).toEqual({
      posalji: false,
      potrosiBlokadu: false,
      potrosiImeEnter: true,
    });
    zadnjiEnterBioImePotvrda = false;
  });

  it('KT1: IME Enter bez submita → keyup → legitimni Enter šalje', () => {
    let zadnjiEnterBioImePotvrda = true;
    expect(
      odlukaKeyupZaImeEnter({ key: 'Enter', zadnjiEnterBioImePotvrda }),
    ).toEqual({ skiniImeEnter: true });
    zadnjiEnterBioImePotvrda = false;
    expect(
      odlukaSlanjaNakonIme({
        mozePoslati: true,
        imeUTijeku: false,
        blokirajSljedeciSubmit: false,
        zadnjiEnterBioImePotvrda,
        izricitaAktivacijaGumba: false,
      }).posalji,
    ).toBe(true);
  });

  it('KT1: IME Enter bez keyupa → pouzdani gest skida → Enter šalje', () => {
    let zadnjiEnterBioImePotvrda = true;
    // input commit ne skida
    expect(
      odlukaInputZaImeEnterZastavicu({
        zadnjiEnterBioImePotvrda: true,
        isComposing: false,
      }).skiniImeEnter,
    ).toBe(false);
    // pointerdown / tipka
    const gest = odlukaPouzdanogGestaZaImeReset({
      odbaciRep: false,
      blokirajSljedeciSubmit: false,
      zadnjiEnterBioImePotvrda: true,
    });
    expect(gest.skiniImeEnter).toBe(true);
    zadnjiEnterBioImePotvrda = false;
    expect(
      odlukaSlanjaNakonIme({
        mozePoslati: true,
        imeUTijeku: false,
        blokirajSljedeciSubmit: false,
        zadnjiEnterBioImePotvrda,
        izricitaAktivacijaGumba: false,
      }).posalji,
    ).toBe(true);
  });

  it('KT1: zastarjela kompozicija A→B → legitimni insertText → prvi submit šalje', () => {
    let blokirajSljedeciSubmit = true;
    const ulaz = odlukaUlazaNakonImeSesije({
      imeUTijeku: false,
      odbaciRep: true,
      mozeUrediti: true,
      kandidat: 'nova',
      residual: { sesijaId: 1, vrijednost: 'stara' },
      inputType: 'insertText',
    });
    expect(ulaz.primijeni).toBe(true);
    expect(ulaz.ocistiResidual).toBe(true);
    // MobilniUnos skida blokadu uz ocistiResidual
    if (ulaz.ocistiResidual) blokirajSljedeciSubmit = false;
    expect(
      odlukaSlanjaNakonIme({
        mozePoslati: true,
        imeUTijeku: false,
        blokirajSljedeciSubmit,
        zadnjiEnterBioImePotvrda: false,
        izricitaAktivacijaGumba: false,
      }).posalji,
    ).toBe(true);
  });

  it('KT1: izričiti klik Enter gumba šalje i čisti IME flagove', () => {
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

  it('KT1: modal (mozePoslati=false) ne šalje ni gumbom ni Enterom', () => {
    expect(
      odlukaSlanjaNakonIme({
        mozePoslati: false,
        imeUTijeku: false,
        blokirajSljedeciSubmit: false,
        zadnjiEnterBioImePotvrda: false,
        izricitaAktivacijaGumba: true,
      }).posalji,
    ).toBe(false);
    expect(
      odlukaSlanjaNakonIme({
        mozePoslati: false,
        imeUTijeku: false,
        blokirajSljedeciSubmit: false,
        zadnjiEnterBioImePotvrda: false,
        izricitaAktivacijaGumba: false,
      }).posalji,
    ).toBe(false);
  });

  it('C03 FIX (b): keydown 229 Enter bez kompozicije → submit šalje', () => {
    expect(
      jeImePotvrdaEnter({ isComposing: false, key: 'Enter', keyCode: 229 }),
    ).toBe(false);
    expect(
      odlukaSlanjaNakonIme({
        mozePoslati: true,
        imeUTijeku: false,
        blokirajSljedeciSubmit: false,
        zadnjiEnterBioImePotvrda: false,
        izricitaAktivacijaGumba: false,
      }).posalji,
    ).toBe(true);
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
      residual: { sesijaId: sesija!.id, vrijednost: 'kompozicija' },
      inputType: 'insertCompositionText',
    });
    expect(residual.primijeni).toBe(false);

    const novi = odlukaUlazaNakonImeSesije({
      imeUTijeku: false,
      odbaciRep: true,
      mozeUrediti: true,
      kandidat: 'k',
      residual: { sesijaId: sesija!.id, vrijednost: 'kompozicija' },
      inputType: 'insertText',
    });
    expect(novi).toEqual({
      primijeni: true,
      zadrziOdbacivanje: false,
      ocistiResidual: true,
    });
  });
});
