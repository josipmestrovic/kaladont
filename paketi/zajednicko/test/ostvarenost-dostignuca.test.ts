import { describe, expect, it } from 'vitest';
import {
  formatirajOstvarenostPostotak,
  razinaZaGlobalnuOstvarenost,
  tekstOstvarenostiIgraca,
} from '../src/ostvarenost-dostignuca.js';

describe('ostvarenost dostignuća (#194.2)', () => {
  it('zaključano koristi prvu zvjezdicu, otključano trenutnu razinu', () => {
    expect(razinaZaGlobalnuOstvarenost(0)).toBe(1);
    expect(razinaZaGlobalnuOstvarenost(3)).toBe(3);
  });

  it('razlikuje nedostupno, 0 %, mali udio i uobičajeni postotak', () => {
    expect(formatirajOstvarenostPostotak(null)).toBeNull();
    expect(formatirajOstvarenostPostotak(0)).toBe('0 %');
    expect(formatirajOstvarenostPostotak(0.05)).toBe('< 0,1 %');
    expect(formatirajOstvarenostPostotak(12.4)).toBe('12,4 %');
    expect(tekstOstvarenostiIgraca(12.4)).toBe('Ostvarilo 12,4 % igrača');
    expect(tekstOstvarenostiIgraca(null)).toBeNull();
  });
});
