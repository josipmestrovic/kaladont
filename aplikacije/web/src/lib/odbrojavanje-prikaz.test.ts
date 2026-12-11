import { afterEach, describe, expect, it } from 'vitest';
import {
  osigurajSidroSesije,
  postaviKvalitetanPomak,
  resetirajKlijentskiSatZaTestove,
} from './klijentski-sat.js';
import {
  brojEvidencijeZvukovaZaTestove,
  izracunajLokalniPrijelazniTick,
  izracunajPrijelazniTick,
  klasificirajKasnenjeTicka,
  kljucOdbrojavanjeTicka,
  kljucPredIstek,
  oslobodiOdbrojavanjeTick,
  potvrdiOdbrojavanjeTick,
  rezervirajOdbrojavanjeTick,
  resetirajOdbrojavanjeZvukoveZaPartiju,
  resetirajOdbrojavanjeZvukoveZaTestove,
  smijePustitiOdbrojavanjeTick,
  smijePustitiPredIstek,
  stanjeOdbrojavanjeTicka,
  TOLERANCIJA_KASNJENJA_TICKA_MS,
} from './odbrojavanje-prikaz.js';

afterEach(() => {
  resetirajOdbrojavanjeZvukoveZaTestove();
  resetirajKlijentskiSatZaTestove();
});

describe('SFX gate', () => {
  it('rezervacija / potvrda / oslobađanje razlikuju zakazan od nastupio', () => {
    const kljuc = kljucOdbrojavanjeTicka({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineIso: 'd',
      sekunda: 2,
    });
    expect(rezervirajOdbrojavanjeTick(kljuc, 1)).toBe(true);
    expect(stanjeOdbrojavanjeTicka(kljuc)).toBe('zakazan');
    expect(smijePustitiOdbrojavanjeTick(kljuc)).toBe(false);
    oslobodiOdbrojavanjeTick(kljuc, 1);
    expect(rezervirajOdbrojavanjeTick(kljuc, 2)).toBe(true);
    // Stari callback ne oslobađa novu generaciju
    oslobodiOdbrojavanjeTick(kljuc, 1);
    expect(stanjeOdbrojavanjeTicka(kljuc)).toBe('zakazan');
    potvrdiOdbrojavanjeTick(kljuc, 2);
    expect(stanjeOdbrojavanjeTicka(kljuc)).toBe('nastupio');
    expect(klasificirajKasnenjeTicka(-TOLERANCIJA_KASNJENJA_TICKA_MS)).toBe('late_ok');
  });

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

  it('pred-istek jednom po turnToken (desktop + mobilni remount istog poteza)', () => {
    expect(smijePustitiPredIstek({ partijaId: 'p1', turnToken: 't1' })).toBe(true);
    // Remount TimerPrsten / TimerCrta istog poteza
    expect(smijePustitiPredIstek({ partijaId: 'p1', turnToken: 't1' })).toBe(false);
    expect(kljucPredIstek({ partijaId: 'p1', turnToken: 't1' })).toBe('p1|t1|pred-istek');
    expect(smijePustitiPredIstek({ partijaId: 'p1', turnToken: 't2' })).toBe(true);
  });

  it('pred-istek ne pušta i ne troši ključ kad lokalni nije na potezu', () => {
    expect(
      smijePustitiPredIstek({ partijaId: 'p1', turnToken: 't9', lokalniNaPotezu: false }),
    ).toBe(false);
    expect(
      smijePustitiPredIstek({ partijaId: 'p1', turnToken: 't9', lokalniNaPotezu: true }),
    ).toBe(true);
  });

  it('cleanup između partija ne ostavlja evidenciju', () => {
    smijePustitiOdbrojavanjeTick(
      kljucOdbrojavanjeTicka({
        partijaId: 'stara',
        faza: 'pocetak',
        deadlineIso: 'x',
        sekunda: 3,
      }),
    );
    smijePustitiPredIstek({ partijaId: 'stara', turnToken: 't' });
    smijePustitiOdbrojavanjeTick(
      kljucOdbrojavanjeTicka({
        partijaId: 'nova',
        faza: 'pocetak',
        deadlineIso: 'y',
        sekunda: 3,
      }),
    );
    expect(brojEvidencijeZvukovaZaTestove().tickovi).toBe(2);
    resetirajOdbrojavanjeZvukoveZaPartiju('stara');
    expect(brojEvidencijeZvukovaZaTestove()).toEqual({ tickovi: 1, upozorenja: 0 });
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

    const korekcijaUnatrag = izracunajPrijelazniTick({
      deadlineIso,
      maxSek: 3,
      prikazana: 3,
      sidro,
      sadaMonotonicMs: 0,
      pomakSataMs: -2_000,
    });
    expect(korekcijaUnatrag.prikazana).toBe(3);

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

  it('ponovno mountanje istog poteza dijeli sesijsko sidro', () => {
    const sidroA = osigurajSidroSesije({ monotonicMs: 100, wallMs: 1_000_000 });
    const deadlineIso = new Date(1_010_000).toISOString();
    const tickA = izracunajPrijelazniTick({
      deadlineIso,
      maxSek: 10,
      prikazana: null,
      sadaMonotonicMs: 100,
      pomakSataMs: 0,
    });
    // „Remount” — wall bi bio drugačiji, ali sidro ostaje
    const sidroB = osigurajSidroSesije({ monotonicMs: 999, wallMs: 9_000_000 });
    expect(sidroB).toEqual(sidroA);
    const tickB = izracunajPrijelazniTick({
      deadlineIso,
      maxSek: 10,
      prikazana: tickA.prikazana,
      sadaMonotonicMs: 2_100,
      pomakSataMs: 0,
    });
    expect(tickA.preostaloMs).toBe(10_000);
    expect(tickB.preostaloMs).toBe(8_000);
    expect(tickB.prikazana).toBeLessThanOrEqual(tickA.prikazana ?? 99);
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

  it('lokalni rezervni rok ne koristi pomak sata', () => {
    postaviKvalitetanPomak(5_000, 0);
    const tick = izracunajLokalniPrijelazniTick({
      rokWallMs: 1_003_000,
      maxSek: 3,
      prikazana: null,
      sadaWallMs: 1_000_000,
    });
    expect(tick.preostaloMs).toBe(3_000);
    expect(tick.prikazana).toBe(3);
  });
});
