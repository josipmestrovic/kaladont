import { describe, expect, it } from 'vitest';
import { ucitajSRetryjem } from '../../dinamicni-ucitavac.js';
import {
  PRAG_IZLAZ_FOKUSA_PX,
  PRAG_ULAZ_FOKUSA_PX,
  trebaFokusPrikaz,
  ucitajMobilniFokus5Plus,
} from './mobilni-fokus5plus.js';

describe('trebaFokusPrikaz histereza', () => {
  it('aktivira fokus na prag ulaza i niže', () => {
    expect(
      trebaFokusPrikaz({ aktivan: false, usableHeight: PRAG_ULAZ_FOKUSA_PX }),
    ).toBe(true);
    expect(
      trebaFokusPrikaz({ aktivan: false, usableHeight: PRAG_ULAZ_FOKUSA_PX - 40 }),
    ).toBe(true);
  });

  it('ne aktivira fokus iznad praga ulaza', () => {
    expect(
      trebaFokusPrikaz({ aktivan: false, usableHeight: PRAG_ULAZ_FOKUSA_PX + 1 }),
    ).toBe(false);
    expect(
      trebaFokusPrikaz({ aktivan: false, usableHeight: PRAG_IZLAZ_FOKUSA_PX }),
    ).toBe(false);
  });

  it('deaktivira fokus tek na prag izlaza i više', () => {
    expect(
      trebaFokusPrikaz({ aktivan: true, usableHeight: PRAG_IZLAZ_FOKUSA_PX }),
    ).toBe(false);
    expect(
      trebaFokusPrikaz({ aktivan: true, usableHeight: PRAG_IZLAZ_FOKUSA_PX + 20 }),
    ).toBe(false);
  });

  it('ne oscilira između pragova', () => {
    let aktivan = false;
    for (const h of [500, 460, 450, 441, 430, 450, 500, 519, 520]) {
      aktivan = trebaFokusPrikaz({ aktivan, usableHeight: h });
    }
    expect(aktivan).toBe(false);

    aktivan = false;
    aktivan = trebaFokusPrikaz({ aktivan, usableHeight: 400 });
    expect(aktivan).toBe(true);
    for (const h of [450, 480, 500, 519]) {
      aktivan = trebaFokusPrikaz({ aktivan, usableHeight: h });
      expect(aktivan).toBe(true);
    }
    aktivan = trebaFokusPrikaz({ aktivan, usableHeight: 520 });
    expect(aktivan).toBe(false);
  });

  it('zadržava stanje dok usableHeight nije poznat', () => {
    expect(trebaFokusPrikaz({ aktivan: false, usableHeight: null })).toBe(false);
    expect(trebaFokusPrikaz({ aktivan: true, usableHeight: undefined })).toBe(true);
    expect(trebaFokusPrikaz({ aktivan: true, usableHeight: Number.NaN })).toBe(true);
  });

  it('prag izlaza je strogo iznad praga ulaza (histereza)', () => {
    expect(PRAG_IZLAZ_FOKUSA_PX - PRAG_ULAZ_FOKUSA_PX).toBe(80);
  });
});

describe('ucitajMobilniFokus5Plus ugovor', () => {
  it('eksportira loader; retry helper dopušta najviše 2 pokušaja', async () => {
    expect(typeof ucitajMobilniFokus5Plus).toBe('function');
    let pozivi = 0;
    await expect(
      ucitajSRetryjem(async () => {
        pozivi += 1;
        throw new Error('pad');
      }, 2),
    ).rejects.toThrow('pad');
    expect(pozivi).toBe(2);
  });
});
