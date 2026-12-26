import { describe, expect, it } from 'vitest';
import {
  XP_DNEVNI_CILJ_TRENINGA,
  treningKvalificiraZaDnevniCilj,
} from '../src/dnevni-cilj-treninga.js';

describe('Dnevni cilj treninga', () => {
  it('nagrada je 50 XP', () => {
    expect(XP_DNEVNI_CILJ_TRENINGA).toBe(50);
  });

  it('prirodni kraj broji, izlazak ne broji', () => {
    expect(treningKvalificiraZaDnevniCilj(null)).toBe(true);
    expect(treningKvalificiraZaDnevniCilj(undefined)).toBe(true);
    expect(treningKvalificiraZaDnevniCilj('ne_znam')).toBe(true);
    expect(treningKvalificiraZaDnevniCilj('pobjednik')).toBe(true);
    expect(treningKvalificiraZaDnevniCilj('prekid')).toBe(false);
  });
});
