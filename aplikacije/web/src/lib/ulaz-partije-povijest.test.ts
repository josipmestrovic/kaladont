import { afterEach, describe, expect, it } from 'vitest';
import {
  jeUlazPartijePopstate,
  oznaciUlazPartijePopstate,
  potrosiUlazPartijePopstate,
  resetirajUlazPartijePopstateZaTestove,
} from './ulaz-partije-povijest.js';

afterEach(() => {
  resetirajUlazPartijePopstateZaTestove();
});

describe('ulaz partije povijest (#208 D)', () => {
  it('bilježi i jednokratno troši popstate ulazak', () => {
    expect(jeUlazPartijePopstate('p1')).toBe(false);
    oznaciUlazPartijePopstate('p1');
    expect(jeUlazPartijePopstate('p1')).toBe(true);
    expect(jeUlazPartijePopstate('p2')).toBe(false);
    expect(potrosiUlazPartijePopstate('p1')).toBe(true);
    expect(jeUlazPartijePopstate('p1')).toBe(false);
    expect(potrosiUlazPartijePopstate('p1')).toBe(false);
  });
});
