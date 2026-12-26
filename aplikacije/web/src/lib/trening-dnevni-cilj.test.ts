import { describe, expect, it } from 'vitest';
import {
  dnevniCiljIspunjenZaPrikaz,
  igracIdZaLokalniDnevniCilj,
  oznaciLokalniDnevniCiljTreninga,
  procitajIgracIdZaAktivnuSesiju,
  procitajLokalniDnevniCiljTreninga,
  zapamtiIgracIdZaAktivnuSesiju,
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
    expect(procitajLokalniDnevniCiljTreninga(pohrana, 'igrac-a', danas)).toBe(false);
    oznaciLokalniDnevniCiljTreninga(pohrana, 'igrac-a', danas);
    expect(procitajLokalniDnevniCiljTreninga(pohrana, 'igrac-a', danas)).toBe(true);
    expect(procitajLokalniDnevniCiljTreninga(pohrana, 'igrac-b', danas)).toBe(false);
    const sutra = new Date('2026-12-27T12:00:00.000Z');
    expect(procitajLokalniDnevniCiljTreninga(pohrana, 'igrac-a', sutra)).toBe(false);
  });

  it('serverski odgovor ima prednost pred lokalnim tragom', () => {
    expect(dnevniCiljIspunjenZaPrikaz({ serverski: null, lokalno: true })).toBe(true);
    expect(
      dnevniCiljIspunjenZaPrikaz({
        serverski: {
          lokalniDatum: '2026-12-26',
          ispunjen: false,
          xpBonusa: 50,
          upravoIspunjen: false,
          xpNominal: 0,
          xpAwarded: 0,
        },
        lokalno: true,
      }),
    ).toBe(false);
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

  it('čita lokalni trag i kad profil nije dostupan, ako je sesija već vezala igrača', () => {
    const pohrana = laznaPohrana();
    const danas = new Date('2026-12-26T12:00:00.000Z');
    zapamtiIgracIdZaAktivnuSesiju(pohrana, 'sesija.a', 'igrac-a');
    oznaciLokalniDnevniCiljTreninga(pohrana, 'igrac-a', danas);

    expect(procitajIgracIdZaAktivnuSesiju(pohrana, 'sesija.a')).toBe('igrac-a');
    expect(procitajIgracIdZaAktivnuSesiju(pohrana, 'sesija.b')).toBeNull();
    expect(
      igracIdZaLokalniDnevniCilj({
        profilIgracId: null,
        pohrana,
        token: 'sesija.a',
      }),
    ).toBe('igrac-a');
    expect(
      procitajLokalniDnevniCiljTreninga(
        pohrana,
        igracIdZaLokalniDnevniCilj({
          profilIgracId: null,
          pohrana,
          token: 'sesija.a',
        }),
        danas,
      ),
    ).toBe(true);
    expect(
      procitajLokalniDnevniCiljTreninga(
        pohrana,
        igracIdZaLokalniDnevniCilj({
          profilIgracId: null,
          pohrana,
          token: 'sesija.b',
        }),
        danas,
      ),
    ).toBe(false);
  });
});
