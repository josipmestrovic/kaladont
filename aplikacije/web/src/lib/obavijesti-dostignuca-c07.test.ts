import { describe, expect, it } from 'vitest';
import type { ObavijestOtkljucanogDostignuca } from 'zajednicko';
import {
  odbaciRedDostignucaBezAck,
  odlukaUbacajaDostignuca,
} from './obavijesti-dostignuca-c07.js';

const obavijest = (id: string): ObavijestOtkljucanogDostignuca => ({
  id,
  dostignuceId: `d-${id}`,
  naziv: id,
  novaRazina: 1,
  maksimalnaRazina: 1,
  izvor: null,
});

describe('odlukaUbacajaDostignuca C07', () => {
  it('tijekom potiskivanja bilježi poznati bez reda/prikaza', () => {
    const odluka = odlukaUbacajaDostignuca({
      nove: [obavijest('a')],
      poznati: new Set(),
      potiskivanje: true,
      cekamoPotvrduNaPartiji: false,
    });
    expect(odluka).toEqual({ vrsta: 'potisni', poznatiIds: ['a'] });
  });

  it('hold na /partija prije flaga — u red bez prikaza', () => {
    const odluka = odlukaUbacajaDostignuca({
      nove: [obavijest('b')],
      poznati: new Set(),
      potiskivanje: false,
      cekamoPotvrduNaPartiji: true,
    });
    expect(odluka.vrsta).toBe('hold');
    if (odluka.vrsta === 'hold') expect(odluka.svjeze.map((s) => s.id)).toEqual(['b']);
  });

  it('preskače već poznati ID (nema sesijskog replaya)', () => {
    expect(
      odlukaUbacajaDostignuca({
        nove: [obavijest('a')],
        poznati: new Set(['a']),
        potiskivanje: false,
        cekamoPotvrduNaPartiji: false,
      }),
    ).toEqual({ vrsta: 'preskoci' });
  });

  it('inače ide na prikaz', () => {
    const odluka = odlukaUbacajaDostignuca({
      nove: [obavijest('c')],
      poznati: new Set(),
      potiskivanje: false,
      cekamoPotvrduNaPartiji: false,
    });
    expect(odluka.vrsta).toBe('prikazi');
  });
});

describe('odbaciRedDostignucaBezAck', () => {
  it('prazni red u poznati; opcionalno uklanja vidljive popupove', () => {
    const prikazana = obavijest('vidljiva');
    const uRedu = obavijest('ceka');
    const bezVidljivih = odbaciRedDostignucaBezAck({
      poznati: new Set(['vidljiva']),
      red: [uRedu],
      stavke: [prikazana],
    });
    expect(bezVidljivih.red).toEqual([]);
    expect(bezVidljivih.stavke).toEqual([prikazana]);

    const sVidljivima = odbaciRedDostignucaBezAck(
      {
        poznati: new Set(['vidljiva']),
        red: [uRedu],
        stavke: [prikazana],
      },
      { ukloniVidljive: true },
    );
    expect(sVidljivima.stavke).toEqual([]);
    expect(sVidljivima.poznati.has('ceka')).toBe(true);
    expect(sVidljivima.poznati.has('vidljiva')).toBe(true);
  });
});
