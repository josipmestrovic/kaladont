import { describe, expect, it } from 'vitest';
import {
  tekstDijeljenjaDnevnogIzazova,
  tekstDijeljenjaIzazovaPojedinacno,
  tekstDijeljenjaIzazovaUkupno,
  tekstDijeljenjaLjestvice,
  tekstDijeljenjaPartije,
  tekstDijeljenjaDostignuca,
  tekstDijeljenjaKolekcije,
  tekstDijeljenjaProfila,
} from './tekstovi.js';

const UUID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const KOD_SOBE = 'ABC234';
const PARTIJA_ID = 'partija-tajni-id-xyz';

function nemaOsjetljivihPodataka(tekst: string): void {
  expect(tekst).not.toMatch(
    /[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i,
  );
  expect(tekst).not.toContain('/soba/');
  expect(tekst).not.toContain(UUID);
  expect(tekst).not.toContain(KOD_SOBE);
  expect(tekst).not.toContain(PARTIJA_ID);
}

describe('tekstDijeljenjaPartije', () => {
  it('slaže pobjedu, broj riječi i Kaladont', () => {
    expect(
      tekstDijeljenjaPartije({
        kontekst: 'javna',
        mod: 'tri_igraca',
        pobjeda: true,
        mjesto: 1,
        brojRijeci: 7,
        kaladont: true,
      }),
    ).toBe(
      ['Kaladont — pobjeda', 'Brza igra · 7 riječi · Kaladont!', '', 'Izazovi me!', 'https://kaladont.hr'].join(
        '\n',
      ),
    );
  });

  it('koristi 1 riječ i 2. mjesto u Troboju', () => {
    expect(
      tekstDijeljenjaPartije({
        kontekst: 'javna',
        mod: 'tri_igraca',
        pobjeda: false,
        mjesto: 2,
        brojRijeci: 1,
        kaladont: false,
      }),
    ).toBe(
      ['Kaladont — 2. mjesto', 'Brza igra · 1 riječ', '', 'Izazovi me!', 'https://kaladont.hr'].join('\n'),
    );
  });

  it('u Dvoboju i Treningu koristi poraz', () => {
    expect(
      tekstDijeljenjaPartije({
        kontekst: 'javna',
        mod: 'dva_igraca',
        pobjeda: false,
        mjesto: 2,
        brojRijeci: 3,
        kaladont: false,
      }),
    ).toContain('Kaladont — poraz');
    expect(
      tekstDijeljenjaPartije({
        kontekst: 'trening',
        mod: 'tri_igraca',
        pobjeda: false,
        mjesto: 2,
        brojRijeci: 4,
        kaladont: false,
      }),
    ).toBe(
      ['Kaladont — poraz', 'Trening · 4 riječi', '', 'Izazovi me!', 'https://kaladont.hr'].join('\n'),
    );
  });

  it('privatna soba vodi na početnu bez koda sobe', () => {
    const tekst = tekstDijeljenjaPartije({
      kontekst: 'privatna',
      mod: 'cetiri_igraca',
      pobjeda: true,
      mjesto: 1,
      brojRijeci: 5,
      kaladont: false,
    });
    expect(tekst).toBe(
      ['Kaladont — pobjeda', 'Privatna soba · 5 riječi', '', 'Izazovi me!', 'https://kaladont.hr'].join(
        '\n',
      ),
    );
    nemaOsjetljivihPodataka(tekst);
  });

  it('izostavlja broj riječi kad nije pouzdan, a 0 ostavlja kad je pouzdan', () => {
    expect(
      tekstDijeljenjaPartije({
        kontekst: 'javna',
        mod: 'dva_igraca',
        pobjeda: true,
        mjesto: 1,
        brojRijeci: null,
        kaladont: false,
      }),
    ).toBe(['Kaladont — pobjeda', 'Brza igra', '', 'Izazovi me!', 'https://kaladont.hr'].join('\n'));
    expect(
      tekstDijeljenjaPartije({
        kontekst: 'javna',
        mod: 'dva_igraca',
        pobjeda: false,
        mjesto: 2,
        brojRijeci: 0,
        kaladont: false,
      }),
    ).toContain('0 riječi');
  });

  it('množi 21 riječ i 22 riječi', () => {
    expect(
      tekstDijeljenjaPartije({
        kontekst: 'javna',
        mod: 'dva_igraca',
        pobjeda: true,
        mjesto: 1,
        brojRijeci: 21,
        kaladont: false,
      }),
    ).toContain('21 riječ');
    expect(
      tekstDijeljenjaPartije({
        kontekst: 'javna',
        mod: 'dva_igraca',
        pobjeda: true,
        mjesto: 1,
        brojRijeci: 22,
        kaladont: false,
      }),
    ).toContain('22 riječi');
  });
});

describe('tekstDijeljenjaLjestvice', () => {
  it('koristi točno mjesto i javno razdoblje', () => {
    expect(
      tekstDijeljenjaLjestvice({
        mjesto: 23,
        nazivMetrike: 'Prosjek bodova',
        razdoblje: 'mjesecno',
        format: 'Dvoboj',
      }),
    ).toBe(['Kaladont — #23 ovaj mjesec', 'Prosjek bodova · Dvoboj', 'https://kaladont.hr/ljestvice'].join('\n'));
  });

  it('za napredak izostavlja razdoblje i format', () => {
    expect(
      tekstDijeljenjaLjestvice({
        mjesto: 4,
        nazivMetrike: 'Iskustvo',
        razdoblje: null,
        format: null,
      }),
    ).toBe(['Kaladont — #4 · Iskustvo', 'Iskustvo', 'https://kaladont.hr/ljestvice'].join('\n'));
  });
});

describe('tekstDijeljenjaIzazovaUkupno', () => {
  it('uvijek koristi genitiv množine uz oblik X/Y', () => {
    expect(tekstDijeljenjaIzazovaUkupno({ zavrseno: 1, ukupno: 60 })).toBe(
      ['Završeno 1/60 izazova na Kaladontu', 'https://kaladont.hr/izazovi'].join('\n'),
    );
    expect(tekstDijeljenjaIzazovaUkupno({ zavrseno: 8, ukupno: 60 })).toBe(
      ['Završeno 8/60 izazova na Kaladontu', 'https://kaladont.hr/izazovi'].join('\n'),
    );
    expect(tekstDijeljenjaIzazovaUkupno({ zavrseno: 21, ukupno: 60 })).toContain('21/60 izazova');
  });
});

describe('tekstDijeljenjaDnevnogIzazova', () => {
  it('šalje rezultat dana, poziv i poveznicu /izazovi', () => {
    expect(
      tekstDijeljenjaDnevnogIzazova({
        razina: 'Majstor',
        format: 'Troboj',
        varijanta: 'Bez pogreške',
      }),
    ).toBe(
      [
        'Odigrao sam Izazov dana: Majstor · Troboj · Bez pogreške',
        'Izazovi me',
        'https://kaladont.hr/izazovi',
      ].join('\n'),
    );
  });
});

describe('tekstDijeljenjaIzazovaPojedinacno', () => {
  it('koristi odobreni tekst i poveznicu /izazovi', () => {
    expect(
      tekstDijeljenjaIzazovaPojedinacno({
        razina: 'Početnik',
        format: 'Dvoboj',
        varijanta: 'Obični',
      }),
    ).toBe(
      ['Završio sam Izazov Obični na kaladont.hr', 'https://kaladont.hr/izazovi'].join('\n'),
    );
  });
});

describe('tekstDijeljenjaDostignuca', () => {
  it('registrirani dijele javni URL prikazanog profila', () => {
    expect(
      tekstDijeljenjaDostignuca({
        naziv: 'Kaladont!',
        razina: 2,
        maksimalnaRazina: 5,
        javniIgracId: 'abc-123',
      }),
    ).toBe(
      ['Kaladont — dostignuće', 'Kaladont! · 2/5★', 'https://kaladont.hr/profil/javni/abc-123'].join('\n'),
    );
  });

  it('gost dijeli sažetak i naslovnicu, bez javnog URL-a profila', () => {
    const tekst = tekstDijeljenjaDostignuca({
      naziv: 'Iskusnjara',
      razina: 1,
      maksimalnaRazina: 5,
      javniIgracId: null,
    });
    expect(tekst).toBe(['Kaladont — dostignuće', 'Iskusnjara · 1/5★', 'https://kaladont.hr'].join('\n'));
    expect(tekst).not.toContain('/profil/javni/');
  });
});

describe('tekstDijeljenjaKolekcije', () => {
  it('registrirani dijele javni URL profila', () => {
    expect(
      tekstDijeljenjaKolekcije({
        razina: 'Kolekcionar',
        brojRijeci: 512,
        javniIgracId: 'abc-123',
      }),
    ).toBe(
      ['Kaladont — kolekcija', 'Kolekcionar · 512 riječi', 'https://kaladont.hr/profil/javni/abc-123'].join('\n'),
    );
  });

  it('gost dijeli sažetak i naslovnicu, bez javnog URL-a profila', () => {
    const tekst = tekstDijeljenjaKolekcije({
      razina: 'Prvi koraci',
      brojRijeci: 1,
      javniIgracId: null,
    });
    expect(tekst).toBe(['Kaladont — kolekcija', 'Prvi koraci · 1 riječ', 'https://kaladont.hr'].join('\n'));
    expect(tekst).not.toContain('/profil/javni/');
  });
});

describe('tekstDijeljenjaProfila', () => {
  it('registrirani dijele javni URL profila', () => {
    expect(
      tekstDijeljenjaProfila({
        nadimak: 'Ana',
        razina: 4,
        rang: 'Piskaralo',
        odigraneJavne: 3,
        javniIgracId: 'abc-123',
      }),
    ).toBe(
      ['Kaladont — profil igrača', 'Ana · LVL 4 · Piskaralo', 'https://kaladont.hr/profil/javni/abc-123'].join(
        '\n',
      ),
    );
  });

  it('gost dijeli sažetak i naslovnicu, bez javnog URL-a profila', () => {
    const tekst = tekstDijeljenjaProfila({
      nadimak: 'Gost',
      razina: 2,
      rang: 'Piskaralo',
      odigraneJavne: 1,
      javniIgracId: null,
    });
    expect(tekst).toBe(['Kaladont — igram kao gost', 'LVL 2 · 1 javna igra', 'https://kaladont.hr'].join('\n'));
    expect(tekst).not.toContain('/profil/javni/');
  });
});

describe('sigurnost share teksta', () => {
  it('nijedan kanonski tekst ne sadrži kod sobe ni partijaId', () => {
    const tekstovi = [
      tekstDijeljenjaPartije({
        kontekst: 'privatna',
        mod: 'cetiri_igraca',
        pobjeda: true,
        mjesto: 1,
        brojRijeci: 2,
        kaladont: false,
      }),
      tekstDijeljenjaLjestvice({
        mjesto: 1,
        nazivMetrike: 'Niz pobjeda',
        razdoblje: 'svih_vremena',
        format: 'Troboj',
      }),
      tekstDijeljenjaIzazovaUkupno({ zavrseno: 12, ukupno: 60 }),
      tekstDijeljenjaIzazovaPojedinacno({
        razina: 'Majstor',
        format: 'Četveroboj',
        varijanta: 'Završni izazov',
      }),
      tekstDijeljenjaProfila({
        nadimak: 'Gost',
        razina: 1,
        rang: 'Piskaralo',
        odigraneJavne: 0,
        javniIgracId: null,
      }),
      tekstDijeljenjaDostignuca({
        naziv: 'Iskusnjara',
        razina: 1,
        maksimalnaRazina: 5,
        javniIgracId: null,
      }),
      tekstDijeljenjaKolekcije({
        razina: 'Početnik',
        brojRijeci: 0,
        javniIgracId: null,
      }),
    ];
    for (const tekst of tekstovi) nemaOsjetljivihPodataka(tekst);
  });
});
