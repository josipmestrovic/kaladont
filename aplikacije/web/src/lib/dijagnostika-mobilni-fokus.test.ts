import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  dijagnostikaMobilnogFokusaAktivna,
  inicijalizirajDijagnostikuMobilnogFokusa,
  resetirajDijagnostikuMobilnogFokusaZaTest,
  zabiljeziMobilniFokus,
} from './dijagnostika-mobilni-fokus.js';

const ls = new Map<string, string>();

beforeEach(() => {
  ls.clear();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => ls.get(k) ?? null,
      setItem: (k: string, v: string) => {
        ls.set(k, v);
      },
      removeItem: (k: string) => {
        ls.delete(k);
      },
    },
    location: { search: '' },
  });
  vi.stubGlobal('performance', { now: () => 1000 });
});

afterEach(() => {
  resetirajDijagnostikuMobilnogFokusaZaTest();
  vi.unstubAllGlobals();
});

describe('dijagnostika-mobilni-fokus', () => {
  it('produkcija ostaje no-op', () => {
    inicijalizirajDijagnostikuMobilnogFokusa({ okruzenje: 'production' });
    expect(dijagnostikaMobilnogFokusaAktivna()).toBe(false);
    zabiljeziMobilniFokus('autofokus_zahtjev');
    expect(dijagnostikaMobilnogFokusaAktivna()).toBe(false);
  });

  it('development bez opt-ina nije aktivan', () => {
    inicijalizirajDijagnostikuMobilnogFokusa({ okruzenje: 'development' });
    expect(dijagnostikaMobilnogFokusaAktivna()).toBe(false);
  });

  it('development + localStorage opt-in aktivira API', () => {
    ls.set('kaladont_dijagnostika_mobilni_fokus_v1', '1');
    inicijalizirajDijagnostikuMobilnogFokusa({ okruzenje: 'development' });
    expect(dijagnostikaMobilnogFokusaAktivna()).toBe(true);
    const api = (window as unknown as { __kaladontMobilniFokus?: { status: () => { aktivna: boolean } } })
      .__kaladontMobilniFokus;
    expect(api?.status().aktivna).toBe(true);
  });
});
