import { describe, expect, it } from 'vitest';
import {
  ariaLiveZaVezu,
  kriticnaObavijestAktivna,
  nagradaIliInfoSmijeBitiVidljiva,
  vezaJeKriticna,
  Z_INDEX_STATUS_OBAVIJESTI,
} from './prioritet-obavijesti.js';

describe('prioritet obavijesti (#349)', () => {
  it('status stupac stoji iznad toastova nagrade i mobilnog fokusa', () => {
    expect(Z_INDEX_STATUS_OBAVIJESTI).toBe(1300);
    expect(Z_INDEX_STATUS_OBAVIJESTI).toBeGreaterThan(1100);
    expect(Z_INDEX_STATUS_OBAVIJESTI).toBeLessThan(2000);
  });

  it('prekid, sesija, druga kartica i nedostupna partija su kritični', () => {
    expect(vezaJeKriticna({ stanje: 'prekid' })).toBe(true);
    expect(vezaJeKriticna({ stanje: 'ponovno_spajanje' })).toBe(true);
    expect(vezaJeKriticna({ stanje: 'sesija_istekla' })).toBe(true);
    expect(vezaJeKriticna({ stanje: 'druga_kartica' })).toBe(true);
    expect(vezaJeKriticna({ stanje: 'spremno', partijaNedostupna: true })).toBe(true);
    expect(vezaJeKriticna({ stanje: 'spremno', obavijestIstekaSesije: true })).toBe(true);
    expect(vezaJeKriticna({ stanje: 'spremno' })).toBe(false);
  });

  it('nagrada i info čekaju dok je kritična obavijest aktivna', () => {
    expect(kriticnaObavijestAktivna({ vezaKriticna: true })).toBe(true);
    expect(kriticnaObavijestAktivna({ vezaKriticna: false, mobilnaGreskaVidljiva: true })).toBe(true);
    expect(nagradaIliInfoSmijeBitiVidljiva(true)).toBe(false);
    expect(nagradaIliInfoSmijeBitiVidljiva(false)).toBe(true);
  });

  it('prekid veze najavljuje se assertive, ponovno spajanje ostaje polite', () => {
    expect(
      ariaLiveZaVezu({ stanje: 'prekid', istekSesije: false, partijaNedostupna: false }),
    ).toBe('assertive');
    expect(
      ariaLiveZaVezu({ stanje: 'ponovno_spajanje', istekSesije: false, partijaNedostupna: false }),
    ).toBe('polite');
  });
});
