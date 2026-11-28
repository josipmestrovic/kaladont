import { describe, expect, it } from 'vitest';
import {
  MAX_CEKANJE_SPREMNOSTI_POCETKA_MS,
  ODGODA_POCETKA_PARTIJE_MS,
  ODGODA_PRIKAZA_REZULTATA_IZAZOV_MS,
  ODGODA_PRIKAZA_REZULTATA_MS,
  ODGODA_PRIKAZA_REZULTATA_TRENING_MS,
  odgodaPrikazaRezultataMs,
  TRAJANJE_IZBORA_SUSTAVA_MS,
} from '../src/protokol.js';

describe('prijelazna trajanja (#177 Commit 4–5)', () => {
  it('konstante su dogovorene vrijednosti', () => {
    expect(ODGODA_POCETKA_PARTIJE_MS).toBe(3_000);
    expect(MAX_CEKANJE_SPREMNOSTI_POCETKA_MS).toBe(5_000);
    expect(TRAJANJE_IZBORA_SUSTAVA_MS).toBe(5_000);
    expect(ODGODA_PRIKAZA_REZULTATA_MS).toBe(5_000);
    expect(ODGODA_PRIKAZA_REZULTATA_TRENING_MS).toBe(3_000);
    expect(ODGODA_PRIKAZA_REZULTATA_IZAZOV_MS).toBe(3_000);
  });

  it('odgodaPrikazaRezultataMs bira po kontekstu', () => {
    expect(odgodaPrikazaRezultataMs('javna')).toBe(5_000);
    expect(odgodaPrikazaRezultataMs('privatna')).toBe(5_000);
    expect(odgodaPrikazaRezultataMs('trening')).toBe(3_000);
    expect(odgodaPrikazaRezultataMs('izazov')).toBe(3_000);
    expect(odgodaPrikazaRezultataMs(null)).toBe(5_000);
  });
});
