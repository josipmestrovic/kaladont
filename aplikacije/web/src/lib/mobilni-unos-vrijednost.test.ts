import { describe, expect, it } from 'vitest';
import {
  imeKontekstVrijedi,
  izdvojiNastavakIzVrijednostiUnosa,
  izracunajRestoreSelekciju,
  jeImePotvrdaEnter,
  jeLegitimniTipkovnickiZnak,
  normalizirajNastavak,
  odlukaBeforeInputNakonOdbaceneIme,
  odlukaKeydownZaImeSubmitZastavice,
  odlukaKeyupZaImeEnter,
  odlukaPouzdanogGestaZaImeReset,
  odlukaSlanjaNakonIme,
  odlukaUlazaNakonImeSesije,
  odlukaZastitePrefiksaPriUnosu,
  prihvatiIzmjenuNastavka,
  primijeniIzmjenuPrekoGranicePrefiksa,
  primijeniUredivanjeNastavka,
  sastaviRijecUnosa,
  smijeZapocetiIme,
  umetanjeIzBeforeInput,
} from './mobilni-unos-vrijednost.js';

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

describe('prihvaćanje nastavka kad je prefiks izvan inputa', () => {
  it('ne skida nastavak koji počinje istim slovima kao prefiks (#291)', () => {
    expect(prihvatiIzmjenuNastavka({
      mozeUrediti: true,
      kandidat: 'koš',
      maxlength: 40,
    })).toBe('koš');
    expect(sastaviRijecUnosa('ko', 'koš')).toBe('kokoš');
  });
});

