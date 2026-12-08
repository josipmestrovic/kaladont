import { describe, expect, it } from 'vitest';
import type { Eliminacija } from 'zajednicko';
import {
  kljucToastaPobjede,
  korakRedaCekanjaToasta,
  odluciPrikazEliminacija,
  procitajVidjeneToastoveNagrade,
  spojiPobjeduSRedomCekanja,
  zapamtiVidjeniToastNagrade,
  zakrpaNaknadnogKreditaEliminacije,
} from './odluka-toastova-nagrade.js';

function elim(dijelovi: Partial<Eliminacija> & Pick<Eliminacija, 'igracId' | 'plasman'>): Eliminacija {
  return {
    razlog: 'ne_znam',
    bodZa: null,
    slova: null,
    rijecUzrok: null,
    ...dijelovi,
  };
}

describe('odluciPrikazEliminacija', () => {
  const ana = {
    dogadajId: 'd1',
    igracId: 'bruno',
    plasman: 2,
    bodZa: 'ana',
    xp: 25,
  };

  it('prva snimka pamti kredit bez prikaza, pa reload ne ponavlja toast', () => {
    const prva = odluciPrikazEliminacija({
      jaSam: 'ana',
      eliminacije: [ana],
      vidjeno: new Set(),
      prvaSnimka: true,
    });
    expect(prva.retci).toEqual([]);
    expect(prva.kljucevi).toEqual(['elim-xp:d1']);

    const ponovo = odluciPrikazEliminacija({
      jaSam: 'ana',
      eliminacije: [ana],
      vidjeno: new Set(prva.kljucevi),
      prvaSnimka: false,
    });
    expect(ponovo.retci).toEqual([]);
    expect(ponovo.kljucevi).toEqual([]);
  });

  it('nakon prve snimke novi kredit napadača se prikazuje, tuđi i prazan ne', () => {
    const odluka = odluciPrikazEliminacija({
      jaSam: 'ana',
      eliminacije: [
        ana,
        { ...ana, dogadajId: 'd2', bodZa: 'bruno', xp: 25 },
        { ...ana, dogadajId: 'd3', bodZa: 'ana', xp: null },
      ],
      vidjeno: new Set(),
      prvaSnimka: false,
    });
    expect(odluka.kljucevi).toEqual(['elim-xp:d1']);
    expect(odluka.retci).toEqual([
      { vrsta: 'eliminacija', tekst: 'Bravo, izazvao si eliminaciju! +25 XP' },
    ]);
  });

  it('prva snimka ipak prikaže toast koji je čekao iza greške', () => {
    const odluka = odluciPrikazEliminacija({
      jaSam: 'ana',
      eliminacije: [ana, { ...ana, dogadajId: 'd4' }],
      vidjeno: new Set(),
      prvaSnimka: true,
      cekajuci: new Set(['elim-xp:d1']),
    });
    expect(odluka.kljucevi).toEqual(['elim-xp:d1', 'elim-xp:d4']);
    expect(odluka.retci).toEqual([
      { vrsta: 'eliminacija', tekst: 'Bravo, izazvao si eliminaciju! +25 XP' },
    ]);
  });
});

describe('zakrpaNaknadnogKreditaEliminacije', () => {
  it('preuzima bodZa i iskustvo sa snimke iste verzije', () => {
    const lokalna = elim({ igracId: 'bruno', plasman: 2, dogadajId: 'd1', bodZa: null });
    const svjeza = elim({
      igracId: 'bruno',
      plasman: 2,
      dogadajId: 'd1',
      bodZa: 'ana',
      iskustvo: { vrsta: 'eliminacije', naziv: 'Eliminacija', kolicina: 1, poStavci: 25, iskustvo: 25 },
    });
    expect(zakrpaNaknadnogKreditaEliminacije([lokalna], [svjeza])).toEqual([svjeza]);
  });

  it('ne dira eliminaciju koja već ima kredit ni onu bez novog XP-a', () => {
    const sKreditom = elim({ igracId: 'bruno', plasman: 2, dogadajId: 'd1', bodZa: 'ana' });
    const bezXp = elim({ igracId: 'ivan', plasman: 3, dogadajId: 'd2', bodZa: null });
    const snimkaBezXp = elim({ igracId: 'ivan', plasman: 3, dogadajId: 'd2', bodZa: 'ana', iskustvo: null });
    expect(zakrpaNaknadnogKreditaEliminacije([sKreditom, bezXp], [sKreditom, snimkaBezXp])).toBeNull();
  });
});

describe('korakRedaCekanjaToasta', () => {
  const red = {
    partijaId: 'p1',
    dogadajId: 'elim-xp:d1',
    sadrzaj: { retci: [{ vrsta: 'eliminacija' as const, tekst: 'Bravo, izazvao si eliminaciju! +25 XP' }] },
  };

  it('čeka dok je greška vidljiva, pa se prikaže kad nestane', () => {
    expect(korakRedaCekanjaToasta({
      red,
      partijaId: 'p1',
      partijaZavrsena: false,
      greskaVidljiva: true,
    })).toEqual({ red, prikazi: null });
    expect(korakRedaCekanjaToasta({
      red,
      partijaId: 'p1',
      partijaZavrsena: false,
      greskaVidljiva: false,
    })).toEqual({ red: null, prikazi: red });
  });

  it('završetak ili promjena partije brišu red bez toasta stare partije', () => {
    expect(korakRedaCekanjaToasta({
      red,
      partijaId: 'p1',
      partijaZavrsena: true,
      greskaVidljiva: false,
    })).toEqual({ red: null, prikazi: null });
    expect(korakRedaCekanjaToasta({
      red,
      partijaId: 'p2',
      partijaZavrsena: false,
      greskaVidljiva: false,
    })).toEqual({ red: null, prikazi: null });
  });

  it('pobjeda spoji čekanu eliminaciju i isprazni red', () => {
    const pobjeda = { retci: [{ vrsta: 'pobjeda' as const, tekst: 'Pobjeda! +50 XP' }] };
    expect(spojiPobjeduSRedomCekanja(red, 'p1', pobjeda).retci.map((redak) => redak.vrsta)).toEqual([
      'eliminacija',
      'pobjeda',
    ]);
    expect(spojiPobjeduSRedomCekanja(red, 'druga', pobjeda)).toEqual(pobjeda);
  });
});

describe('sessionStorage dedup', () => {
  it('pamti ključ pobjede pa ga sljedeće čitanje vidi', () => {
    const memorija = new Map<string, string>();
    const storage = {
      getItem: (kljuc: string) => memorija.get(kljuc) ?? null,
      setItem: (kljuc: string, vrijednost: string) => {
        memorija.set(kljuc, vrijednost);
      },
    };
    zapamtiVidjeniToastNagrade(storage, 'p1', kljucToastaPobjede('p1'));
    expect(procitajVidjeneToastoveNagrade(storage, 'p1').has('pobjeda:p1')).toBe(true);
    expect(procitajVidjeneToastoveNagrade(storage, 'p2').size).toBe(0);
  });
});
