import { describe, expect, it } from 'vitest';
import {
  gostImaLokalniTragMisija,
  izracunajAktivneMisijeIzGostPohrane,
} from './naslovnica-gost-misije.js';
import type { GostMisijePohranaV1 } from './misije-gost-pohrana.js';

function pohrana(dodjele: GostMisijePohranaV1['dodjele']): GostMisijePohranaV1 {
  return {
    verzija: 1,
    igracId: 'gost-1',
    dnevniDatumIso: '2026-12-26',
    tjedniPocetakIso: '2026-12-21T23:00:00.000Z',
    azuriranoU: '2026-12-26T12:00:00.000Z',
    obradjeniIzvori: ['javna:p1'],
    dodjele,
  };
}

describe('gost misije na naslovnici', () => {
  it('broji samo nedovršene lokalne dodjele istog igrača', () => {
    const sazetak = izracunajAktivneMisijeIzGostPohrane(
      pohrana({
        d1: {
          predlozakId: 'D01',
          vrsta: 'dnevna',
          napredak: 1,
          cilj: 2,
          podstanje: {},
          dovrsenaLokalno: false,
        },
        t1: {
          predlozakId: 'T01',
          vrsta: 'tjedna',
          napredak: 3,
          cilj: 3,
          podstanje: {},
          dovrsenaLokalno: true,
        },
      }),
      'gost-1',
    );
    expect(sazetak).toEqual({ dnevneAktivne: 1, tjedneAktivne: 0, ukupnoAktivnih: 1 });
  });

  it('ne miješa tuđu pohranu', () => {
    expect(izracunajAktivneMisijeIzGostPohrane(pohrana({}), 'drugi')).toBeNull();
    expect(gostImaLokalniTragMisija(pohrana({}), 'gost-1')).toBe(true);
  });
});
