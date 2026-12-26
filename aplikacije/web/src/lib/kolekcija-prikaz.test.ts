import { describe, expect, it } from 'vitest';
import type { KolekcijaSazetak } from './komponente/kolekcija-sazetak.js';
import {
  ariaTekstNapretkaKolekcije,
  jePraznaKolekcija,
  nazivVrsteKolekcije,
  oznakaRijetkosti,
  postotakNapretkaKolekcije,
  prikaziGostRegistracijuKolekcije,
  sastaviUpitStavkiKolekcije,
  tekstCiljaLegende,
  tekstJosRijeci,
} from './kolekcija-prikaz.js';

function sazetak(ukupno: number, sljedeciPrag: number | null, sljedeciNaziv: string | null): KolekcijaSazetak {
  return {
    ukupnoOtkljucano: ukupno,
    ukupnoDostupno: 50_000,
    kolekcionarskaRazina: {
      naziv: sljedeciPrag === null ? 'Legenda rječnika' : 'Kolekcionar',
      sljedeciNaziv,
      sljedeciPrag,
      doSljedece: sljedeciPrag === null ? null : sljedeciPrag - ukupno,
    },
    kategorije: [],
  };
}

describe('kolekcija-prikaz', () => {
  it('usklađuje postotak trake s pragom sljedeće razine', () => {
    expect(postotakNapretkaKolekcije(sazetak(250, 500, 'Veliki kolekcionar'))).toBe(50);
    expect(postotakNapretkaKolekcije(sazetak(10_000, null, null))).toBe(100);
  });

  it('slaže hrvatske deklinacije u aria-valuetext', () => {
    expect(ariaTekstNapretkaKolekcije(sazetak(1, 10, 'Prvi koraci'))).toBe(
      '1 od 10 riječi, razina Kolekcionar, još 9 riječi do Prvi koraci',
    );
    expect(ariaTekstNapretkaKolekcije(sazetak(21, 25, 'Sakupljač'))).toContain('još 4 riječi');
    expect(ariaTekstNapretkaKolekcije(sazetak(10_000, null, null))).toContain('najviša razina dosegnuta');
  });

  it('opisuje cilj Legenda rječnika i praznu kolekciju', () => {
    expect(tekstCiljaLegende(0)).toContain('Još 10.000 riječi');
    expect(tekstCiljaLegende(10_000)).toContain('dosegnut');
    expect(tekstJosRijeci(1)).toBe('Još 1 riječ');
    expect(jePraznaKolekcija(0)).toBe(true);
    expect(jePraznaKolekcija(3)).toBe(false);
  });

  it('prikazuje registraciju gosta samo uz napredak ili riječi', () => {
    expect(prikaziGostRegistracijuKolekcije(true, false, 0)).toBe(false);
    expect(prikaziGostRegistracijuKolekcije(true, false, 2)).toBe(true);
    expect(prikaziGostRegistracijuKolekcije(false, true, 2)).toBe(false);
  });

  it('gradi query stavki i oznake rijetkosti', () => {
    expect(
      sastaviUpitStavkiKolekcije({
        kategorija: 'imenica',
        rijetkost: 'jako_rijetka',
        duljina: 'duga',
        q: '  stol  ',
        sort: 'abecedno',
        cursor: 'abc',
      }),
    ).toBe('kategorija=imenica&rijetkost=jako_rijetka&duljina=duga&q=stol&sort=abecedno&limit=40&cursor=abc');
    expect(oznakaRijetkosti('jako_rijetka')).toBe('Jako rijetka');
    expect(oznakaRijetkosti(null)).toBeNull();
    expect(nazivVrsteKolekcije('vlastito_ime')).toBe('Vlastito ime');
    expect(nazivVrsteKolekcije('imenica')).toBe('Imenice');
  });
});
