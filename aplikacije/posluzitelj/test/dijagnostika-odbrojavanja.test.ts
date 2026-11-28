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
  dijagnostikaOdbrojavanjaOmogucenaZa,
  traceIdOdbrojavanja,
  zabiljeziServerskoOdbrojavanje,
} from '../src/igra/dijagnostika-odbrojavanja.js';
import {
  MAX_CEKANJE_SPREMNOSTI_POCETKA_MS,
  ODGODA_POCETKA_PARTIJE_MS,
  ODGODA_PRIKAZA_REZULTATA_IZAZOV_MS,
  ODGODA_PRIKAZA_REZULTATA_MS,
  ODGODA_PRIKAZA_REZULTATA_TRENING_MS,
  TRAJANJE_IZBORA_SUSTAVA_MS,
} from 'zajednicko';

describe('dijagnostika-odbrojavanja (server)', () => {
  it('inventura odgovara shared konstantama (provjera usklađenosti, ne runtime izvor)', () => {
    expect(INVENTURA_PRIJELAZNIH_ODBROJAVANJA.pocetakPartijeMs).toBe(ODGODA_POCETKA_PARTIJE_MS);
    expect(INVENTURA_PRIJELAZNIH_ODBROJAVANJA.maxCekanjeSpremnostiPocetkaMs).toBe(MAX_CEKANJE_SPREMNOSTI_POCETKA_MS);
    expect(INVENTURA_PRIJELAZNIH_ODBROJAVANJA.medurundaIzborSustavaMs).toBe(TRAJANJE_IZBORA_SUSTAVA_MS);
    expect(INVENTURA_PRIJELAZNIH_ODBROJAVANJA.rezultatiJavnaPrivatnaMs).toBe(ODGODA_PRIKAZA_REZULTATA_MS);
    expect(INVENTURA_PRIJELAZNIH_ODBROJAVANJA.rezultatiTreningMs).toBe(ODGODA_PRIKAZA_REZULTATA_TRENING_MS);
    expect(INVENTURA_PRIJELAZNIH_ODBROJAVANJA.rezultatiIzazovMs).toBe(ODGODA_PRIKAZA_REZULTATA_IZAZOV_MS);
  });

  it('produkcija je uvijek isključena čak i kad je flag true', () => {
    expect(dijagnostikaOdbrojavanjaOmogucenaZa('production', 'true')).toBe(false);
    expect(dijagnostikaOdbrojavanjaOmogucenaZa('production', 'false')).toBe(false);
  });

  it('staging/development uključuju se samo uz flag true', () => {
    expect(dijagnostikaOdbrojavanjaOmogucenaZa('staging', 'true')).toBe(true);
    expect(dijagnostikaOdbrojavanjaOmogucenaZa('staging', 'false')).toBe(false);
    expect(dijagnostikaOdbrojavanjaOmogucenaZa('development', 'true')).toBe(true);
    expect(dijagnostikaOdbrojavanjaOmogucenaZa('test', 'false')).toBe(false);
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

  it('traceId spaja partiju, fazu i deadline', () => {
    expect(
      traceIdOdbrojavanja({
        partijaId: 'p1',
        faza: 'pocetak',
        deadlineIso: '2099-01-01T00:00:03.000Z',
      }),
    ).toBe('p1|pocetak|2099-01-01T00:00:03.000Z');
  });
});
