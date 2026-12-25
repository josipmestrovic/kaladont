import { describe, expect, it } from 'vitest';
import {
  TEASER_DOSTIGNUCA_GOSTA,
  TEASER_KOLEKCIJE_GOSTA,
  TEASER_MISIJE_GOSTA,
  prikaziTeaserPrecacaGosta,
} from './naslovnica-precaci.js';

describe('teaseri prečaca gosta', () => {
  it('drži dogovoreni copy bez poziva na registraciju', () => {
    expect(TEASER_MISIJE_GOSTA).toBe('Odigraj prvu partiju');
    expect(TEASER_KOLEKCIJE_GOSTA).toBe('Odigraj prvu partiju i započni kolekciju');
    expect(TEASER_DOSTIGNUCA_GOSTA).toBe('Odigraj prvu partiju i skupljaj zvjezdice');
    expect(TEASER_MISIJE_GOSTA + TEASER_KOLEKCIJE_GOSTA + TEASER_DOSTIGNUCA_GOSTA).not.toMatch(
      /registr/i,
    );
  });

  it('prikazuje teaser samo gostu uz suhu nulu', () => {
    expect(prikaziTeaserPrecacaGosta(true, true)).toBe(true);
    expect(prikaziTeaserPrecacaGosta(true, false)).toBe(false);
    expect(prikaziTeaserPrecacaGosta(false, true)).toBe(false);
  });
});
