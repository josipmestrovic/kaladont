import { describe, expect, it } from 'vitest';
import {
  dnevniCiljIspunjenZaPrikaz,
  oznaciLokalniDnevniCiljTreninga,
  procitajLokalniDnevniCiljTreninga,
} from './trening-dnevni-cilj.js';

function laznaPohrana(pocetno: Record<string, string> = {}) {
  const mapa = new Map(Object.entries(pocetno));
  return {
    getItem: (k: string) => mapa.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mapa.set(k, v);
    },
  };
}

describe('trening dnevni cilj lokalno', () => {
  it('pamti samo današnji zagrebački datum', () => {
    const pohrana = laznaPohrana();
    const danas = new Date('2026-12-26T12:00:00.000Z');
    expect(procitajLokalniDnevniCiljTreninga(pohrana, danas)).toBe(false);
    oznaciLokalniDnevniCiljTreninga(pohrana, danas);
    expect(procitajLokalniDnevniCiljTreninga(pohrana, danas)).toBe(true);
    const sutra = new Date('2026-12-27T12:00:00.000Z');
    expect(procitajLokalniDnevniCiljTreninga(pohrana, sutra)).toBe(false);
  });

  it('prikaz je ispunjen ako je serverski ili lokalni trag', () => {
    expect(dnevniCiljIspunjenZaPrikaz({ serverski: null, lokalno: true })).toBe(true);
    expect(
      dnevniCiljIspunjenZaPrikaz({
        serverski: {
          lokalniDatum: '2026-12-26',
          ispunjen: true,
          xpBonusa: 50,
          upravoIspunjen: false,
          xpNominal: 0,
          xpAwarded: 0,
        },
        lokalno: false,
      }),
    ).toBe(true);
  });
});
