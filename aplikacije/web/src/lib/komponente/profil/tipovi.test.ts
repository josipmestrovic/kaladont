import { describe, expect, it } from 'vitest';
import {
  hashZaStanje,
  pomakniTabProfila,
  stanjeIzHasha,
} from './tipovi.js';

describe('stanje profila iz hasha', () => {
  it('mapira nove i stare hashove Zbirke', () => {
    expect(stanjeIzHasha('#zbirka')).toEqual({ pogled: 'zbirka', detaljZbirke: 'kartice' });
    expect(stanjeIzHasha('#zbirka-dostignuca')).toEqual({ pogled: 'zbirka', detaljZbirke: 'dostignuca' });
    expect(stanjeIzHasha('#zbirka-kolekcija')).toEqual({ pogled: 'zbirka', detaljZbirke: 'kolekcija' });
    expect(stanjeIzHasha('#dostignuca')).toEqual({ pogled: 'zbirka', detaljZbirke: 'dostignuca' });
    expect(stanjeIzHasha('rijeci')).toEqual({ pogled: 'zbirka', detaljZbirke: 'kolekcija' });
  });

  it('zadržava Pregled i Aktivnost', () => {
    expect(stanjeIzHasha('#pregled')?.pogled).toBe('pregled');
    expect(stanjeIzHasha('#opcenito')?.pogled).toBe('pregled');
    expect(stanjeIzHasha('#statistika')?.pogled).toBe('pregled');
    expect(stanjeIzHasha('#povijest')).toEqual({ pogled: 'povijest', detaljZbirke: 'kartice' });
    expect(stanjeIzHasha('')).toBeNull();
    expect(stanjeIzHasha('#nepoznato')).toBeNull();
  });

  it('kanonski hash za stari ulaz je novi detalj, ali se pri čitanju ne prepisuje sam', () => {
    const izStarog = stanjeIzHasha('#dostignuca');
    expect(hashZaStanje(izStarog!)).toBe('#zbirka-dostignuca');
    expect(hashZaStanje({ pogled: 'zbirka', detaljZbirke: 'kartice' })).toBe('#zbirka');
    expect(hashZaStanje({ pogled: 'zbirka', detaljZbirke: 'kolekcija' })).toBe('#zbirka-kolekcija');
    expect(hashZaStanje({ pogled: 'pregled', detaljZbirke: 'kartice' })).toBe('#pregled');
  });
});

describe('tipkovnica tabova profila', () => {
  const tabovi = ['pregled', 'zbirka', 'povijest'] as const;

  it('strelica ide na susjedni tab i staje na kraju', () => {
    expect(pomakniTabProfila('pregled', 'ArrowRight', tabovi)).toBe('zbirka');
    expect(pomakniTabProfila('zbirka', 'ArrowLeft', tabovi)).toBe('pregled');
    expect(pomakniTabProfila('pregled', 'ArrowLeft', tabovi)).toBe('pregled');
    expect(pomakniTabProfila('povijest', 'ArrowRight', tabovi)).toBe('povijest');
  });

  it('Home i End biraju prvi i zadnji', () => {
    expect(pomakniTabProfila('zbirka', 'Home', tabovi)).toBe('pregled');
    expect(pomakniTabProfila('pregled', 'End', tabovi)).toBe('povijest');
    expect(pomakniTabProfila('zbirka', 'End', ['pregled', 'zbirka'])).toBe('zbirka');
  });
});
