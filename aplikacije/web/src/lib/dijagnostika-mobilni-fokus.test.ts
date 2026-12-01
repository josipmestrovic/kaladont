import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  dijagnostikaMobilnogFokusaAktivna,
  inicijalizirajDijagnostikuMobilnogFokusa,
  oznaciPotezCovjekaZavrsen,
  resetirajDijagnostikuMobilnogFokusaZaTest,
  resetirajPrviPotezCovjekaZaPartiju,
  snimiLayoutMobilnogFokusa,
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

  it('snimiLayout bez opt-ina ne mjeri bounding rectove', () => {
    inicijalizirajDijagnostikuMobilnogFokusa({ okruzenje: 'development' });
    const getBoundingClientRect = vi.fn(() => ({ x: 1, y: 2, width: 3, height: 4 }));
    const el = { getBoundingClientRect } as unknown as Element;
    expect(snimiLayoutMobilnogFokusa({ forma: el, input: el })).toEqual({});
    expect(getBoundingClientRect).not.toHaveBeenCalled();
  });

  it('prviPotezCovjeka se resetira po partiji i gasi tek nakon završetka', () => {
    ls.set('kaladont_dijagnostika_mobilni_fokus_v1', '1');
    inicijalizirajDijagnostikuMobilnogFokusa({ okruzenje: 'development' });
    resetirajPrviPotezCovjekaZaPartiju('p1');
    zabiljeziMobilniFokus('autofokus_zahtjev');
    const api = (
      window as unknown as {
        __kaladontMobilniFokus?: { izvezi: () => string };
      }
    ).__kaladontMobilniFokus;
    const prvi = JSON.parse(api!.izvezi()) as { zapisi: Array<{ prviPotezCovjeka?: boolean }> };
    expect(prvi.zapisi.at(-1)?.prviPotezCovjeka).toBe(true);

    oznaciPotezCovjekaZavrsen();
    zabiljeziMobilniFokus('layout');
    const drugi = JSON.parse(api!.izvezi()) as { zapisi: Array<{ prviPotezCovjeka?: boolean }> };
    expect(drugi.zapisi.at(-1)?.prviPotezCovjeka).toBe(false);

    resetirajPrviPotezCovjekaZaPartiju('p2');
    zabiljeziMobilniFokus('autofokus_zahtjev');
    const treci = JSON.parse(api!.izvezi()) as { zapisi: Array<{ prviPotezCovjeka?: boolean }> };
    expect(treci.zapisi.at(-1)?.prviPotezCovjeka).toBe(true);
  });
});
