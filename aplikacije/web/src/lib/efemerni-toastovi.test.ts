import { beforeEach, describe, expect, it } from 'vitest';
import {
  KLJUC_EFEMERNIH_TOASTOVA,
  dodajURedEfemernih,
  efemerniToastBlokiran,
  ishodDanaIgre,
  kandidatiNakonPrihvata,
  kandidatiNakonZavrsetka,
  kandidatPrveEliminacije,
  kljucEliminacijeZaEfemerni,
  oznaciToastPrikazanim,
  procitajCekajuceEfemerneToastove,
  procitajCekajuceProfilToastove,
  procitajPohranuEfemernih,
  resetirajMemorijuEfemernihZaTest,
  korekcijaIzKontekstaCekanja,
  pouzdanOdigranePrije,
  profilSpremanZaEfemernuSnimku,
  profilUkljucujeAktualnuJavnuPartiju,
  spojiKontekstCekanjaProfila,
  stanjePrijeIzDnkPrije,
  veteranIzProfila,
  veteranSmijePreskociti,
  veteranVecOstvario,
  zapamtiCekajuceEfemerneToastove,
  zapisiPohranuEfemernih,
} from './efemerni-toastovi.js';
import { TEKSTOVI_EFEMERNIH_TOASTOVA } from './efemerni-toastovi.js';

function laznaPohrana(pocetno: Record<string, string> = {}) {
  const mapa = new Map(Object.entries(pocetno));
  return {
    getItem(kljuc: string) {
      return mapa.get(kljuc) ?? null;
    },
    setItem(kljuc: string, vrijednost: string) {
      mapa.set(kljuc, vrijednost);
    },
    baca: false,
  };
}

function pohranaKojaBaca() {
  return {
    getItem() {
      throw new Error('zabranjeno');
    },
    setItem() {
      throw new Error('zabranjeno');
    },
  };
}

function pohranaSamoCitanje() {
  return {
    getItem() {
      return null;
    },
    setItem() {
      throw new Error('kvota');
    },
  };
}

beforeEach(() => {
  resetirajMemorijuEfemernihZaTest();
});

describe('tekstovi toastova', () => {
  it('drži točan copy svih šest poruka', () => {
    expect(TEKSTOVI_EFEMERNIH_TOASTOVA.prvi_potez).toBe('Bravo za prvi odigrani potez!');
    expect(TEKSTOVI_EFEMERNIH_TOASTOVA.prva_pobjeda).toBe('Prva pobjeda — kaladontski start!');
    expect(TEKSTOVI_EFEMERNIH_TOASTOVA.tri_zaredom).toBe('Tri riječi zaredom — lanac je tvoj!');
    expect(TEKSTOVI_EFEMERNIH_TOASTOVA.pet_partija).toBe(
      'Pet partija iza tebe — postaješ redoviti igrač!',
    );
    expect(TEKSTOVI_EFEMERNIH_TOASTOVA.prva_eliminacija).toBe('Prva eliminacija — oštro oko!');
    expect(TEKSTOVI_EFEMERNIH_TOASTOVA.drugi_dan).toBe('Drugi dan zaredom — streak je započeo!');
  });
});

