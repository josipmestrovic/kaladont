import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/konfiguracija.js', () => ({
  konfiguracija: {
    NODE_ENV: 'test',
    DIJAGNOSTIKA_ODBROJAVANJA: 'false',
  },
}));

import {
  INVENTURA_PRIJELAZNIH_ODBROJAVANJA,
  dijagnostikaOdbrojavanjaOmogucena,
  traceIdOdbrojavanja,
  zabiljeziServerskoOdbrojavanje,
} from '../src/igra/dijagnostika-odbrojavanja.js';
import { ODGODA_PRIKAZA_REZULTATA_MS, ODGODA_PRIKAZA_REZULTATA_TRENING_MS } from 'zajednicko';

describe('dijagnostika-odbrojavanja (server)', () => {
  it('inventura odgovara shared konstantama i motoru', () => {
    expect(INVENTURA_PRIJELAZNIH_ODBROJAVANJA.pocetakPartijeMs).toBe(3_000);
    expect(INVENTURA_PRIJELAZNIH_ODBROJAVANJA.medurundaIzborSustavaMs).toBe(5_000);
    expect(INVENTURA_PRIJELAZNIH_ODBROJAVANJA.rezultatiJavnaPrivatnaIzazovMs).toBe(
      ODGODA_PRIKAZA_REZULTATA_MS,
    );
    expect(INVENTURA_PRIJELAZNIH_ODBROJAVANJA.rezultatiTreningMs).toBe(
      ODGODA_PRIKAZA_REZULTATA_TRENING_MS,
    );
  });

  it('traceId spaja partiju, fazu i deadline', () => {
    expect(
      traceIdOdbrojavanja({
        partijaId: 'p1',
        faza: 'pocetak',
        deadlineIso: '2099-01-01T00:00:03.000Z',
      }),
    ).toBe('p1|pocetak|2099-01-01T00:00:03.000Z');
  });

  it('zadani test env drži dijagnostiku isključenom (no-op log)', () => {
    expect(dijagnostikaOdbrojavanjaOmogucena()).toBe(false);
    const spy = vi.spyOn(console, 'info').mockImplementation(() => {});
    zabiljeziServerskoOdbrojavanje({
      dogadaj: 'announce',
      partijaId: 'p1',
      kontekst: 'trening',
      faza: 'pocetak',
      deadlineIso: '2099-01-01T00:00:03.000Z',
      serverNowMs: Date.parse('2099-01-01T00:00:00.000Z'),
      odgodaMs: 3_000,
    });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
