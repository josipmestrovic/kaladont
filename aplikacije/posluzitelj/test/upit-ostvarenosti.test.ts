import { describe, expect, it } from 'vitest';
import { rastaviUpitOstvarenosti, sloziStavkeOstvarenosti } from '../src/dostignuca/upit-ostvarenosti.js';

describe('rastaviUpitOstvarenosti', () => {
  it('čita razinu novog dostignuća i preskače smeće', () => {
    expect(rastaviUpitOstvarenosti('iskusnjara:3,zagrijan:1,lose,iskusnjara:0,iskusnjara:3')).toEqual([
      { id: 'iskusnjara', razina: 3 },
      { id: 'zagrijan', razina: 1 },
    ]);
    expect(rastaviUpitOstvarenosti(undefined)).toEqual([]);
  });

  it('staje na 24 stavke', () => {
    const upit = Array.from({ length: 30 }, (_, i) => `stavka${i}:1`).join(',');
    expect(rastaviUpitOstvarenosti(upit)).toHaveLength(24);
  });
});

describe('sloziStavkeOstvarenosti', () => {
  it('bez snimke ne daje postotak, a nova razina bira taj postotak', () => {
    expect(sloziStavkeOstvarenosti('zagrijan:2,lose', null)).toEqual([
      { id: 'zagrijan', razina: 2, postotak: null },
    ]);
    expect(sloziStavkeOstvarenosti('zagrijan:2', (id, razina) => (id === 'zagrijan' && razina === 2 ? 10 : null))).toEqual([
      { id: 'zagrijan', razina: 2, postotak: 10 },
    ]);
  });
});