describe('pohrana', () => {
  it('toast se pamti tek nakon oznake prikaza i ne ponavlja se', () => {
    const storage = laznaPohrana();
    expect(procitajPohranuEfemernih(storage).prikazani.prvi_potez).toBeUndefined();
    oznaciToastPrikazanim(storage, 'prvi_potez');
    expect(procitajPohranuEfemernih(storage).prikazani.prvi_potez).toBe(true);
    oznaciToastPrikazanim(storage, 'prvi_potez');
    expect(JSON.parse(storage.getItem(KLJUC_EFEMERNIH_TOASTOVA)!).prikazani.prvi_potez).toBe(true);
  });

  it('pokvaren localStorage ne ruši čitanje', () => {
    expect(procitajPohranuEfemernih(pohranaKojaBaca()).prikazani).toEqual({});
    expect(() => zapisiPohranuEfemernih(pohranaKojaBaca(), { prikazani: { prvi_potez: true } })).not.toThrow();
    expect(procitajPohranuEfemernih(null).prikazani.prvi_potez).toBe(true);
  });

  it('neuspjeli zapis ostaje u memoriji i kad čitanje vraća prazan ključ', () => {
    const storage = pohranaSamoCitanje();
    zapisiPohranuEfemernih(storage, { prikazani: { prvi_potez: true } });
    expect(procitajPohranuEfemernih(storage).prikazani.prvi_potez).toBe(true);
  });

  it('red na čekanju preživljava i nestaje nakon prikaza', () => {
    const storage = laznaPohrana();
    zapamtiCekajuceEfemerneToastove(storage, ['pet_partija', 'prva_pobjeda']);
    expect(procitajCekajuceEfemerneToastove(storage)).toEqual(['prva_pobjeda', 'pet_partija']);
    oznaciToastPrikazanim(storage, 'pet_partija');
    expect(procitajCekajuceEfemerneToastove(storage)).toEqual(['prva_pobjeda']);
  });

  it('toastovi koji čekaju profil ostaju odvojeni od prihvaćenog reda', () => {
    const storage = laznaPohrana();
    zapamtiCekajuceEfemerneToastove(storage, ['pet_partija'], ['prvi_potez']);
    expect(procitajCekajuceEfemerneToastove(storage)).toEqual(['pet_partija']);
    expect(procitajCekajuceProfilToastove(storage)).toEqual(['prvi_potez']);
    expect(procitajPohranuEfemernih(storage).cekaProfil).toEqual(['prvi_potez']);
    oznaciToastPrikazanim(storage, 'prvi_potez');
    expect(procitajCekajuceProfilToastove(storage)).toEqual([]);
    expect(procitajCekajuceEfemerneToastove(storage)).toEqual(['pet_partija']);
  });
});

describe('kandidati', () => {
  it('prvi potez i tri zaredom samo za vlastiti dopušteni kontekst', () => {
    expect(kandidatiNakonPrihvata({ kontekst: 'javna', mojPotez: true, streak: 1 })).toEqual([
      'prvi_potez',
    ]);
    expect(kandidatiNakonPrihvata({ kontekst: 'trening', mojPotez: true, streak: 3 })).toEqual([
      'prvi_potez',
      'tri_zaredom',
    ]);
    expect(kandidatiNakonPrihvata({ kontekst: 'tutorial', mojPotez: true, streak: 3 })).toEqual([]);
    expect(kandidatiNakonPrihvata({ kontekst: 'javna', mojPotez: false, streak: 3 })).toEqual([]);
  });

  it('eliminacija samo kad je bodZa lokalni igrač', () => {
    expect(
      kandidatPrveEliminacije({ kontekst: 'javna', bodZa: 'ana', mojIgracId: 'ana' }),
    ).toEqual(['prva_eliminacija']);
    expect(
      kandidatPrveEliminacije({ kontekst: 'javna', bodZa: 'bruno', mojIgracId: 'ana' }),
    ).toEqual([]);
    expect(
      kandidatPrveEliminacije({ kontekst: 'tutorial', bodZa: 'ana', mojIgracId: 'ana' }),
    ).toEqual([]);
    expect(kljucEliminacijeZaEfemerni({ dogadajId: 'e1', igracId: 'bruno', plasman: 3 })).toBe('e1');
    expect(kljucEliminacijeZaEfemerni({ igracId: 'bruno', plasman: 3 })).toBe('bruno:3');
  });
});

