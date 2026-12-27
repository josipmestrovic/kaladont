import { describe, expect, it } from 'vitest';
import {
  istakniPozivnicuIzQueryja,
  jeKodPrivatneSobe,
  poveznicaPrivatneSobe,
  tekstPozivnicePrivatneSobe,
} from './pozivnica-sobe.js';
import { tekstDijeljenjaPartije } from './tekstovi.js';

describe('pozivnica privatne sobe', () => {
  it('slaže origin i kod sobe', () => {
    expect(poveznicaPrivatneSobe('https://staging.kaladont.hr/', 'ab23cd')).toBe(
      'https://staging.kaladont.hr/soba/AB23CD',
    );
    expect(tekstPozivnicePrivatneSobe('http://localhost:5173', 'AB23CD')).toContain(
      'http://localhost:5173/soba/AB23CD',
    );
  });

  it('prihvaća samo valjani kod', () => {
    expect(jeKodPrivatneSobe('AB23CD')).toBe(true);
    expect(jeKodPrivatneSobe('kreiraj')).toBe(false);
  });

  it('query pozovi=1 samo označava isticanje', () => {
    expect(istakniPozivnicuIzQueryja('1')).toBe(true);
    expect(istakniPozivnicuIzQueryja(null)).toBe(false);
  });

  it('dijeljenje rezultata i dalje ne šalje kod sobe', () => {
    const tekst = tekstDijeljenjaPartije({
      kontekst: 'privatna',
      mod: 'tri_igraca',
      pobjeda: true,
      mjesto: 1,
      brojRijeci: 4,
      kaladont: false,
    });
    expect(tekst).not.toContain('/soba/');
  });
});
