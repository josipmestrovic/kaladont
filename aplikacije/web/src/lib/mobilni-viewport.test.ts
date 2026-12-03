import { describe, expect, it } from 'vitest';
import {
  izracunajMobilniViewport,
  jeZumiranViewport,
} from './mobilni-viewport.js';

describe('izracunajMobilniViewport', () => {
  it('C03: usableHeight = visualBottom - hostTop', () => {
    const s = izracunajMobilniViewport({
      vvHeight: 500,
      vvWidth: 360,
      vvOffsetTop: 100,
      vvOffsetLeft: 0,
      vvScale: 1,
      innerHeight: 800,
      innerWidth: 360,
      hostTop: 120,
    });
    expect(s.visualBottom).toBe(600);
    expect(s.usableHeight).toBe(480);
  });

  it('C03: host iznad vidljivog VV (hostTop < offsetTop) ne gubi sadržaj krivo', () => {
    const s = izracunajMobilniViewport({
      vvHeight: 400,
      vvWidth: 360,
      vvOffsetTop: 200,
      vvOffsetLeft: 0,
      vvScale: 1,
      innerHeight: 800,
      innerWidth: 360,
      hostTop: 80,
    });
    // visualBottom 600 - hostTop 80 = 520 (uključuje područje iznad offsetTop)
    expect(s.usableHeight).toBe(520);
  });

  it('C03: fallback bez VisualViewport', () => {
    const s = izracunajMobilniViewport({
      vvHeight: null,
      vvWidth: null,
      vvOffsetTop: null,
      vvOffsetLeft: null,
      vvScale: null,
      innerHeight: 700,
      innerWidth: 360,
      hostTop: 100,
    });
    expect(s.usableHeight).toBe(600);
    expect(s.offsetTop).toBe(0);
  });

  it('C03: paddingBottom se oduzima jednom; safe-area ostaje CSS', () => {
    const s = izracunajMobilniViewport({
      vvHeight: 500,
      vvWidth: 360,
      vvOffsetTop: 0,
      vvOffsetLeft: 0,
      vvScale: 1,
      innerHeight: 700,
      innerWidth: 360,
      hostTop: 100,
      paddingBottom: 16,
    });
    expect(s.usableHeight).toBe(384);
  });

  it('C03: zoom nije dokaz tipkovnice — samo zastavica scale', () => {
    expect(jeZumiranViewport(1)).toBe(false);
    expect(jeZumiranViewport(1.15)).toBe(true);
  });
});
