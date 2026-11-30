import { describe, expect, it } from 'vitest';
import { TRAJANJE_TOASTA_NAGRADE_MS } from 'zajednicko';
import {
  istekToastaNagrade,
  nastaviToastNagradeNakonFokusa,
  pauzirajToastNagradeZaFokus,
  praznoStanjeToastaNagrade,
  prijaviSadrzajToastaNagrade,
  toastNagradeJeVidljiv,
} from './toast-nagrade-poteza.js';

const sadrzaj = {
  retci: [{ vrsta: 'kategorija' as const, tekst: 'Bravo! Odigrao si dugu riječ!' }],
};
const kolekcija = {
  retci: [{ vrsta: 'kolekcija' as const, tekst: 'Riječ ‘x’ dodana je u tvoju kolekciju!' }],
};

describe('kontroler toast-a nagrade', () => {
  it('prikazuje odmah izvan mobilnog fokusa i traje 5 s', () => {
    const t0 = 1_000;
    const stanje = prijaviSadrzajToastaNagrade(praznoStanjeToastaNagrade(), sadrzaj, false, t0);
    expect(toastNagradeJeVidljiv(stanje)).toBe(true);
    expect(stanje.istekMs).toBe(t0 + TRAJANJE_TOASTA_NAGRADE_MS);
    expect(istekToastaNagrade(stanje, t0 + TRAJANJE_TOASTA_NAGRADE_MS - 1).sadrzaj).not.toBeNull();
    expect(istekToastaNagrade(stanje, t0 + TRAJANJE_TOASTA_NAGRADE_MS).sadrzaj).toBeNull();
  });

  it('odgađa prikaz dok traje mobilni fokus, pa kreće 5 s po izlasku', () => {
    const t0 = 2_000;
    let stanje = prijaviSadrzajToastaNagrade(praznoStanjeToastaNagrade(), sadrzaj, true, t0);
    expect(toastNagradeJeVidljiv(stanje)).toBe(false);
    expect(stanje.sakrivenZbogFokusa).toBe(true);

    stanje = nastaviToastNagradeNakonFokusa(stanje, t0 + 800);
    expect(toastNagradeJeVidljiv(stanje)).toBe(true);
    expect(stanje.istekMs).toBe(t0 + 800 + TRAJANJE_TOASTA_NAGRADE_MS);
  });

  it('pri ponovnom fokusu sakriva toast i nastavlja preostalo vrijeme', () => {
    const t0 = 5_000;
    let stanje = prijaviSadrzajToastaNagrade(praznoStanjeToastaNagrade(), sadrzaj, false, t0);
    stanje = pauzirajToastNagradeZaFokus(stanje, t0 + 2_000);
    expect(toastNagradeJeVidljiv(stanje)).toBe(false);
    expect(stanje.pauziranoPreostaloMs).toBe(TRAJANJE_TOASTA_NAGRADE_MS - 2_000);

    stanje = nastaviToastNagradeNakonFokusa(stanje, t0 + 3_000);
    expect(toastNagradeJeVidljiv(stanje)).toBe(true);
    expect(stanje.istekMs).toBe(t0 + 3_000 + (TRAJANJE_TOASTA_NAGRADE_MS - 2_000));
  });

  it('nova nagrada tijekom fokusa resetira trajanje na punih 5 s', () => {
    const t0 = 10_000;
    let stanje = prijaviSadrzajToastaNagrade(praznoStanjeToastaNagrade(), sadrzaj, false, t0);
    stanje = pauzirajToastNagradeZaFokus(stanje, t0 + 1_000);
    stanje = prijaviSadrzajToastaNagrade(stanje, kolekcija, true, t0 + 1_500);
    expect(stanje.sadrzaj?.retci).toEqual([
      { vrsta: 'kolekcija', tekst: 'Riječ ‘x’ dodana je u tvoju kolekciju!' },
      { vrsta: 'kategorija', tekst: 'Bravo! Odigrao si dugu riječ!' },
    ]);
    expect(stanje.osvjezenTijekomFokusa).toBe(true);

    stanje = nastaviToastNagradeNakonFokusa(stanje, t0 + 2_000);
    expect(stanje.istekMs).toBe(t0 + 2_000 + TRAJANJE_TOASTA_NAGRADE_MS);
  });

  it('reset na prazno stanje čisti toast pri novoj partiji', () => {
    const stanje = prijaviSadrzajToastaNagrade(praznoStanjeToastaNagrade(), sadrzaj, false, 0);
    expect(praznoStanjeToastaNagrade()).toEqual({
      sadrzaj: null,
      sakrivenZbogFokusa: false,
      istekMs: null,
      pauziranoPreostaloMs: null,
      osvjezenTijekomFokusa: false,
    });
    expect(toastNagradeJeVidljiv(stanje)).toBe(true);
  });
});
