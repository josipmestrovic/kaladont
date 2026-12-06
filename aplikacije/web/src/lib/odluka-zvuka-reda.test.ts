import { describe, expect, it } from 'vitest';
import { kljucZvukaReda, odlukaZvukaReda, type UlazZvukaReda } from './odluka-zvuka-reda.js';

const baza: UlazZvukaReda = {
  partijaId: 'p1',
  turnToken: 't1',
  mojIgracId: 'ja',
  naPotezuId: 'ja',
  prijelazBezPoteza: false,
  vecOdsvirano: false,
  samoTvojRed: false,
};

describe('odlukaZvukaReda', () => {
  it('pušta tvoj-red jednom na vlastitom potezu, uključujući prvi', () => {
    expect(odlukaZvukaReda(baza)).toBe('tvoj-red');
    expect(odlukaZvukaReda({ ...baza, vecOdsvirano: true })).toBeNull();
  });

  it('ne pušta tvoj-red za tuđi potez, prijelaz ni odbijenicu bez novog tokena', () => {
    expect(odlukaZvukaReda({ ...baza, naPotezuId: 'drugi' })).toBe('promjena-reda');
    expect(odlukaZvukaReda({ ...baza, naPotezuId: 'drugi', samoTvojRed: true })).toBeNull();
    expect(odlukaZvukaReda({ ...baza, prijelazBezPoteza: true })).toBeNull();
    expect(odlukaZvukaReda({ ...baza, naPotezuId: null })).toBeNull();
    expect(odlukaZvukaReda({ ...baza, turnToken: null })).toBeNull();
  });

  it('isti token druge partije nije isti potez', () => {
    expect(kljucZvukaReda('p1', 't1')).not.toBe(kljucZvukaReda('p2', 't1'));
    expect(kljucZvukaReda('p1', 't1')).toBe(kljucZvukaReda('p1', 't1'));
  });
});
