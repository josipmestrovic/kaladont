import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  dijagnostikaViewportAktivna,
  inicijalizirajDijagnostikuViewporta,
  izracunajOdrezano,
  resetirajDijagnostikuViewportaZaTest,
  vidljiviOkvir,
  type RectViewporta,
  type VidljiviOkvir,
} from './dijagnostika-mobilni-viewport.js';

const vidljivo: VidljiviOkvir = { top: 0, bottom: 630, left: 0, right: 328 };
const dock: RectViewporta = { x: 0, y: 414, w: 328, h: 216 };

describe('izracunajOdrezano', () => {
  it('nije odrezano kad je dno docka na vidljivom rubu', () => {
    expect(izracunajOdrezano({ dock, vidljivo })).toBe(false);
  });

  it('jest odrezano kad dno docka padne ispod vidljivog ruba', () => {
    expect(izracunajOdrezano({
      dock: { x: 0, y: 451, w: 328, h: 216 },
      vidljivo,
    })).toBe(true);
  });

  it('nije odrezano kad dock nije u DOM-u', () => {
    expect(izracunajOdrezano({ dock: null, vidljivo })).toBe(false);
  });

  it('nije odrezano kad dock nema površinu', () => {
    expect(izracunajOdrezano({ dock: { ...dock, h: 0 }, vidljivo })).toBe(false);
  });
});

describe('vidljiviOkvir', () => {
  it('bez tipkovnice reže dno na clientHeight iako VV javlja 667', () => {
    const okvir = vidljiviOkvir({
      innerWidth: 328,
      innerHeight: 667,
      layoutClientHeight: 630,
      vv: { height: 667, width: 328, offsetTop: 0, offsetLeft: 0 },
    });
    expect(okvir.bottom).toBe(630);
  });

  it('traka na vrhu reže rub offsetTop + visina', () => {
    const okvir = vidljiviOkvir({
      innerWidth: 328,
      innerHeight: 667,
      layoutClientHeight: 630,
      vv: { height: 630, width: 328, offsetTop: 37, offsetLeft: 0 },
    });
    expect(okvir.bottom).toBe(630);
  });

  it('otvorena tipkovnica zadržava visualViewport', () => {
    const okvir = vidljiviOkvir({
      innerWidth: 328,
      innerHeight: 700,
      layoutClientHeight: 300,
      vv: { height: 320, width: 328, offsetTop: 40, offsetLeft: 0 },
    });
    expect(okvir.bottom).toBe(360);
  });
});

describe('dijagnostikaViewportAktivna', () => {
  const ls = new Map<string, string>();

  beforeEach(() => {
    resetirajDijagnostikuViewportaZaTest();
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
  });

  afterEach(() => {
    resetirajDijagnostikuViewportaZaTest();
    vi.unstubAllGlobals();
  });

  it('staging i opt-in su aktivni bez prethodne inicijalizacije iz layouta', () => {
    ls.set('kaladont_dijagnostika_viewport_v1', '1');
    expect(dijagnostikaViewportAktivna()).toBe(false);
    inicijalizirajDijagnostikuViewporta({ okruzenje: 'staging' });
    expect(dijagnostikaViewportAktivna()).toBe(true);
  });
});
