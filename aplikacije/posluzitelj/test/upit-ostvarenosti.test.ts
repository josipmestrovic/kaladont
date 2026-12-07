import { describe, expect, it } from 'vitest';
import { rastaviUpitOstvarenosti } from '../src/dostignuca/upit-ostvarenosti.js';

describe('rastaviUpitOstvarenosti', () => {
  it('čita razinu novog dostignuća i preskače smeće', () => {
    expect(rastaviUpitOstvarenosti('iskusnjara:3,zagrijan:1,lose,iskusnjara:0,iskusnjara:3')).toEqual([
      { id: 'iskusnjara', razina: 3 },
      { id: 'zagrijan', razina: 1 },
    ]);
    expect(rastaviUpitOstvarenosti(undefined)).toEqual([]);
  });
});