describe('veteran-gate', () => {
  it('javni brojači skrivaju već ostvarene prve toastove', () => {
    const veteran = veteranIzProfila(
      {
        odigraneJavne: 8,
        pobjedeJavne: 2,
        eliminacijeJavne: 1,
        dnk: { metrike: { nizPrihvacenihRijeci: 4 } },
      },
      true,
    );
    expect(veteranVecOstvario('prvi_potez', veteran)).toBe(true);
    expect(veteranVecOstvario('prva_pobjeda', veteran)).toBe(true);
    expect(veteranVecOstvario('prva_eliminacija', veteran)).toBe(true);
    expect(veteranVecOstvario('tri_zaredom', veteran)).toBe(true);
    expect(veteranVecOstvario('pet_partija', veteran)).toBe(true);
    expect(veteranVecOstvario('drugi_dan', veteran)).toBe(false);
    expect(
      veteranVecOstvario(
        'pet_partija',
        veteranIzProfila({ odigraneJavne: 5 }, true),
      ),
    ).toBe(false);
    expect(
      veteranSmijePreskociti(
        'pet_partija',
        veteranIzProfila({ odigraneJavne: 7 }, true),
        ['pet_partija'],
      ),
    ).toBe(false);
    expect(
      veteranSmijePreskociti(
        'pet_partija',
        veteranIzProfila({ odigraneJavne: 7 }, true),
        [],
      ),
    ).toBe(true);
    expect(
      veteranSmijePreskociti(
        'prvi_potez',
        veteranIzProfila({ odigraneJavne: 8 }, true),
        [],
      ),
    ).toBe(true);
  });

  it('pouzdana snimka čeka forsaj i ne pokreće dodatni dohvat', async () => {
    let status = 'spreman';
    let potpun = true;
    let odigraneJavne = 0;
    const pozivi: Array<{ forsaj?: boolean } | undefined> = [];
    const spreman = await profilSpremanZaEfemernuSnimku(
      async (opcije) => {
        pozivi.push(opcije);
        odigraneJavne = 1;
        status = 'spreman';
        potpun = true;
      },
      () => ({ status, potpun }),
    );
    expect(pozivi).toEqual([{ forsaj: true }]);
    expect(spreman).toBe(true);
    expect(odigraneJavne).toBe(1);
  });

  it('nepotpun profil ne tretira igrača kao veterana', () => {
    const veteran = veteranIzProfila({ odigraneJavne: 8 }, false);
    expect(veteran.spreman).toBe(false);
    expect(veteranVecOstvario('prvi_potez', veteran)).toBe(false);
  });

  it('kasni profil nakon spremanja ne gasi toastove zarađene u toj partiji', () => {
    const veteran = veteranIzProfila(
      {
        odigraneJavne: 1,
        pobjedeJavne: 1,
        eliminacijeJavne: 1,
        dnk: { metrike: { nizPrihvacenihRijeci: 3 } },
      },
      true,
    );
    const korekcija = {
      ukljucenaUProfil: true,
      pobjeda: true,
      eliminacije: 1,
      najduziNiz: 3,
      nizPrije: 0,
      eliminacijePrije: 0,
    };
    expect(profilUkljucujeAktualnuJavnuPartiju({
      javna: true,
      odigraneJavne: 1,
      odigranoNakonPartije: 1,
    })).toBe(true);
    expect(veteranVecOstvario('prvi_potez', veteran)).toBe(true);
    expect(veteranVecOstvario('prvi_potez', veteran, korekcija)).toBe(false);
    expect(veteranVecOstvario('prva_pobjeda', veteran, korekcija)).toBe(false);
    expect(veteranVecOstvario('prva_eliminacija', veteran, korekcija)).toBe(false);
    expect(veteranVecOstvario('tri_zaredom', veteran, korekcija)).toBe(false);
    expect(
      veteranVecOstvario('tri_zaredom', veteran, { ...korekcija, najduziNiz: 0 }),
    ).toBe(false);
    expect(
      veteranVecOstvario(
        'tri_zaredom',
        veteranIzProfila(
          { odigraneJavne: 4, dnk: { metrike: { nizPrihvacenihRijeci: 3 } } },
          true,
        ),
        {
          ukljucenaUProfil: true,
          pobjeda: false,
          eliminacije: 0,
          najduziNiz: 3,
          nizPrije: 3,
        },
      ),
    ).toBe(true);
    expect(stanjePrijeIzDnkPrije([])).toEqual({ nizPrije: 0, eliminacijePrije: 0 });
    expect(
      stanjePrijeIzDnkPrije([
        { kljuc: 'fokus', detalj: 'Niz prihvaćenih riječi: 4' },
        { kljuc: 'taktika', detalj: 'Izazvane eliminacije: 2' },
      ]),
    ).toEqual({ nizPrije: 4, eliminacijePrije: 2 });
    expect(
      korekcijaIzKontekstaCekanja(
        {
          partijaId: 'p1',
          javna: true,
          zavrsena: true,
          pobjeda: true,
          eliminacije: 1,
          najduziNiz: 3,
          odigranePrije: 0,
          nizPrije: 0,
        },
        1,
      ).ukljucenaUProfil,
    ).toBe(true);
    expect(
      korekcijaIzKontekstaCekanja(
        {
          partijaId: 'p1',
          javna: true,
          zavrsena: false,
          pobjeda: false,
          eliminacije: 0,
          najduziNiz: 1,
          odigranePrije: 0,
        },
        1,
      ).ukljucenaUProfil,
    ).toBe(true);
    expect(
      veteranVecOstvario(
        'prva_pobjeda',
        veteranIzProfila({ odigraneJavne: 1, pobjedeJavne: 1 }, true),
        {
          ukljucenaUProfil: true,
          pobjeda: true,
          eliminacije: 0,
          najduziNiz: 1,
          odigranePrije: 0,
        },
      ),
    ).toBe(false);
    expect(pouzdanOdigranePrije({ odigranePrije: 0, odigranoNakon: 4 })).toBe(3);
    expect(
      korekcijaIzKontekstaCekanja(
        {
          partijaId: 'p1',
          javna: true,
          zavrsena: false,
          pobjeda: false,
          eliminacije: 1,
          najduziNiz: 3,
          odigranePrije: 0,
          odigranePrijePouzdano: true,
        },
        1,
      ),
    ).toMatchObject({ odigranePrije: 0, nizPrije: 0, eliminacijePrije: 0 });
    expect(
      korekcijaIzKontekstaCekanja(
        {
          partijaId: 'p2',
          javna: true,
          zavrsena: false,
          pobjeda: false,
          eliminacije: 1,
          najduziNiz: 3,
          odigranePrije: 0,
        },
        1,
      ),
    ).toMatchObject({ nizPrije: undefined, eliminacijePrije: undefined });
    expect(
      korekcijaIzKontekstaCekanja(
        {
          partijaId: 'p1',
          javna: true,
          zavrsena: true,
          pobjeda: false,
          eliminacije: 0,
          najduziNiz: 1,
          odigranePrije: 0,
          odigranoNakon: 4,
        },
        4,
      ),
    ).toMatchObject({ odigranePrije: 3, nizPrije: undefined, eliminacijePrije: undefined });
    expect(
      spojiKontekstCekanjaProfila(
        {
          partijaId: 'p1',
          javna: true,
          zavrsena: true,
          pobjeda: true,
          eliminacije: 1,
          najduziNiz: 3,
          odigranePrije: 0,
          odigranePrijePouzdano: true,
        },
        {
          partijaId: 'p1',
          javna: true,
          zavrsena: true,
          pobjeda: false,
          eliminacije: 0,
          najduziNiz: 0,
        },
      ),
    ).toMatchObject({
      pobjeda: true,
      eliminacije: 1,
      najduziNiz: 3,
      odigranePrije: 0,
      odigranePrijePouzdano: true,
    });
    expect(
      veteranVecOstvario(
        'prvi_potez',
        veteranIzProfila({ odigraneJavne: 9 }, true),
        { ukljucenaUProfil: true, pobjeda: false, eliminacije: 0, najduziNiz: 1 },
      ),
    ).toBe(true);
    expect(
      veteranVecOstvario('pet_partija', veteranIzProfila({ odigraneJavne: 6 }, true), {
        ukljucenaUProfil: true,
        pobjeda: false,
        eliminacije: 0,
        najduziNiz: 1,
      }),
    ).toBe(true);
  });
});

