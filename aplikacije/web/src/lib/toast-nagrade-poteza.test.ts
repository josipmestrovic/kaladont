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
  retci: [{ vrsta: 'kategorija' as const, tekst: 'Bravo! Odigrana duga riječ!' }],
};
const kolekcijaA = {
  retci: [{ vrsta: 'kolekcija' as const, tekst: 'Riječ ‘pt’ dodana je u tvoju kolekciju!' }],
};
const kolekcijaB = {
  retci: [{ vrsta: 'kolekcija' as const, tekst: 'Riječ ‘carevina’ dodana je u tvoju kolekciju!' }],
};

describe('kontroler toast-a nagrade', () => {
  it('prikazuje odmah izvan mobilnog fokusa i nestaje nakon 5 s', () => {
    const t0 = 1_000;
    const stanje = prijaviSadrzajToastaNagrade(praznoStanjeToastaNagrade(), sadrzaj, false, t0, {
      noviPotez: true,
    });
    expect(toastNagradeJeVidljiv(stanje)).toBe(true);
    expect(stanje.istekMs).toBe(t0 + TRAJANJE_TOASTA_NAGRADE_MS);
    expect(istekToastaNagrade(stanje, t0 + TRAJANJE_TOASTA_NAGRADE_MS).sadrzaj).toBeNull();
  });

  it('novi potez zamjenjuje stari toast umjesto gomilanja', () => {
    let stanje = prijaviSadrzajToastaNagrade(praznoStanjeToastaNagrade(), kolekcijaA, false, 0, {
      noviPotez: true,
    });
    stanje = prijaviSadrzajToastaNagrade(stanje, kolekcijaB, false, 100, { noviPotez: true });
    expect(stanje.sadrzaj?.retci).toEqual([
      { vrsta: 'kolekcija', tekst: 'Riječ ‘carevina’ dodana je u tvoju kolekciju!' },
    ]);
  });

  it('isti potez spaja kasnu kolekciju u postojeći toast', () => {
    let stanje = prijaviSadrzajToastaNagrade(praznoStanjeToastaNagrade(), sadrzaj, false, 0, {
      noviPotez: true,
    });
    stanje = prijaviSadrzajToastaNagrade(stanje, kolekcijaB, false, 50, { noviPotez: false });
    expect(stanje.sadrzaj?.retci).toEqual([
      { vrsta: 'kolekcija', tekst: 'Riječ ‘carevina’ dodana je u tvoju kolekciju!' },
      { vrsta: 'kategorija', tekst: 'Bravo! Odigrana duga riječ!' },
    ]);
  });

  it('odgađa prikaz dok traje mobilni fokus', () => {
    const t0 = 2_000;
    let stanje = prijaviSadrzajToastaNagrade(praznoStanjeToastaNagrade(), sadrzaj, true, t0, {
      noviPotez: true,
    });
    expect(toastNagradeJeVidljiv(stanje)).toBe(false);
    stanje = nastaviToastNagradeNakonFokusa(stanje, t0 + 800);
    expect(toastNagradeJeVidljiv(stanje)).toBe(true);
    expect(stanje.istekMs).toBe(t0 + 800 + TRAJANJE_TOASTA_NAGRADE_MS);
  });

  it('pri ponovnom fokusu sakriva toast i nastavlja preostalo vrijeme', () => {
    const t0 = 5_000;
    let stanje = prijaviSadrzajToastaNagrade(praznoStanjeToastaNagrade(), sadrzaj, false, t0, {
      noviPotez: true,
    });
    stanje = pauzirajToastNagradeZaFokus(stanje, t0 + 2_000);
    expect(toastNagradeJeVidljiv(stanje)).toBe(false);
    stanje = nastaviToastNagradeNakonFokusa(stanje, t0 + 3_000);
    expect(stanje.istekMs).toBe(t0 + 3_000 + (TRAJANJE_TOASTA_NAGRADE_MS - 2_000));
  });
});
