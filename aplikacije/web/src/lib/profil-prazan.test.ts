import { describe, expect, it } from 'vitest';
import type { DnkProfil } from 'zajednicko';
import type { Dostignuce, JavniDioProfila } from '$lib/komponente/profil/tipovi.js';
import {
  brojJavnihPartijaProfila,
  imaStvarniNapredak,
  koraciStoDalje,
  odaberiIstaknutaDostignuca,
  prikaziNapredakIzazovaNaPregledu,
  prikaziPrazanPregled,
  prikaziShareProfila,
  prikaziStoDalje,
  razinaCtaGostaNaProfilu,
  tekstDnkOtkljucavanja,
  tekstPreostalihJavnihIgara,
  treningKorakGotov,
} from './profil-prazan.js';

function dnk(odigrano: number): JavniDioProfila['dnk'] {
  const profil: DnkProfil = {
    otkljucan: odigrano >= 10,
    odigrano,
    preostaloDoOtkljucavanja: Math.max(0, 10 - odigrano),
    osi: [],
  };
  return {
    ...profil,
    metrike: {
      eliminacijePoPartiji: 0,
      nizPrihvacenihRijeci: 0,
      prosjekPrihvacenogPotezaMs: 0,
      dugeRijeciPoPartiji: 0,
      rijetkeRijeciPoPartiji: 0,
    },
  };
}

function dostignuce(djelomicno: Partial<Dostignuce> & Pick<Dostignuce, 'id'>): Dostignuce {
  return {
    naziv: djelomicno.naziv ?? djelomicno.id,
    opis: '',
    kategorija: 'igra',
    pragovi: [1],
    vrijediUPrivatnoj: false,
    brojac: 'treningPobjede',
    razina: 0,
    vrijednost: 0,
    sljedeciPrag: 1,
    ...djelomicno,
  };
}

function profil(izmjene: Partial<JavniDioProfila> = {}): JavniDioProfila {
  return {
    igracId: 'igrac-1',
    nadimak: 'Ana',
    avatarId: 1,
    avatarConfig: null,
    odigrane: 0,
    pobjede: 0,
    eliminacijeUkupno: 0,
    bodoviUkupno: 0,
    prosjekBodova: 0,
    rang: 'Piskaralo',
    odigrane1v1: 0,
    pobjede1v1: 0,
    eliminacije1v1: 0,
    bodovi1v1: 0,
    prosjekBodova1v1: 0,
    rang1v1: 'Piskaralo',
    odigraneJavne: 0,
    dnk: dnk(0),
    forma: {
      cetiriIgraca: {
        status: 'nema_podataka',
        naziv: null,
        razina: null,
        vrijednost: null,
        brojPobjeda: 0,
        brojPartija: 0,
        trend: null,
        rezultati: [],
        trenutniNiz: 0,
        najboljiNiz: 0,
        razinaVatre: 0,
        sljedeciBonusPostotak: 0,
      },
      dvaIgraca: {
        status: 'nema_podataka',
        naziv: null,
        razina: null,
        vrijednost: null,
        brojPobjeda: 0,
        brojPartija: 0,
        trend: null,
        rezultati: [],
        trenutniNiz: 0,
        najboljiNiz: 0,
        razinaVatre: 0,
        sljedeciBonusPostotak: 0,
      },
    },
    prosjecnaOcjenaIgre: null,
    iskustvo: { razina: 1, ukupno: 0, uRazini: 0, doIduce: 100 },
    stilIgre: 'neodređen',
    statistikaRijeci: null,
    ciljeviRijeci: { rijetke: { ukupno: 0 }, duge: { ukupno: 0 } },
    dostignuca: {
      ukupnoZvjezdica: 0,
      maksimalnoZvjezdica: 10,
      ukupnoOtkljucanih: 0,
      dostignuca: [dostignuce({ id: 'zagrijan' })],
    },
    osobniRekordi: {
      najboljiNizPobjeda: 0,
      nizPrihvacenihRijeci: 0,
      najduzaRijec: null,
      najduzaRijecGrafemi: 0,
      najbrziPrihvaceniPotezMs: null,
    },
    napredakIzazova: {
      trenutniLevel: 1,
      zavrseniIzazovi: 0,
      zvjezdice: 0,
      napredakDoSljedeceg: { zavrseno: 0, ukupno: 15 },
    },
    ...izmjene,
  };
}