describe('dan igre Europe/Zagreb', () => {
  it('prvi dan samo pamti datum, drugi uzastopni dan pali toast', () => {
    expect(ishodDanaIgre(undefined, '2026-12-25')).toEqual({
      toastDrugiDan: false,
      sljedeciZadnjiDan: '2026-12-25',
    });
    expect(ishodDanaIgre('2026-12-25', '2026-12-25').toastDrugiDan).toBe(false);
    expect(ishodDanaIgre('2026-12-24', '2026-12-25')).toEqual({
      toastDrugiDan: true,
      sljedeciZadnjiDan: '2026-12-25',
    });
    expect(ishodDanaIgre('2026-12-23', '2026-12-25').toastDrugiDan).toBe(false);
  });

  it('završetak uživo predlaže pobjedu, petu javnu i drugi dan', () => {
    const ishod = kandidatiNakonZavrsetka({
      kontekst: 'javna',
      uzivo: true,
      pobjeda: true,
      odigranoJavno: 5,
      pohrana: { prikazani: {}, zadnjiDanIgre: '2026-12-24' },
      sada: new Date('2026-12-25T12:00:00Z'),
    });
    expect(ishod.toastovi).toEqual(['prva_pobjeda', 'pet_partija', 'drugi_dan']);
    expect(ishod.pohrana.zadnjiDanIgre).toBe('2026-12-25');
    expect(
      kandidatiNakonZavrsetka({
        kontekst: 'javna',
        uzivo: true,
        pobjeda: false,
        odigranoJavno: 6,
        pohrana: { prikazani: {} },
      }).toastovi,
    ).toContain('pet_partija');
  });

  it('tutorial i pregled bez uživo ne predlažu toastove', () => {
    expect(
      kandidatiNakonZavrsetka({
        kontekst: 'tutorial',
        uzivo: true,
        pobjeda: true,
        odigranoJavno: 5,
        pohrana: { prikazani: {} },
      }).toastovi,
    ).toEqual([]);
    expect(
      kandidatiNakonZavrsetka({
        kontekst: 'javna',
        uzivo: false,
        pobjeda: true,
        odigranoJavno: 5,
        pohrana: { prikazani: {} },
      }).toastovi,
    ).toEqual([]);
  });
});

