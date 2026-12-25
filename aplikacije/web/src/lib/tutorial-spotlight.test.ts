import { describe, expect, it } from 'vitest';
import {
  odrediPolozajKarticeUzCilj,
  odrediStrelicuDoCilja,
  okvirIzPravokutnika,
  pravokutniciSePreklapaju,
  spojiBliskeOkvire,
  unijaPravokutnika,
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

  it('ne reže cilj koji dodiruje rub viewporta', () => {
    expect(
      okvirIzPravokutnika(
        { top: 640, left: 0, width: 390, height: 44 },
        { width: 390, height: 844 },
      ),
    ).toEqual({ top: 632, left: 0, width: 390, height: 60, spreman: true });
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

  it('spaja trenutnu riječ i unos u jedan tijesan okvir', () => {
    expect(
      unijaPravokutnika([
        { top: 520, left: 400, width: 80, height: 36 },
        { top: 580, left: 200, width: 640, height: 56 },
        { top: 584, left: 860, width: 120, height: 48 },
      ]),
    ).toEqual({ top: 520, left: 200, width: 780, height: 116 });
  });

  it('na mobitelu ostavlja odvojene rupe za riječ i unos', () => {
    const rupe = spojiBliskeOkvire([
      { top: 354, left: 16, width: 358, height: 68, spreman: true },
      { top: 638, left: 0, width: 390, height: 60, spreman: true },
    ]);
    expect(rupe).toHaveLength(2);
  });

  it('na desktopu spaja blisku riječ i unos u jednu rupu', () => {
    const rupe = spojiBliskeOkvire([
      { top: 356, left: 586, width: 106, height: 70, spreman: true },
      { top: 448, left: 166, width: 676, height: 72, spreman: true },
      { top: 448, left: 882, width: 232, height: 72, spreman: true },
    ]);
    expect(rupe).toHaveLength(1);
    expect(rupe[0]?.top).toBe(356);
    expect(rupe[0]?.left).toBe(166);
  });

  it('na uskom ekranu stavlja karticu iznad rupe unosa', () => {
    const polozaj = odrediPolozajKarticeUzCilj({
      kartica: { width: 320, height: 180 },
      okvir: { top: 560, left: 16, width: 358, height: 220, spreman: true },
      viewport: { width: 390, height: 844 },
      preferirajIznad: true,
    });
    expect(polozaj).not.toBeNull();
    expect(polozaj!.top + 180).toBeLessThanOrEqual(560 - 12);
  });

  it('vodi strelicu od kartice do središta ciljne tipke', () => {
    const strelica = odrediStrelicuDoCilja({
      kartica: { top: 80, left: 40, width: 300, height: 160 },
      cilj: { top: 520, left: 300, width: 56, height: 56 },
    });
    expect(strelica).not.toBeNull();
    expect(strelica!.y1).toBeGreaterThan(80 + 160 - 1);
    expect(strelica!.y2).toBeGreaterThan(strelica!.y1);
    expect(Math.abs(strelica!.x2 - 328)).toBeLessThan(20);
    expect(Math.abs(strelica!.y2 - 548)).toBeLessThan(20);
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
