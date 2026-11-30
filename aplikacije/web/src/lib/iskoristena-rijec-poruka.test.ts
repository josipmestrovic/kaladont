import { describe, expect, it } from 'vitest';
import { PORUKE } from 'zajednicko';
import {
  izvuciIskoristeniOblikIzPoruke,
  krajPorukeIskoristenogOblika,
  uvodPorukeIskoristenogOblika,
} from './iskoristena-rijec-poruka.js';

describe('izvuciIskoristeniOblikIzPoruke (#203 / RS-28)', () => {
  it('izvlači oblik iz serverske poruke', () => {
    expect(izvuciIskoristeniOblikIzPoruke(PORUKE.rijecIskoristenaOblik('dobar'))).toBe('dobar');
    expect(izvuciIskoristeniOblikIzPoruke(PORUKE.rijecIskoristenaOblik('ane'))).toBe('ane');
  });

  it('za točnu ponovnu riječ vraća null', () => {
    expect(izvuciIskoristeniOblikIzPoruke(PORUKE.rijecIskoristena)).toBeNull();
    expect(izvuciIskoristeniOblikIzPoruke('Ta riječ je već bila.')).toBeNull();
  });

  it('uvod i kraj slažu se s PORUKE predloškom', () => {
    const poruka = PORUKE.rijecIskoristenaOblik('x');
    expect(poruka.startsWith(uvodPorukeIskoristenogOblika)).toBe(true);
    expect(poruka.endsWith(krajPorukeIskoristenogOblika)).toBe(true);
  });
});
