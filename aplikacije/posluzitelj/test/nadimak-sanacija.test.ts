import { describe, expect, it } from 'vitest';
import { kanonizirajNadimak } from 'zajednicko';
import {
  izracunajSanacijuDuplikataNadimaka,
  kanonskiRezerviraniBotNadimci,
  sastaviNadimakSaSufiksom,
  usporediStarostRacuna,
  type RacunZaSanacijuNadimka,
} from '../src/racuni/nadimak-sanacija.js';

function racun(
  id: string,
  nadimak: string,
  registriranAt: string | null,
  stvoren: string,
): RacunZaSanacijuNadimka {
  return {
    id,
    nadimak,
    registriranAt: registriranAt ? new Date(registriranAt) : null,
    stvoren: new Date(stvoren),
  };
}

describe('sastaviNadimakSaSufiksom', () => {
  it('skraćuje osnovu samo koliko treba za max 12 znakova', () => {
    expect(sastaviNadimakSaSufiksom('fasdfsdfsdfs', 1)).toBe('fasdfsdfsd_1');
    expect(sastaviNadimakSaSufiksom('fasdfsdfsdfs', 10)).toBe('fasdfsdfs_10');
    expect(sastaviNadimakSaSufiksom('Ana', 1)).toBe('Ana_1');
  });
});

describe('izracunajSanacijuDuplikataNadimaka', () => {
  it('dva i više duplikata: najstariji zadržava, ostali _1/_2', () => {
    const promjene = izracunajSanacijuDuplikataNadimaka([
      racun('c', 'Marko', '2026-03-01T00:00:00Z', '2026-03-01T00:00:00Z'),
      racun('a', 'Marko', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z'),
      racun('b', 'Marko', '2026-02-01T00:00:00Z', '2026-02-01T00:00:00Z'),
    ]);
    expect(promjene).toEqual([
      { id: 'b', stariNadimak: 'Marko', noviNadimak: 'Marko_1' },
      { id: 'c', stariNadimak: 'Marko', noviNadimak: 'Marko_2' },
    ]);
  });

  it('različita velika i mala slova ulaze u istu kanonsku grupu; čuva case osnove', () => {
    const promjene = izracunajSanacijuDuplikataNadimaka([
      racun('1', 'Čedo', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z'),
      racun('2', 'čedo', '2026-02-01T00:00:00Z', '2026-02-01T00:00:00Z'),
    ]);
    expect(promjene).toEqual([
      { id: '2', stariNadimak: 'čedo', noviNadimak: 'čedo_1' },
    ]);
    expect(kanonizirajNadimak('Čedo')).toBe(kanonizirajNadimak('čedo'));
  });

  it('hrvatske dijakritike: Čedo ≠ Cedo', () => {
    const promjene = izracunajSanacijuDuplikataNadimaka([
      racun('1', 'Čedo', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z'),
      racun('2', 'Cedo', '2026-01-01T00:00:00Z', '2026-01-02T00:00:00Z'),
    ]);
    expect(promjene).toEqual([]);
  });

  it('preskače već zauzete sufikse', () => {
    const promjene = izracunajSanacijuDuplikataNadimaka(
      [
        racun('1', 'Iva', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z'),
        racun('2', 'Iva', '2026-02-01T00:00:00Z', '2026-02-01T00:00:00Z'),
        racun('3', 'Iva_1', '2026-03-01T00:00:00Z', '2026-03-01T00:00:00Z'),
      ],
    );
    expect(promjene).toEqual([
      { id: '2', stariNadimak: 'Iva', noviNadimak: 'Iva_2' },
    ]);
  });

  it('poštuje rezervirane bot nadimke pri dodjeli sufiksa', () => {
    const rezervirani = kanonskiRezerviraniBotNadimci();
    // Simuliraj osnovu koja bi dala BOTINA_1 već zauzet katalogom — koristi vanjski zauzet.
    const promjene = izracunajSanacijuDuplikataNadimaka(
      [
        racun('1', 'Test', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z'),
        racun('2', 'Test', '2026-02-01T00:00:00Z', '2026-02-01T00:00:00Z'),
      ],
      new Set([...rezervirani, kanonizirajNadimak('Test_1')]),
    );
    expect(promjene).toEqual([
      { id: '2', stariNadimak: 'Test', noviNadimak: 'Test_2' },
    ]);
  });

  it('deterministički bira najstarijeg po coalesce(registriranAt, stvoren), zatim stvoren, zatim id', () => {
    const starijiBezRegistracije = racun('aaa', 'Nick', null, '2026-01-01T00:00:00Z');
    const novijiSRegistracijom = racun('bbb', 'Nick', '2026-06-01T00:00:00Z', '2026-06-01T00:00:00Z');
    expect(usporediStarostRacuna(starijiBezRegistracije, novijiSRegistracijom)).toBeLessThan(0);

    const promjene = izracunajSanacijuDuplikataNadimaka([
      novijiSRegistracijom,
      starijiBezRegistracije,
    ]);
    expect(promjene).toEqual([
      { id: 'bbb', stariNadimak: 'Nick', noviNadimak: 'Nick_1' },
    ]);
  });

  it('ponovljeno izvršavanje bez dodatnih preimenovanja kad nema duplikata', () => {
    const nakonSanacije = [
      racun('1', 'Marko', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z'),
      racun('2', 'Marko_1', '2026-02-01T00:00:00Z', '2026-02-01T00:00:00Z'),
    ];
    expect(izracunajSanacijuDuplikataNadimaka(nakonSanacije)).toEqual([]);
  });

  it('ne mijenja račune bez konflikta', () => {
    const promjene = izracunajSanacijuDuplikataNadimaka([
      racun('1', 'Ana', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z'),
      racun('2', 'Bruno', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z'),
      racun('3', 'Cvita', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z'),
    ]);
    expect(promjene).toEqual([]);
  });
});
