import { describe, expect, it } from 'vitest';
import {
  TIP_SANDUCIC_DOBRODOSLICA,
  TIP_SANDUCIC_FORMA_10,
  TIP_SANDUCIC_NOVA_ZVJEZDICA,
  TIP_SANDUCIC_TEST,
} from 'zajednicko';
import {
  filterSanducicaIzUpita,
  filtrirajPorukeSanducica,
  porukaProlaziFilterSanducica,
  skupinaPorukeSanducica,
} from './sanducic-filter.js';

describe('filteri sandučića (#349)', () => {
  it('nepoznati ?vrsta= pada na Sve', () => {
    expect(filterSanducicaIzUpita(null)).toBe('sve');
    expect(filterSanducicaIzUpita('nagrade')).toBe('nagrade');
    expect(filterSanducicaIzUpita('nepostojece')).toBe('sve');
  });

  it('mapira tipove na Nagrade / Igra / Sistem', () => {
    expect(skupinaPorukeSanducica(TIP_SANDUCIC_NOVA_ZVJEZDICA)).toBe('nagrade');
    expect(skupinaPorukeSanducica(TIP_SANDUCIC_FORMA_10)).toBe('igra');
    expect(skupinaPorukeSanducica(TIP_SANDUCIC_DOBRODOSLICA)).toBe('sistem');
    expect(skupinaPorukeSanducica('nepoznati_tip')).toBe('sistem');
  });

  it('Sve pušta sve, ostali filteri suže popis', () => {
    const poruke = [
      { tip: TIP_SANDUCIC_NOVA_ZVJEZDICA },
      { tip: TIP_SANDUCIC_FORMA_10 },
      { tip: TIP_SANDUCIC_TEST },
    ];
    expect(filtrirajPorukeSanducica(poruke, 'sve')).toHaveLength(3);
    expect(filtrirajPorukeSanducica(poruke, 'nagrade')).toEqual([{ tip: TIP_SANDUCIC_NOVA_ZVJEZDICA }]);
    expect(porukaProlaziFilterSanducica(TIP_SANDUCIC_FORMA_10, 'igra')).toBe(true);
    expect(porukaProlaziFilterSanducica(TIP_SANDUCIC_FORMA_10, 'sistem')).toBe(false);
  });
});