describe('prazan profil i napredak', () => {
  it('novi igrač bez javnih igara i bez napretka vidi prazan pregled', () => {
    const p = profil();
    expect(brojJavnihPartijaProfila(p)).toBe(0);
    expect(prikaziPrazanPregled(p)).toBe(true);
    expect(imaStvarniNapredak(p)).toBe(false);
  });

  it('trening XP bez javnih igara nije čisti prazan napredak', () => {
    const p = profil({ iskustvo: { razina: 1, ukupno: 12, uRazini: 12, doIduce: 100 } });
    expect(prikaziPrazanPregled(p)).toBe(true);
    expect(imaStvarniNapredak(p)).toBe(true);
  });

  it('jedna javna igra gasi prazan pregled', () => {
    const p = profil({ odigraneJavne: 1, dnk: dnk(1) });
    expect(prikaziPrazanPregled(p)).toBe(false);
    expect(imaStvarniNapredak(p)).toBe(true);
  });

  it('prazan pregled i dalje pokazuje završene izazove', () => {
    expect(prikaziNapredakIzazovaNaPregledu(profil())).toBe(false);
    expect(
      prikaziNapredakIzazovaNaPregledu(
        profil({
          napredakIzazova: {
            trenutniLevel: 1,
            zavrseniIzazovi: 2,
            zvjezdice: 0,
            napredakDoSljedeceg: { zavrseno: 2, ukupno: 15 },
          },
        }),
      ),
    ).toBe(true);
    expect(prikaziNapredakIzazovaNaPregledu(profil({ odigraneJavne: 1, dnk: dnk(1) }))).toBe(true);
  });
});

describe('gost CTA na profilu', () => {
  it('bez napretka nema bannera', () => {
    expect(razinaCtaGostaNaProfilu({ jeGost: true, profil: profil() })).toBe('nema');
  });

  it('trening XP ili 1–5 javnih daje blagi CTA', () => {
    expect(
      razinaCtaGostaNaProfilu({
        jeGost: true,
        profil: profil({ iskustvo: { razina: 1, ukupno: 8, uRazini: 8, doIduce: 100 } }),
      }),
    ).toBe('blagi');
    expect(
      razinaCtaGostaNaProfilu({
        jeGost: true,
        profil: profil({ odigraneJavne: 5, dnk: dnk(5) }),
      }),
    ).toBe('blagi');
  });

  it('od 6 javnih daje jaki CTA; registrirani nema gost CTA', () => {
    expect(
      razinaCtaGostaNaProfilu({
        jeGost: true,
        profil: profil({ odigraneJavne: 6, dnk: dnk(6) }),
      }),
    ).toBe('jaki');
    expect(razinaCtaGostaNaProfilu({ jeGost: false, profil: profil({ odigraneJavne: 8, dnk: dnk(8) }) })).toBe(
      'nema',
    );
  });
});

