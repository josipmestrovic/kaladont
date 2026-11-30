import { describe, expect, it } from 'vitest';
import {
  efektivnaOdgodaMs,
  MOBILNI_FOKUS_ODGODA_BAZA_MS,
  odgodaMobilnogFokusaMs,
  trebaOdgoditiAutofokusNakonProtivnika,
} from './mobilni-fokus-odgoda.js';

describe('odgodaMobilnogFokusaMs', () => {
  it('staging i development koriste bazu 2000', () => {
    expect(MOBILNI_FOKUS_ODGODA_BAZA_MS).toBe(2000);
    expect(odgodaMobilnogFokusaMs('development')).toBe(2000);
    expect(odgodaMobilnogFokusaMs('staging')).toBe(2000);
  });

  it('produkcija i test isključuju odgodu (0)', () => {
    expect(odgodaMobilnogFokusaMs('production')).toBe(0);
    expect(odgodaMobilnogFokusaMs('test')).toBe(0);
    expect(odgodaMobilnogFokusaMs(undefined)).toBe(0);
  });
});

describe('trebaOdgoditiAutofokusNakonProtivnika', () => {
  it('odgađa samo mobitel + odgoda > 0 + protivnička riječ', () => {
    expect(
      trebaOdgoditiAutofokusNakonProtivnika({
        mobilni: true,
        odgodaMs: 2000,
        zadnjaRijecVrsta: 'rijec',
      }),
    ).toBe(true);
  });

  it('ne odgađa sistemsku riječ, desktop ni odgodu 0', () => {
    expect(
      trebaOdgoditiAutofokusNakonProtivnika({
        mobilni: true,
        odgodaMs: 2000,
        zadnjaRijecVrsta: 'sustav_rijec',
      }),
    ).toBe(false);
    expect(
      trebaOdgoditiAutofokusNakonProtivnika({
        mobilni: false,
        odgodaMs: 2000,
        zadnjaRijecVrsta: 'rijec',
      }),
    ).toBe(false);
    expect(
      trebaOdgoditiAutofokusNakonProtivnika({
        mobilni: true,
        odgodaMs: 0,
        zadnjaRijecVrsta: 'rijec',
      }),
    ).toBe(false);
  });
});

describe('efektivnaOdgodaMs', () => {
  it('0 konfiguracija → 0', () => {
    expect(efektivnaOdgodaMs(0, 30_000)).toBe(0);
  });

  it('bez limitu (null) → puna konfiguracija', () => {
    expect(efektivnaOdgodaMs(2000, null)).toBe(2000);
    expect(efektivnaOdgodaMs(1000, null)).toBe(1000);
  });

  it('vrlo malo preostalog (≤500) → 0', () => {
    expect(efektivnaOdgodaMs(2000, 500)).toBe(0);
    expect(efektivnaOdgodaMs(2000, 100)).toBe(0);
  });

  it('skraćuje na preostalo kad je kraće od konfiguracije', () => {
    expect(efektivnaOdgodaMs(2000, 1500)).toBe(1500);
    expect(efektivnaOdgodaMs(2000, 5000)).toBe(2000);
  });
});
