import { describe, expect, it } from 'vitest';
import {
  DOPUSTENA_SLOVA_RIJECI_SQL,
  jeDopustenOblikRijeci,
  jeValjanaRijecObjasnjenja,
  MAKSIMALNA_DULJINA_OBJASNJENJA_RIJECI,
  normalizirajObjasnjenjeRijeci,
  normalizirajRijecObjasnjenja,
} from '../src/index.js';

describe('objašnjenja riječi', () => {
  it('CHECK SQL regex ostaje isti kao jeDopustenOblikRijeci', () => {
    expect(DOPUSTENA_SLOVA_RIJECI_SQL).toBe('^[abcčćdđefghijklmnoprsštuvzž]+$');
    expect(jeDopustenOblikRijeci('njegovatelj')).toBe(true);
    expect(jeDopustenOblikRijeci('jazz')).toBe(true);
    expect(jeValjanaRijecObjasnjenja('  NjegoVatelj ')).toBe(true);
    expect(normalizirajRijecObjasnjenja(' Ćirilica ')).toBe('ćirilica');
    expect(jeValjanaRijecObjasnjenja('wax')).toBe(false);
    expect(jeValjanaRijecObjasnjenja('')).toBe(false);
  });

  it('prihvaća kratko objašnjenje i odbija prazan, HTML i predugačak tekst', () => {
    expect(normalizirajObjasnjenjeRijeci('  Osoba koja njeguje.  ')).toBe('Osoba koja njeguje.');
    expect(normalizirajObjasnjenjeRijeci('   ')).toBeNull();
    expect(normalizirajObjasnjenjeRijeci('<b>x</b>')).toBeNull();
    expect(normalizirajObjasnjenjeRijeci('a'.repeat(MAKSIMALNA_DULJINA_OBJASNJENJA_RIJECI + 1))).toBeNull();
    expect(normalizirajObjasnjenjeRijeci(12)).toBeNull();
  });
});
