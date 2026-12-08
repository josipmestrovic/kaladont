import { describe, expect, it } from 'vitest';
import { izracunajOdrezano, type RectViewporta, type VidljiviOkvir } from './dijagnostika-mobilni-viewport.js';

const vidljivo: VidljiviOkvir = { top: 80, bottom: 800, left: 0, right: 400 };
const red: RectViewporta = { x: 16, y: 720, w: 360, h: 48 };

describe('izracunajOdrezano', () => {
  it('nije odrezano kad je dno unutar visual viewporta i sredina pogađa red', () => {
    expect(izracunajOdrezano({
      akcija: red,
      vidljivo,
      elementUSrediniJeAkcija: true,
    })).toBe(false);
  });

  it('jest odrezano kad dno reda padne ispod vidljivog dna', () => {
    expect(izracunajOdrezano({
      akcija: { ...red, y: 770 },
      vidljivo,
      elementUSrediniJeAkcija: true,
    })).toBe(true);
  });

  it('jest odrezano kad elementFromPoint ne vrati red ni dijete', () => {
    expect(izracunajOdrezano({
      akcija: red,
      vidljivo,
      elementUSrediniJeAkcija: false,
    })).toBe(true);
  });

  it('jest odrezano kad red nije u DOM-u', () => {
    expect(izracunajOdrezano({
      akcija: null,
      vidljivo,
      elementUSrediniJeAkcija: null,
    })).toBe(true);
  });
});