describe('zaštita prefiksa u jednoj vrijednosti inputa', () => {
  it('sastavlja istu serverovu riječ iz odvojenog i spojenog prikaza', () => {
    expect(sastaviRijecUnosa('ča', '')).toBe('ča');
    expect(sastaviRijecUnosa('ČA', 'ŠA')).toBe('čaša');
  });

  it('velika slova su samo prikaz: sredina riječi, Backspace i poruka ostaju mala', () => {
    expect(sastaviRijecUnosa('ča', 'ŠAČĆŽĐ')).toBe('čašačćžđ');
    expect(sastaviRijecUnosa('č', 'ć')).toBe('čć');
    expect(sastaviRijecUnosa('č', 'ć')).not.toBe(sastaviRijecUnosa('ć', 'ć'));

    const sredina = primijeniUredivanjeNastavka({
      prefiks: 'ča',
      nastavak: 'šačćžđ',
      selectionStart: 5,
      selectionEnd: 5,
      umetanje: null,
      mozeUrediti: true,
      maxlength: 31,
    });
    expect(sredina).toEqual({ nastavak: 'šaćžđ', selectionStart: 4, selectionEnd: 4 });
    expect(sastaviRijecUnosa('ča', sredina?.nastavak ?? '')).toBe('čašaćžđ');

    const umetanje = primijeniUredivanjeNastavka({
      prefiks: 'ča',
      nastavak: 'šaćžđ',
      selectionStart: 4,
      selectionEnd: 4,
      umetanje: 'Č',
      mozeUrediti: true,
      maxlength: 31,
    });
    expect(umetanje).toEqual({ nastavak: 'šačćžđ', selectionStart: 5, selectionEnd: 5 });
    expect(sastaviRijecUnosa('ča', umetanje?.nastavak ?? '')).toBe('čašačćžđ');
  });

  it('uklanja prefiks iz cijele vrijednosti bez dupliranja', () => {
    expect(
      izdvojiNastavakIzVrijednostiUnosa({
        prefiks: 'an',
        prethodniNastavak: '',
        prethodnaVrijednost: 'an',
        kandidat: 'ananas',
        selectionStart: 6,
        selectionEnd: 6,
        diraPrefiks: false,
        zamjenjujeCijeluVrijednost: false,
      }),
    ).toEqual({ nastavak: 'anas', pomakSelekcije: 0 });
  });

  it('Playwright / select-all zamjena tretira kandidat kao nastavak i vraća prefiks jednom', () => {
    expect(
      izdvojiNastavakIzVrijednostiUnosa({
        prefiks: 'an',
        prethodniNastavak: '',
        prethodnaVrijednost: 'an',
        kandidat: 'ab',
        selectionStart: 2,
        selectionEnd: 2,
        diraPrefiks: false,
        zamjenjujeCijeluVrijednost: true,
      }),
    ).toEqual({ nastavak: 'ab', pomakSelekcije: 2 });
    expect(
      izdvojiNastavakIzVrijednostiUnosa({
        prefiks: 'an',
        prethodniNastavak: 'anas',
        prethodnaVrijednost: 'ananas',
        kandidat: 'nanas',
        selectionStart: 5,
        selectionEnd: 5,
        diraPrefiks: true,
        zamjenjujeCijeluVrijednost: true,
      }),
    ).toEqual({ nastavak: 'nanas', pomakSelekcije: 2 });
  });

  it('brisanje prvog znaka prefiksa vraća zadnju valjanu vrijednost', () => {
    expect(
      izdvojiNastavakIzVrijednostiUnosa({
        prefiks: 'an',
        prethodniNastavak: 'anas',
        prethodnaVrijednost: 'ananas',
        kandidat: 'nanas',
        selectionStart: 0,
        selectionEnd: 1,
        diraPrefiks: true,
        zamjenjujeCijeluVrijednost: false,
      }),
    ).toEqual({ nastavak: 'anas', pomakSelekcije: 1 });
  });

  it('parcijalna autocorrect zamjena preko prefiksa ne oštećuje nastavak', () => {
    expect(
      izdvojiNastavakIzVrijednostiUnosa({
        prefiks: 'an',
        prethodniNastavak: 'anas',
        prethodnaVrijednost: 'ananas',
        kandidat: 'xnanas',
        selectionStart: 0,
        selectionEnd: 1,
        diraPrefiks: true,
        zamjenjujeCijeluVrijednost: false,
      }),
    ).toEqual({ nastavak: 'anas', pomakSelekcije: 2 });
    expect(
      izdvojiNastavakIzVrijednostiUnosa({
        prefiks: 'an',
        prethodniNastavak: 'anas',
        prethodnaVrijednost: 'ananas',
        kandidat: 'xnanas',
        selectionStart: 0,
        selectionEnd: 1,
        diraPrefiks: false,
        zamjenjujeCijeluVrijednost: false,
      }),
    ).toEqual({ nastavak: 'anas', pomakSelekcije: 2 });
  });

  it('unos, paste i replacement iza prefiksa prihvaćaju nastavak', () => {
    for (const inputType of ['insertText', 'insertFromPaste', 'insertReplacementText']) {
      const odluka = odlukaZastitePrefiksaPriUnosu({
        prefiks: 'an',
        vrijednost: 'ananas',
        selectionStart: 2,
        selectionEnd: 2,
        inputType,
        cancelable: true,
      });
      expect(odluka).toEqual({
        preventDefault: false,
        diraPrefiks: false,
        zamjenjujeCijeluVrijednost: false,
        urediPrekoGranice: false,
      });
    }
  });

  it('select-all je dopušten, a backspace i replacement unutar prefiksa nisu', () => {
    expect(
      odlukaZastitePrefiksaPriUnosu({
        prefiks: 'an',
        vrijednost: 'ananas',
        selectionStart: 0,
        selectionEnd: 6,
        inputType: 'insertText',
        cancelable: true,
      }).preventDefault,
    ).toBe(false);
    expect(
      odlukaZastitePrefiksaPriUnosu({
        prefiks: 'an',
        vrijednost: 'ananas',
        selectionStart: 2,
        selectionEnd: 2,
        inputType: 'deleteContentBackward',
        cancelable: true,
      }).preventDefault,
    ).toBe(true);
    expect(
      odlukaZastitePrefiksaPriUnosu({
        prefiks: 'an',
        vrijednost: 'ananas',
        selectionStart: 1,
        selectionEnd: 2,
        inputType: 'insertReplacementText',
        cancelable: true,
      }).preventDefault,
    ).toBe(true);
  });

  it('selekcija preko granice prefiksa označava urediPrekoGranice', () => {
    expect(
      odlukaZastitePrefiksaPriUnosu({
        prefiks: 'an',
        vrijednost: 'ananas',
        selectionStart: 1,
        selectionEnd: 4,
        inputType: 'deleteContentBackward',
        cancelable: true,
      }),
    ).toEqual({
      preventDefault: true,
      diraPrefiks: true,
      zamjenjujeCijeluVrijednost: false,
      urediPrekoGranice: true,
    });
  });

  it('brisanje i paste preko granice diraju samo nastavak', () => {
    expect(umetanjeIzBeforeInput({ inputType: 'deleteContentBackward', data: null })).toBeNull();
    expect(
      umetanjeIzBeforeInput({
        inputType: 'insertFromPaste',
        data: null,
        dataTransferText: 'xy',
      }),
    ).toBe('xy');
    expect(
      primijeniIzmjenuPrekoGranicePrefiksa({
        prefiks: 'an',
        nastavak: 'anas',
        selectionStart: 1,
        selectionEnd: 4,
        umetanje: null,
        mozeUrediti: true,
        maxlength: 20,
      }),
    ).toEqual({ nastavak: 'as', selectionStart: 2, selectionEnd: 2 });
    expect(
      primijeniIzmjenuPrekoGranicePrefiksa({
        prefiks: 'an',
        nastavak: 'anas',
        selectionStart: 1,
        selectionEnd: 4,
        umetanje: 'xy',
        mozeUrediti: true,
        maxlength: 20,
      }),
    ).toEqual({ nastavak: 'xyas', selectionStart: 4, selectionEnd: 4 });
    expect(
      primijeniIzmjenuPrekoGranicePrefiksa({
        prefiks: 'an',
        nastavak: 'anas',
        selectionStart: 1,
        selectionEnd: 4,
        umetanje: '',
        mozeUrediti: true,
        maxlength: 20,
      }),
    ).toBeNull();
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
    expect(sesija).toEqual({ partijaId: 'p1', turnToken: 'tok-a' });
    expect(imeKontekstVrijedi(sesija, 'p1', 'tok-b')).toBe(false);
  });

  it('C03: zakašnjeli input s istom residual vrijednošću ostaje odbijen', () => {
    expect(
      odlukaUlazaNakonImeSesije({
        imeUTijeku: false,
        odbaciRep: true,
        mozeUrediti: true,
        kandidat: 'stara',
        residual: { vrijednost: 'stara' },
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
        residual: { vrijednost: 'stara' },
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
        residual: { vrijednost: 'stara' },
        inputType: 'insertCompositionText',
      }),
    ).toEqual({ primijeni: false, zadrziOdbacivanje: true, ocistiResidual: false });
  });

  it('C03 FIX: prazan/nepoznat inputType ne skida residual zaštitu', () => {
    expect(
      odlukaUlazaNakonImeSesije({
        imeUTijeku: false,
        odbaciRep: true,
        mozeUrediti: true,
        kandidat: 'drugo',
        residual: { vrijednost: 'stara' },
        inputType: '',
      }),
    ).toEqual({ primijeni: false, zadrziOdbacivanje: true, ocistiResidual: false });
    expect(
      odlukaUlazaNakonImeSesije({
        imeUTijeku: false,
        odbaciRep: true,
        mozeUrediti: true,
        kandidat: 'drugo',
        residual: { vrijednost: 'stara' },
        inputType: null,
      }),
    ).toEqual({ primijeni: false, zadrziOdbacivanje: true, ocistiResidual: false });
  });

  it('C03 FIX: Samsung/Gboard autospace insertText (kandidat ≠ residual) skida residual uređivanja', () => {
    expect(
      odlukaUlazaNakonImeSesije({
        imeUTijeku: false,
        odbaciRep: true,
        mozeUrediti: true,
        kandidat: 'stara ',
        residual: { vrijednost: 'stara' },
        inputType: 'insertText',
      }),
    ).toEqual({ primijeni: true, zadrziOdbacivanje: false, ocistiResidual: true });
  });

  it('KT1: beforeinput ne skida IME-Enter (samo preventDefault)', () => {
    expect(
      odlukaBeforeInputNakonOdbaceneIme({
        mozeUrediti: false,
        cancelable: true,
      }),
    ).toEqual({ preventDefault: true });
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
  it('KT1: IME Enter → compositionend → non-compose input → implicitni submit ne šalje', () => {
    let zadnjiEnterBioImePotvrda = false;
    const blokirajSljedeciSubmit = false;
    expect(jeImePotvrdaEnter({ isComposing: true, key: 'Enter' })).toBe(true);
    zadnjiEnterBioImePotvrda = true;
    // beforeinput / input commit ne skidaju zastavicu
    expect(
      odlukaBeforeInputNakonOdbaceneIme({
        mozeUrediti: true,
        cancelable: true,
      }).preventDefault,
    ).toBe(false);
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
  });

  it('KT1: zastarjeli compositionend → Gboard autospace → implicitni submit ne šalje', () => {
    const blokirajSljedeciSubmit = true;
    const ulaz = odlukaUlazaNakonImeSesije({
      imeUTijeku: false,
      odbaciRep: true,
      mozeUrediti: true,
      kandidat: 'stara ',
      residual: { vrijednost: 'stara' },
      inputType: 'insertText',
    });
    expect(ulaz.primijeni).toBe(true);
    expect(ulaz.ocistiResidual).toBe(true);
    // MobilniUnos: ocistiResidual ≠ skidanje submit blokade
    expect(
      odlukaSlanjaNakonIme({
        mozePoslati: true,
        imeUTijeku: false,
        blokirajSljedeciSubmit,
        zadnjiEnterBioImePotvrda: false,
        izricitaAktivacijaGumba: false,
      }).posalji,
    ).toBe(false);
    // potrošena blokada ostaje true dok je ne skine Enter/gest
    expect(blokirajSljedeciSubmit).toBe(true);
  });

  it('KT1: IME Enter bez submita → novi legitimni Enter šalje', () => {
    let zadnjiEnterBioImePotvrda = true;
    const blokirajSljedeciSubmit = false;
    expect(
      odlukaKeyupZaImeEnter({ key: 'Enter', zadnjiEnterBioImePotvrda }),
    ).toEqual({ skiniImeEnter: true });
    zadnjiEnterBioImePotvrda = false;
    const razrijesi = odlukaKeydownZaImeSubmitZastavice({
      key: 'Enter',
      isComposing: false,
      repeat: false,
      blokirajSljedeciSubmit,
      zadnjiEnterBioImePotvrda,
    });
    expect(razrijesi).toEqual({ skiniBlokaduSubmit: false, skiniImeEnter: false });
    expect(
      odlukaSlanjaNakonIme({
        mozePoslati: true,
        imeUTijeku: false,
        blokirajSljedeciSubmit,
        zadnjiEnterBioImePotvrda,
        izricitaAktivacijaGumba: false,
      }).posalji,
    ).toBe(true);
  });

  it('KT1: Repeat Enter ne zaobilazi zaštitu', () => {
    expect(
      odlukaKeydownZaImeSubmitZastavice({
        key: 'Enter',
        isComposing: false,
        repeat: true,
        blokirajSljedeciSubmit: true,
        zadnjiEnterBioImePotvrda: true,
      }),
    ).toEqual({ skiniBlokaduSubmit: false, skiniImeEnter: false });
    expect(
      odlukaSlanjaNakonIme({
        mozePoslati: true,
        imeUTijeku: false,
        blokirajSljedeciSubmit: true,
        zadnjiEnterBioImePotvrda: false,
        izricitaAktivacijaGumba: false,
      }).posalji,
    ).toBe(false);
  });

  it('KT1: novi legitimni unos bez ponovnog dodirivanja inputa — Enter keydown skida blokadu', () => {
    let blokirajSljedeciSubmit = true;
    const zadnjiEnterBioImePotvrda = false;
    // insertText prihvaća draft, ali ne skida submit
    const ulaz = odlukaUlazaNakonImeSesije({
      imeUTijeku: false,
      odbaciRep: true,
      mozeUrediti: true,
      kandidat: 'nova',
      residual: { vrijednost: 'stara' },
      inputType: 'insertText',
    });
    expect(ulaz.ocistiResidual).toBe(true);
    expect(blokirajSljedeciSubmit).toBe(true);
    const razrijesi = odlukaKeydownZaImeSubmitZastavice({
      key: 'Enter',
      isComposing: false,
      repeat: false,
      blokirajSljedeciSubmit,
      zadnjiEnterBioImePotvrda,
    });
    expect(razrijesi.skiniBlokaduSubmit).toBe(true);
    blokirajSljedeciSubmit = false;
    expect(
      odlukaSlanjaNakonIme({
        mozePoslati: true,
        imeUTijeku: false,
        blokirajSljedeciSubmit,
        zadnjiEnterBioImePotvrda,
        izricitaAktivacijaGumba: false,
      }).posalji,
    ).toBe(true);
  });

  it('KT1: IME Enter bez keyupa → pouzdani gest skida → Enter šalje', () => {
    let zadnjiEnterBioImePotvrda = true;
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

  it('KT1: izričita aktivacija vizualnog Entera šalje i čisti IME flagove', () => {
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
  it('C03: start A → token B → end → residual input → novi insertText (draft OK, submit i dalje blokiran)', () => {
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
      residual: { vrijednost: 'kompozicija' },
      inputType: 'insertCompositionText',
    });
    expect(residual.primijeni).toBe(false);

    const novi = odlukaUlazaNakonImeSesije({
      imeUTijeku: false,
      odbaciRep: true,
      mozeUrediti: true,
      kandidat: 'k',
      residual: { vrijednost: 'kompozicija' },
      inputType: 'insertText',
    });
    expect(novi).toEqual({
      primijeni: true,
      zadrziOdbacivanje: false,
      ocistiResidual: true,
    });
    // Submit i dalje blokiran dok ga ne skine Enter/gest
    expect(
      odlukaSlanjaNakonIme({
        mozePoslati: true,
        imeUTijeku: false,
        blokirajSljedeciSubmit: true,
        zadnjiEnterBioImePotvrda: false,
        izricitaAktivacijaGumba: false,
      }).posalji,
    ).toBe(false);
  });
});

describe('primijeniUredivanjeNastavka', () => {
  it('dva brza znaka čitaju novi kursor, ne stari draft', () => {
    const prvi = primijeniUredivanjeNastavka({
      prefiks: 'an',
      nastavak: '',
      selectionStart: 2,
      selectionEnd: 2,
      umetanje: 'N',
      mozeUrediti: true,
      maxlength: 20,
    });
    expect(prvi).toEqual({ nastavak: 'n', selectionStart: 3, selectionEnd: 3 });
    const drugi = primijeniUredivanjeNastavka({
      prefiks: 'an',
      nastavak: prvi!.nastavak,
      selectionStart: prvi!.selectionStart,
      selectionEnd: prvi!.selectionEnd,
      umetanje: 'J',
      mozeUrediti: true,
      maxlength: 20,
    });
    expect(drugi).toEqual({ nastavak: 'nj', selectionStart: 4, selectionEnd: 4 });
  });

  it('Backspace briše jedan zapis: nj → n, i ne dira prefiks', () => {
    expect(
      primijeniUredivanjeNastavka({
        prefiks: '',
        nastavak: 'nj',
        selectionStart: 2,
        selectionEnd: 2,
        umetanje: null,
        mozeUrediti: true,
        maxlength: 20,
      })?.nastavak,
    ).toBe('n');
    expect(
      primijeniUredivanjeNastavka({
        prefiks: 'an',
        nastavak: 'nj',
        selectionStart: 2,
        selectionEnd: 2,
        umetanje: null,
        mozeUrediti: true,
        maxlength: 20,
      }),
    ).toBeNull();
  });

  it('raspon u nastavku se briše, a raspon koji dira prefiks staje na granici', () => {
    expect(
      primijeniUredivanjeNastavka({
        prefiks: 'an',
        nastavak: 'kata',
        selectionStart: 3,
        selectionEnd: 5,
        umetanje: null,
        mozeUrediti: true,
        maxlength: 20,
      }),
    ).toEqual({ nastavak: 'ka', selectionStart: 3, selectionEnd: 3 });
    expect(
      primijeniUredivanjeNastavka({
        prefiks: 'an',
        nastavak: 'kata',
        selectionStart: 1,
        selectionEnd: 4,
        umetanje: null,
        mozeUrediti: true,
        maxlength: 20,
      })?.nastavak,
    ).toBe('ta');
  });

  it('odbija uređivanje kad nije dopušteno', () => {
    expect(
      primijeniUredivanjeNastavka({
        prefiks: 'an',
        nastavak: '',
        selectionStart: 2,
        selectionEnd: 2,
        umetanje: 'a',
        mozeUrediti: false,
        maxlength: 20,
      }),
    ).toBeNull();
  });
});
