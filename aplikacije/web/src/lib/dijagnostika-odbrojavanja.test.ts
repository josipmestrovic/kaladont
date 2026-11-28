import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  INVENTURA_PRIJELAZNIH_ODBROJAVANJA,
  dijagnostikaAktivna,
  dohvatiRingDijagnostike,
  inicijalizirajDijagnostikuOdbrojavanja,
  okruzenjeDopustaDijagnostiku,
  resetirajDijagnostikuZaTestove,
  traceIdOdbrojavanja,
  zabiljeziKlijentskoOdbrojavanje,
} from './dijagnostika-odbrojavanja.js';

describe('dijagnostika-odbrojavanja (klijent)', () => {
  afterEach(() => {
    resetirajDijagnostikuZaTestove();
    vi.restoreAllMocks();
  });

  it('produkcija nikad ne dopušta dijagnostiku', () => {
    expect(okruzenjeDopustaDijagnostiku('production')).toBe(false);
    resetirajDijagnostikuZaTestove({ okruzenje: 'production', optIn: true });
    expect(dijagnostikaAktivna()).toBe(false);
    zabiljeziKlijentskoOdbrojavanje({ dogadaj: 'tick', detalj: 'broj_promjena', broj: 3 });
    expect(dohvatiRingDijagnostike()).toHaveLength(0);
  });

  it('staging + opt-in bilježi događaje i poštuje ring limit', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    resetirajDijagnostikuZaTestove({ okruzenje: 'staging', optIn: true });
    expect(dijagnostikaAktivna()).toBe(true);
    for (let i = 0; i < 210; i += 1) {
      zabiljeziKlijentskoOdbrojavanje({
        dogadaj: 'tick',
        detalj: 'broj_promjena',
        broj: i % 3,
        partijaId: '00000000-0000-4000-8000-000000000001',
        faza: 'pocetak',
        deadlineIso: '2099-01-01T00:00:03.000Z',
      });
    }
    expect(dohvatiRingDijagnostike()).toHaveLength(200);
    const zadnji = dohvatiRingDijagnostike().at(-1);
    expect(zadnji?.traceId).toBe(
      traceIdOdbrojavanja({
        partijaId: '00000000-0000-4000-8000-000000000001',
        faza: 'pocetak',
        deadlineIso: '2099-01-01T00:00:03.000Z',
      }),
    );
  });

  it('development bez opt-ina je no-op', () => {
    resetirajDijagnostikuZaTestove({ okruzenje: 'development', optIn: false });
    expect(dijagnostikaAktivna()).toBe(false);
    zabiljeziKlijentskoOdbrojavanje({ dogadaj: 'route_mount' });
    expect(dohvatiRingDijagnostike()).toHaveLength(0);
  });

  it('inventura odgovara dogovorenim prijelaznim trajanjima', () => {
    expect(INVENTURA_PRIJELAZNIH_ODBROJAVANJA).toEqual({
      pocetakPartijeMs: 3_000,
      medurundaIzborSustavaMs: 5_000,
      rezultatiJavnaPrivatnaIzazovMs: 8_000,
      rezultatiTreningMs: 3_000,
    });
  });

  it('inicijalizacija na produkciji ne aktivira opt-in', () => {
    resetirajDijagnostikuZaTestove();
    inicijalizirajDijagnostikuOdbrojavanja({ okruzenje: 'production' });
    expect(dijagnostikaAktivna()).toBe(false);
  });
});
