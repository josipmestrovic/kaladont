import { describe, expect, it } from 'vitest';
import { lokalniDatumIso } from '../src/aktivni-dani.js';
import {
  POOL_IZAZOVA_DANA,
  XP_IZAZOV_DANA,
  izazovDanaZaDatum,
  jeIzazovDanaZaDatum,
} from '../src/izazov-dana.js';
import { KATALOG_IZAZOVA } from '../src/izazovi.js';

describe('Izazov dana', () => {
  it('pool ima 48 izazova s dodatnim uvjetom, bez običnog Pobijedi', () => {
    expect(POOL_IZAZOVA_DANA).toHaveLength(48);
    expect(POOL_IZAZOVA_DANA.every((d) => d.varijanta !== 'obicni')).toBe(true);
    expect(KATALOG_IZAZOVA.filter((d) => d.varijanta === 'obicni')).toHaveLength(12);
    expect(XP_IZAZOV_DANA).toBe(200);
  });

  it('isti zagrebački datum daje isti izazov', () => {
    const a = izazovDanaZaDatum('2026-12-26');
    const b = izazovDanaZaDatum('2026-12-26');
    expect(a.id).toBe(b.id);
    expect(jeIzazovDanaZaDatum(a.id, '2026-12-26')).toBe(true);
  });

  it('ponoć Europe/Zagreb mijenja dan i može promijeniti izazov', () => {
    const prije = new Date('2026-12-26T22:30:00.000Z'); // 23:30 CET
    const poslije = new Date('2026-12-26T23:30:00.000Z'); // 00:30 CET idućeg dana
    expect(lokalniDatumIso(prije)).toBe('2026-12-26');
    expect(lokalniDatumIso(poslije)).toBe('2026-12-27');
    expect(izazovDanaZaDatum(lokalniDatumIso(prije)).id).toBe(izazovDanaZaDatum('2026-12-26').id);
    expect(izazovDanaZaDatum(lokalniDatumIso(poslije)).id).toBe(izazovDanaZaDatum('2026-12-27').id);
  });

  it('različiti datumi ne moraju dati isti ID, ali svaki bira iz poola', () => {
    const idovi = new Set(
      ['2026-01-01', '2026-06-15', '2026-12-26', '2027-03-01'].map((d) => izazovDanaZaDatum(d).id),
    );
    for (const id of idovi) {
      expect(POOL_IZAZOVA_DANA.some((p) => p.id === id)).toBe(true);
    }
  });
});
