import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  efektivnaOdgodaMs,
  kljucOdgodeFokusa,
  MOBILNI_FOKUS_ODGODA_BAZA_MS,
  odgodaMobilnogFokusaMs,
  prijelazOdgodePoklapaPotez,
  smijeIzvrsitiOdgodeniAutofokus,
  stvoriUpraviteljOdgodeFokusa,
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
  it('odgađa samo mobitel + odgoda > 0 + stvarni prijelaz od protivnika', () => {
    expect(
      trebaOdgoditiAutofokusNakonProtivnika({
        mobilni: true,
        odgodaMs: 2000,
        prijelazOdProtivnika: true,
      }),
    ).toBe(true);
  });

  it('ne odgađa bez prijelaza, desktop ni odgodu 0', () => {
    expect(
      trebaOdgoditiAutofokusNakonProtivnika({
        mobilni: true,
        odgodaMs: 2000,
        prijelazOdProtivnika: false,
      }),
    ).toBe(false);
    expect(
      trebaOdgoditiAutofokusNakonProtivnika({
        mobilni: false,
        odgodaMs: 2000,
        prijelazOdProtivnika: true,
      }),
    ).toBe(false);
    expect(
      trebaOdgoditiAutofokusNakonProtivnika({
        mobilni: true,
        odgodaMs: 0,
        prijelazOdProtivnika: true,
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
  });

  it('preskače kad je preostalo ≤ konfig + 1000 ms', () => {
    expect(efektivnaOdgodaMs(2000, 3000)).toBe(0);
    expect(efektivnaOdgodaMs(2000, 2500)).toBe(0);
    expect(efektivnaOdgodaMs(2000, 1000)).toBe(0);
  });

  it('puni konfig kad ima dovoljno vremena', () => {
    expect(efektivnaOdgodaMs(2000, 3001)).toBe(2000);
    expect(efektivnaOdgodaMs(2000, 15_000)).toBe(2000);
  });
});

describe('smijeIzvrsitiOdgodeniAutofokus', () => {
  const baza = {
    zakazaniKljuc: kljucOdgodeFokusa('p1', 't1'),
    partijaId: 'p1',
    turnToken: 't1',
    rutaPartijaId: 'p1',
    naPotezu: true,
    dijalogOtvoren: false,
    preostaloMs: 15_000 as number | null,
  };

  it('dopušta izvršenje kad se sve poklapa', () => {
    expect(smijeIzvrsitiOdgodeniAutofokus(baza)).toBe(true);
  });

  it('dopušta nakon potrošene odgode i kad je preostalo ispod konfig+margine', () => {
    // Zakazivanje je već prošlo efektivnaOdgodaMs; recheck ne smije ponovno blokirati.
    expect(smijeIzvrsitiOdgodeniAutofokus({ ...baza, preostaloMs: 2500 })).toBe(true);
    expect(smijeIzvrsitiOdgodeniAutofokus({ ...baza, preostaloMs: 1001 })).toBe(true);
    expect(smijeIzvrsitiOdgodeniAutofokus({ ...baza, preostaloMs: null })).toBe(true);
  });

  it('odbija pri promjeni poteza, rute, dijalogu ili roku na isteku', () => {
    expect(smijeIzvrsitiOdgodeniAutofokus({ ...baza, turnToken: 'drugi' })).toBe(false);
    expect(smijeIzvrsitiOdgodeniAutofokus({ ...baza, rutaPartijaId: 'druga' })).toBe(false);
    expect(smijeIzvrsitiOdgodeniAutofokus({ ...baza, naPotezu: false })).toBe(false);
    expect(smijeIzvrsitiOdgodeniAutofokus({ ...baza, dijalogOtvoren: true })).toBe(false);
    expect(smijeIzvrsitiOdgodeniAutofokus({ ...baza, preostaloMs: 1000 })).toBe(false);
    expect(smijeIzvrsitiOdgodeniAutofokus({ ...baza, preostaloMs: 500 })).toBe(false);
  });
});

describe('prijelazOdgodePoklapaPotez', () => {
  it('poklapa partijaId + turnToken', () => {
    expect(
      prijelazOdgodePoklapaPotez({ partijaId: 'p1', turnToken: 't1' }, 'p1', 't1'),
    ).toBe(true);
    expect(
      prijelazOdgodePoklapaPotez({ partijaId: 'p1', turnToken: 't1' }, 'p1', 't2'),
    ).toBe(false);
    expect(prijelazOdgodePoklapaPotez(null, 'p1', 't1')).toBe(false);
  });
});

describe('stvoriUpraviteljOdgodeFokusa lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('zakazuje odgodu i izvršava nakon timeouta', () => {
    const upravitelj = stvoriUpraviteljOdgodeFokusa();
    const naIzvrsenje = vi.fn();
    expect(
      upravitelj.zakazi({
        partijaId: 'p1',
        turnToken: 't1',
        odgodaMs: 2000,
        prijelazOdProtivnika: true,
        naIzvrsenje,
      }),
    ).toBe('odgoda');
    expect(upravitelj.jeZakazan()).toBe(true);
    vi.advanceTimersByTime(1999);
    expect(naIzvrsenje).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(naIzvrsenje).toHaveBeenCalledTimes(1);
    expect(upravitelj.jeObradeno(kljucOdgodeFokusa('p1', 't1'))).toBe(true);
  });

  it('ručno preskakanje otkazuje timeout', () => {
    const upravitelj = stvoriUpraviteljOdgodeFokusa();
    const naIzvrsenje = vi.fn();
    upravitelj.zakazi({
      partijaId: 'p1',
      turnToken: 't1',
      odgodaMs: 2000,
      prijelazOdProtivnika: true,
      naIzvrsenje,
    });
    upravitelj.preskociRucno('p1', 't1');
    expect(upravitelj.jeZakazan()).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(naIzvrsenje).not.toHaveBeenCalled();
  });

  it('promjena poteza otkazuje stari timeout', () => {
    const upravitelj = stvoriUpraviteljOdgodeFokusa();
    const prvi = vi.fn();
    const drugi = vi.fn();
    upravitelj.zakazi({
      partijaId: 'p1',
      turnToken: 't1',
      odgodaMs: 2000,
      prijelazOdProtivnika: true,
      naIzvrsenje: prvi,
    });
    expect(
      upravitelj.zakazi({
        partijaId: 'p1',
        turnToken: 't2',
        odgodaMs: 2000,
        prijelazOdProtivnika: true,
        naIzvrsenje: drugi,
      }),
    ).toBe('odgoda');
    vi.advanceTimersByTime(2000);
    expect(prvi).not.toHaveBeenCalled();
    expect(drugi).toHaveBeenCalledTimes(1);
  });

  it('eliminacija / otkaz timeouta sprječava izvršenje', () => {
    const upravitelj = stvoriUpraviteljOdgodeFokusa();
    const naIzvrsenje = vi.fn();
    upravitelj.zakazi({
      partijaId: 'p1',
      turnToken: 't1',
      odgodaMs: 2000,
      prijelazOdProtivnika: true,
      naIzvrsenje,
    });
    upravitelj.otkazi();
    vi.advanceTimersByTime(5000);
    expect(naIzvrsenje).not.toHaveBeenCalled();
  });

  it('otkaz ne označava potez obrađenim (flicker ne smije forsirati odmah)', () => {
    const upravitelj = stvoriUpraviteljOdgodeFokusa();
    upravitelj.zakazi({
      partijaId: 'p1',
      turnToken: 't1',
      odgodaMs: 2000,
      prijelazOdProtivnika: true,
      naIzvrsenje: vi.fn(),
    });
    expect(upravitelj.jeZakazan()).toBe(true);
    upravitelj.otkazi();
    expect(upravitelj.jeZakazan()).toBe(false);
    expect(upravitelj.jeObradeno(kljucOdgodeFokusa('p1', 't1'))).toBe(false);
  });

  it('reconnect bez prijelaza ne pokreće punu odgodu za već obrađen potez', () => {
    const upravitelj = stvoriUpraviteljOdgodeFokusa();
    const prvi = vi.fn();
    upravitelj.zakazi({
      partijaId: 'p1',
      turnToken: 't1',
      odgodaMs: 2000,
      prijelazOdProtivnika: true,
      naIzvrsenje: prvi,
    });
    vi.advanceTimersByTime(2000);
    expect(prvi).toHaveBeenCalledTimes(1);

    const reconnect = vi.fn();
    expect(
      upravitelj.zakazi({
        partijaId: 'p1',
        turnToken: 't1',
        odgodaMs: 2000,
        prijelazOdProtivnika: false,
        naIzvrsenje: reconnect,
      }),
    ).toBe('vec_obradeno');
    vi.advanceTimersByTime(5000);
    expect(reconnect).not.toHaveBeenCalled();
  });

  it('snapshot/reconnect bez signala prijelaza ide odmah jednom', () => {
    const upravitelj = stvoriUpraviteljOdgodeFokusa();
    expect(
      upravitelj.zakazi({
        partijaId: 'p1',
        turnToken: 't9',
        odgodaMs: 2000,
        prijelazOdProtivnika: false,
        naIzvrsenje: vi.fn(),
      }),
    ).toBe('odmah');
    expect(
      upravitelj.zakazi({
        partijaId: 'p1',
        turnToken: 't9',
        odgodaMs: 2000,
        prijelazOdProtivnika: false,
        naIzvrsenje: vi.fn(),
      }),
    ).toBe('vec_obradeno');
  });
});
