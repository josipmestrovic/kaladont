import { describe, expect, it } from 'vitest';
import {
  odrediPolozajKarticeUzCilj,
  okvirIzPravokutnika,
  pravokutniciSePreklapaju,
} from './tutorial-spotlight.js';

describe('tutorial spotlight geometrija', () => {
  it('gradi rupu s paddingom unutar viewporta', () => {
    expect(
      okvirIzPravokutnika(
        { top: 40, left: 20, width: 120, height: 140 },
        { width: 390, height: 844 },
      ),
    ).toEqual({ top: 32, left: 12, width: 136, height: 156, spreman: true });
  });

  it('ne označava rupu spremnom kad cilj nema veličinu', () => {
    expect(
      okvirIzPravokutnika(
        { top: 10, left: 10, width: 0, height: 80 },
        { width: 390, height: 844 },
      ).spreman,
    ).toBe(false);
  });

  it('ostavlja karticu na sredini kad ne prekriva avatar', () => {
    expect(
      odrediPolozajKarticeUzCilj({
        kartica: { width: 320, height: 180 },
        okvir: { top: 24, left: 16, width: 140, height: 160, spreman: true },
        viewport: { width: 390, height: 844 },
      }),
    ).toBeNull();
  });

  it('pomiče karticu ispod avatara kad bi je sredina prekrila', () => {
    const polozaj = odrediPolozajKarticeUzCilj({
      kartica: { width: 300, height: 200 },
      okvir: { top: 220, left: 40, width: 160, height: 180, spreman: true },
      viewport: { width: 360, height: 640 },
    });
    expect(polozaj).not.toBeNull();
    expect(polozaj!.top).toBeGreaterThanOrEqual(220 + 180 + 12);
    expect(
      pravokutniciSePreklapaju(
        { top: polozaj!.top, left: polozaj!.left, width: 300, height: 200 },
        { top: 220, left: 40, width: 160, height: 180 },
        12,
      ),
    ).toBe(false);
  });
});
