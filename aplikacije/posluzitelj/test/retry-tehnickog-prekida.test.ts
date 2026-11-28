import { describe, expect, it, vi } from 'vitest';
import {
  izracunajOdmakRetryjaTehnickog,
  POCETNI_ODMAK_RETRYJA_TEHNICKOG_MS,
  MAKSIMALNI_ODMAK_RETRYJA_TEHNICKOG_MS,
  stvoriRetryTehnickogPrekida,
} from '../src/izazovi/retry-tehnickog-prekida.js';

describe('retry-tehnickog-prekida', () => {
  it('izracun odmaka: 1s → 2s → … → cap 30s', () => {
    expect(izracunajOdmakRetryjaTehnickog(1)).toBe(POCETNI_ODMAK_RETRYJA_TEHNICKOG_MS);
    expect(izracunajOdmakRetryjaTehnickog(2)).toBe(2_000);
    expect(izracunajOdmakRetryjaTehnickog(3)).toBe(4_000);
    expect(izracunajOdmakRetryjaTehnickog(10)).toBe(MAKSIMALNI_ODMAK_RETRYJA_TEHNICKOG_MS);
  });

  it('privremena DB greška → in-process retry bez restarta; uspjeh zatvara lanac', async () => {
    const zakazani: Array<{ fn: () => void; ms: number }> = [];
    let pozivi = 0;
    const oznaci = vi.fn(async () => {
      pozivi += 1;
      if (pozivi < 3) throw new Error('privremena DB greška');
      return { id: 'a1' };
    });

    const retry = stvoriRetryTehnickogPrekida({
      oznaciTehnickiPrekinuto: oznaci,
      zakazi: (fn, ms) => {
        zakazani.push({ fn, ms });
        return { otkazi: () => undefined };
      },
      zapisGreske: () => undefined,
    });

    await retry.osiguraj('a1');
    expect(pozivi).toBe(1);
    expect(retry.imaPending('a1')).toBe(true);
    expect(zakazani).toHaveLength(1);
    expect(zakazani[0]!.ms).toBe(1_000);

    zakazani[0]!.fn();
    await Promise.resolve();
    await Promise.resolve();
    expect(pozivi).toBe(2);
    expect(zakazani).toHaveLength(2);
    expect(zakazani[1]!.ms).toBe(2_000);

    zakazani[1]!.fn();
    await Promise.resolve();
    await Promise.resolve();
    expect(pozivi).toBe(3);
    expect(retry.imaPending('a1')).toBe(false);
  });

  it('uspješan prvi upis ne zakazuje retry', async () => {
    const oznaci = vi.fn(async () => ({ id: 'a2' }));
    const zakazi = vi.fn(() => ({ otkazi: () => undefined }));
    const retry = stvoriRetryTehnickogPrekida({
      oznaciTehnickiPrekinuto: oznaci,
      zakazi,
    });
    await retry.osiguraj('a2');
    expect(oznaci).toHaveBeenCalledOnce();
    expect(zakazi).not.toHaveBeenCalled();
    expect(retry.imaPending('a2')).toBe(false);
  });

  it('otkaziSve: zakašnjeli DB reject ne zakazuje novi retry', async () => {
    let rejectDb!: (e: Error) => void;
    const zakazi = vi.fn(() => ({ otkazi: () => undefined }));
    const retry = stvoriRetryTehnickogPrekida({
      oznaciTehnickiPrekinuto: () =>
        new Promise((_, reject) => {
          rejectDb = reject;
        }),
      zakazi,
      zapisGreske: () => undefined,
    });

    const osigurajP = retry.osiguraj('a3');
    await Promise.resolve();
    retry.otkaziSve();
    rejectDb(new Error('kasni fail nakon gasenja'));
    await osigurajP;
    expect(zakazi).not.toHaveBeenCalled();
    expect(retry.imaPending('a3')).toBe(false);
  });
});