describe('share i Što dalje', () => {
  it('gost bez napretka ne dijeli profil; registrirani i javni dijele', () => {
    expect(prikaziShareProfila({ nacin: 'vlastiti', jeGost: true, profil: profil() })).toBe(false);
    expect(
      prikaziShareProfila({
        nacin: 'vlastiti',
        jeGost: true,
        profil: profil({ iskustvo: { razina: 2, ukupno: 40, uRazini: 40, doIduce: 150 } }),
      }),
    ).toBe(true);
    expect(prikaziShareProfila({ nacin: 'vlastiti', jeGost: false, profil: profil() })).toBe(true);
    expect(prikaziShareProfila({ nacin: 'javni', jeGost: false, profil: profil() })).toBe(true);
  });

  it('gostov trening korak ovisi o lokalnom flagu, registrirani o Zagrijanom', () => {
    expect(treningKorakGotov({ jeGost: true, zagrijanRazina: 0, treningZavrsenLokalno: false })).toBe(
      false,
    );
    expect(treningKorakGotov({ jeGost: true, zagrijanRazina: 0, treningZavrsenLokalno: true })).toBe(
      true,
    );
    expect(treningKorakGotov({ jeGost: false, zagrijanRazina: 0, treningZavrsenLokalno: true })).toBe(
      false,
    );
    expect(treningKorakGotov({ jeGost: false, zagrijanRazina: 1, treningZavrsenLokalno: false })).toBe(
      true,
    );
  });

  it('Što dalje ostaje dok nema 10 javnih ili nisu sva tri koraka gotova', () => {
    const prazan = profil();
    expect(
      prikaziStoDalje({
        vlasnik: true,
        profil: prazan,
        jeGost: true,
        treningZavrsenLokalno: false,
      }),
    ).toBe(true);
    expect(
      prikaziStoDalje({
        vlasnik: false,
        profil: prazan,
        jeGost: false,
        treningZavrsenLokalno: false,
      }),
    ).toBe(false);

    const veteran = profil({
      odigraneJavne: 10,
      dnk: dnk(10),
      napredakIzazova: {
        trenutniLevel: 1,
        zavrseniIzazovi: 1,
        zvjezdice: 0,
        napredakDoSljedeceg: { zavrseno: 0, ukupno: 15 },
      },
      dostignuca: {
        ukupnoZvjezdica: 1,
        maksimalnoZvjezdica: 10,
        ukupnoOtkljucanih: 1,
        dostignuca: [dostignuce({ id: 'zagrijan', razina: 1, vrijednost: 1, sljedeciPrag: 5 })],
      },
    });
    expect(
      prikaziStoDalje({
        vlasnik: true,
        profil: veteran,
        jeGost: false,
        treningZavrsenLokalno: false,
      }),
    ).toBe(false);
  });

  it('koraci prate javne igre, izazove i trening', () => {
    const koraci = koraciStoDalje({
      profil: profil({
        odigraneJavne: 1,
        dnk: dnk(1),
        napredakIzazova: {
          trenutniLevel: 1,
          zavrseniIzazovi: 2,
          zvjezdice: 0,
          napredakDoSljedeceg: null,
        },
      }),
      jeGost: true,
      treningZavrsenLokalno: true,
    });
    expect(koraci.map((k) => k.gotovo)).toEqual([true, true, true]);
    expect(koraci[0]?.href).toBe('/?igraj=1');
  });
});

describe('highlight dostignuća i DNK tekst', () => {
  it('uzima najviše 3 otključana, nova prva', () => {
    const popis = [
      dostignuce({ id: 'a', razina: 1, novo: false }),
      dostignuce({ id: 'b', razina: 0 }),
      dostignuce({ id: 'c', razina: 2, novo: true }),
      dostignuce({ id: 'd', razina: 1, novo: false }),
      dostignuce({ id: 'e', razina: 1, novo: true }),
    ];
    expect(odaberiIstaknutaDostignuca(popis).map((d) => d.id)).toEqual(['c', 'e', 'a']);
    expect(odaberiIstaknutaDostignuca([])).toEqual([]);
  });

  it('DNK copy koristi kanonski prag i hrvatsku deklinaciju', () => {
    expect(tekstDnkOtkljucavanja()).toBe('Odigraj 10 javnih igara da otključaš Kaladont DNK');
    expect(tekstPreostalihJavnihIgara(1)).toBe('Još 1 igra do otključavanja.');
    expect(tekstPreostalihJavnihIgara(3)).toBe('Još 3 igre do otključavanja.');
    expect(tekstPreostalihJavnihIgara(8)).toBe('Još 8 igara do otključavanja.');
  });
});