describe('red i blokada', () => {
  it('ne dodaje duplikat i drži zadani redoslijed', () => {
    expect(dodajURedEfemernih(['prvi_potez'], ['tri_zaredom', 'prvi_potez'], null)).toEqual([
      'prvi_potez',
      'tri_zaredom',
    ]);
    expect(dodajURedEfemernih([], ['drugi_dan', 'prva_pobjeda'], 'prvi_potez')).toEqual([
      'prva_pobjeda',
      'drugi_dan',
    ]);
  });

  it('čeka hint, nagradu, fokus, grešku, kritičnu i pauzu nakon nagrade', () => {
    const mirno = {
      firstTimeHint: false,
      toastNagradeVidljiv: false,
      uMobilnomFokusu: false,
      greskaVidljiva: false,
    };
    expect(efemerniToastBlokiran(mirno)).toBe(false);
    expect(efemerniToastBlokiran({ ...mirno, firstTimeHint: true })).toBe(true);
    expect(efemerniToastBlokiran({ ...mirno, toastNagradeVidljiv: true })).toBe(true);
    expect(efemerniToastBlokiran({ ...mirno, uMobilnomFokusu: true })).toBe(true);
    expect(efemerniToastBlokiran({ ...mirno, greskaVidljiva: true })).toBe(true);
    expect(efemerniToastBlokiran({ ...mirno, kriticnaVidljiva: true })).toBe(true);
    expect(efemerniToastBlokiran({ ...mirno, pauzaNakonNagrade: true })).toBe(true);
  });
});
