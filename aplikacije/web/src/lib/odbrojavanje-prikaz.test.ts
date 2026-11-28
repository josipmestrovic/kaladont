import { afterEach, describe, expect, it } from 'vitest';
import { postaviKvalitetanPomak, resetirajKlijentskiSatZaTestove } from './klijentski-sat.js';
import {
  izracunajPrijelazniTick,
  kljucOdbrojavanjeTicka,
  resetirajOdbrojavanjeZvukoveZaTestove,
  smijePustitiOdbrojavanjeTick,
  smijePustitiPredIstek,
} from './odbrojavanje-prikaz.js';

afterEach(() => {
  resetirajOdbrojavanjeZvukoveZaTestove();
  resetirajKlijentskiSatZaTestove();
});

describe('SFX gate', () => {
  it('isti tick ključ samo jednom; remount/snapshot ne replaya', () => {
    const kljuc = kljucOdbrojavanjeTicka({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineIso: '2099-01-01T00:00:03.000Z',
      sekunda: 3,
    });
    expect(smijePustitiOdbrojavanjeTick(kljuc)).toBe(true);
    expect(smijePustitiOdbrojavanjeTick(kljuc)).toBe(false);
    expect(
      smijePustitiOdbrojavanjeTick(
        kljucOdbrojavanjeTicka({
          partijaId: 'p1',
          faza: 'pocetak',
          deadlineIso: '2099-01-01T00:00:03.000Z',
          sekunda: 2,
        }),
      ),
    ).toBe(true);
  });

  it('pred-istek jednom po turnToken; drugi token dopušten', () => {
    expect(smijePustitiPredIstek({ partijaId: 'p1', turnToken: 't1' })).toBe(true);
    expect(smijePustitiPredIstek({ partijaId: 'p1', turnToken: 't1' })).toBe(false);
    expect(smijePustitiPredIstek({ partijaId: 'p1', turnToken: 't2' })).toBe(true);
  });
});

describe('izracunajPrijelazniTick', () => {
  it('non-increasing prikaz + skew ne vraća već prikazanu sekundu', () => {
    const deadlineIso = new Date(1_003_000).toISOString();
    postaviKvalitetanPomak(0, 0);
    const sidro = { bazaMonotonicMs: 0, bazaWallMs: 1_000_000 };
    const prvi = izracunajPrijelazniTick({
      deadlineIso,
      maxSek: 3,
      prikazana: null,
      sidro,
      sadaMonotonicMs: 0,
      pomakSataMs: 0,
    });
    expect(prvi.prikazana).toBe(3);

    // Korekcija kaže „više preostalo” — prikaz ostaje 3 (ne skače na 4).
    const korekcijaUnatrag = izracunajPrijelazniTick({
      deadlineIso,
      maxSek: 3,
      prikazana: 3,
      sidro,
      sadaMonotonicMs: 0,
      pomakSataMs: -2_000,
    });
    expect(korekcijaUnatrag.izracunata).toBe(3); // clamp max 3
    expect(korekcijaUnatrag.prikazana).toBe(3);

    // Skok naprijed (manje preostalo) — prikaz pada.
    const naprijed = izracunajPrijelazniTick({
      deadlineIso,
      maxSek: 3,
      prikazana: 3,
      sidro,
      sadaMonotonicMs: 0,
      pomakSataMs: 1_500,
    });
    expect(naprijed.prikazana).toBe(2);
  });

  it('istekao rok → null (bez lažnog 0)', () => {
    const deadlineIso = new Date(1_000_000).toISOString();
    const tick = izracunajPrijelazniTick({
      deadlineIso,
      maxSek: 3,
      prikazana: 1,
      sidro: { bazaMonotonicMs: 0, bazaWallMs: 1_000_000 },
      sadaMonotonicMs: 100,
      pomakSataMs: 0,
    });
    expect(tick.prikazana).toBeNull();
    expect(tick.preostaloMs).toBe(0);
  });
});
