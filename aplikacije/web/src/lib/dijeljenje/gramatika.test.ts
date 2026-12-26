import { describe, expect, it } from 'vitest';
import { oblikIzazova, oblikPobjeda, oblikRijeci } from './gramatika.js';

const BROJEVI = [0, 1, 2, 3, 4, 5, 11, 12, 21, 22] as const;

describe('oblikRijeci', () => {
  it('deklinira 1 / ostalo uz iznimke 11–14 i 21/22', () => {
    expect(oblikRijeci(1)).toBe('riječ');
    expect(oblikRijeci(21)).toBe('riječ');
    for (const n of BROJEVI.filter((broj) => broj !== 1 && broj !== 21)) {
      expect(oblikRijeci(n)).toBe('riječi');
    }
  });
});

describe('oblikIzazova', () => {
  it('deklinira 1 / ostalo uz iznimke 11–14 i 21/22', () => {
    expect(oblikIzazova(1)).toBe('izazov');
    expect(oblikIzazova(21)).toBe('izazov');
    for (const n of BROJEVI.filter((broj) => broj !== 1 && broj !== 21)) {
      expect(oblikIzazova(n)).toBe('izazova');
    }
  });
});

describe('oblikPobjeda', () => {
  it('deklinira 1 / 2–4 / 5+ uz iznimke 11–14 i 21/22', () => {
    expect(oblikPobjeda(1)).toBe('pobjeda');
    expect(oblikPobjeda(21)).toBe('pobjeda');
    expect(oblikPobjeda(2)).toBe('pobjede');
    expect(oblikPobjeda(3)).toBe('pobjede');
    expect(oblikPobjeda(4)).toBe('pobjede');
    expect(oblikPobjeda(22)).toBe('pobjede');
    expect(oblikPobjeda(5)).toBe('pobjeda');
    expect(oblikPobjeda(11)).toBe('pobjeda');
    expect(oblikPobjeda(12)).toBe('pobjeda');
    expect(oblikPobjeda(0)).toBe('pobjeda');
  });
});
