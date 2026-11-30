import { describe, expect, it } from 'vitest';
import { TRAJANJE_TOASTA_NAGRADE_MS } from 'zajednicko';
import type { FeedbackPrihvacenogPoteza } from './feedback-prihvacenog-poteza.js';
import {
  istekToastaNagrade,
  nastaviToastNagradeNakonFokusa,
  pauzirajToastNagradeZaFokus,
  praznoStanjeToastaNagrade,
  prijaviFeedbackToastaNagrade,
  toastNagradeJeVidljiv,
} from './toast-nagrade-poteza.js';

const feedback = (dogadajId: string, tekst: string): FeedbackPrihvacenogPoteza => ({
  dogadajId,
  sadrzaj: { retci: [{ vrsta: 'kategorija', tekst }] },
});

describe('kontroler toast-a nagrade', () => {
  it('prikazuje odmah izvan mobilnog fokusa i nestaje nakon 5 s', () => {
    const t0 = 1_000;
    const stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      feedback('d1', 'Bravo! Odigrana duga riječ!'),
      false,
      t0,
    );
    expect(toastNagradeJeVidljiv(stanje)).toBe(true);
    expect(stanje.istekMs).toBe(t0 + TRAJANJE_TOASTA_NAGRADE_MS);
    expect(istekToastaNagrade(stanje, t0 + TRAJANJE_TOASTA_NAGRADE_MS).sadrzaj).toBeNull();
  });

  it('novi dogadajId zamjenjuje stari toast', () => {
    let stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      feedback('d1', 'Riječ ‘pt’ dodana je u tvoju kolekciju!'),
      false,
      0,
    );
    stanje = prijaviFeedbackToastaNagrade(
      stanje,
      {
        dogadajId: 'd2',
        sadrzaj: {
          retci: [{ vrsta: 'kolekcija', tekst: 'Riječ ‘carevina’ dodana je u tvoju kolekciju!' }],
        },
      },
      false,
      100,
    );
    expect(stanje.sadrzaj?.retci).toEqual([
      { vrsta: 'kolekcija', tekst: 'Riječ ‘carevina’ dodana je u tvoju kolekciju!' },
    ]);
    expect(stanje.dogadajId).toBe('d2');
    expect(stanje.istekMs).toBe(100 + TRAJANJE_TOASTA_NAGRADE_MS);
  });

  it('ponovljeni dogadajId ne resetira trajanje niti mijenja sadržaj', () => {
    const t0 = 1_000;
    let stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      feedback('isti', 'Bravo! Odigrana duga riječ!'),
      false,
      t0,
    );
    const istekPrije = stanje.istekMs;
    stanje = prijaviFeedbackToastaNagrade(
      stanje,
      feedback('isti', 'Bravo! Odigrana jako rijetka riječ!'),
      false,
      t0 + 2_000,
    );
    expect(stanje.istekMs).toBe(istekPrije);
    expect(stanje.sadrzaj?.retci[0]?.tekst).toBe('Bravo! Odigrana duga riječ!');
  });

  it('odgađa prikaz dok traje mobilni fokus', () => {
    const t0 = 2_000;
    let stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      feedback('d1', 'Bravo! Odigrana duga riječ!'),
      true,
      t0,
    );
    expect(toastNagradeJeVidljiv(stanje)).toBe(false);
    stanje = nastaviToastNagradeNakonFokusa(stanje, t0 + 800);
    expect(toastNagradeJeVidljiv(stanje)).toBe(true);
    expect(stanje.istekMs).toBe(t0 + 800 + TRAJANJE_TOASTA_NAGRADE_MS);
  });

  it('pri ponovnom fokusu sakriva toast i nastavlja preostalo vrijeme', () => {
    const t0 = 5_000;
    let stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      feedback('d1', 'Bravo! Odigrana duga riječ!'),
      false,
      t0,
    );
    stanje = pauzirajToastNagradeZaFokus(stanje, t0 + 2_000);
    expect(toastNagradeJeVidljiv(stanje)).toBe(false);
    stanje = nastaviToastNagradeNakonFokusa(stanje, t0 + 3_000);
    expect(stanje.istekMs).toBe(t0 + 3_000 + (TRAJANJE_TOASTA_NAGRADE_MS - 2_000));
  });
});
