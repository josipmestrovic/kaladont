import { describe, expect, it } from 'vitest';
import { prosjekOcjena } from '../src/povratne-informacije/agregat.js';

describe('prosjek ocjena', () => {
  it('zaokružuje sredinu svih zvjezdica na jednu decimalu', () => {
    expect(prosjekOcjena(26, 6)).toBe(4.3);
    expect(prosjekOcjena(5, 1)).toBe(5);
    expect(prosjekOcjena(0, 0)).toBeNull();
  });
});
