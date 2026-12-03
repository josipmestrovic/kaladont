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
  zabiljeziDogadajToastaBezPrikaza,
} from './toast-nagrade-poteza.js';

const feedback = (dogadajId: string, tekst: string): FeedbackPrihvacenogPoteza => ({
  dogadajId,
  sadrzaj: { retci: [{ vrsta: 'kategorija', tekst }] },
});

describe('kontroler toast-a nagrade', () => {
  it('prikazuje odmah izvan mobilnog fokusa i nestaje nakon 5 s', () => {
    const vidjeni = new Set<string>();
    const t0 = 1_000;
    const stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      feedback('d1', 'Bravo! Odigrana duga riječ!'),
      false,
      t0,
      vidjeni,
    );
    expect(toastNagradeJeVidljiv(stanje)).toBe(true);
    expect(stanje.istekMs).toBe(t0 + TRAJANJE_TOASTA_NAGRADE_MS);
    expect(istekToastaNagrade(stanje, t0 + TRAJANJE_TOASTA_NAGRADE_MS).sadrzaj).toBeNull();
  });

  it('novi dogadajId zamjenjuje stari toast', () => {
    const vidjeni = new Set<string>();
    let stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      feedback('d1', 'Riječ ‘pt’ dodana je u tvoju kolekciju!'),
      false,
      0,
      vidjeni,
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
      vidjeni,
    );
    expect(stanje.sadrzaj?.retci).toEqual([
      { vrsta: 'kolekcija', tekst: 'Riječ ‘carevina’ dodana je u tvoju kolekciju!' },
    ]);
    expect(stanje.dogadajId).toBe('d2');
    expect(stanje.istekMs).toBe(100 + TRAJANJE_TOASTA_NAGRADE_MS);
  });

  it('ponovljeni dogadaj tijekom prikaza ne produljuje trajanje', () => {
    const vidjeni = new Set<string>();
    const t0 = 1_000;
    let stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      feedback('isti', 'Bravo! Odigrana duga riječ!'),
      false,
      t0,
      vidjeni,
    );
    const istekPrije = stanje.istekMs;
    stanje = prijaviFeedbackToastaNagrade(
      stanje,
      feedback('isti', 'Bravo! Odigrana jako rijetka riječ!'),
      false,
      t0 + 2_000,
      vidjeni,
    );
    expect(stanje.istekMs).toBe(istekPrije);
    expect(stanje.sadrzaj?.retci[0]?.tekst).toBe('Bravo! Odigrana duga riječ!');
  });

  it('ponovljeni dogadaj nakon nestanka toasta ne prikazuje ga ponovno', () => {
    const vidjeni = new Set<string>();
    const t0 = 1_000;
    let stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      feedback('isti', 'Bravo! Odigrana duga riječ!'),
      false,
      t0,
      vidjeni,
    );
    stanje = istekToastaNagrade(stanje, t0 + TRAJANJE_TOASTA_NAGRADE_MS);
    expect(stanje.sadrzaj).toBeNull();
    expect(stanje.dogadajId).toBeNull();

    stanje = prijaviFeedbackToastaNagrade(
      stanje,
      feedback('isti', 'Bravo! Odigrana duga riječ!'),
      false,
      t0 + TRAJANJE_TOASTA_NAGRADE_MS + 500,
      vidjeni,
    );
    expect(stanje.sadrzaj).toBeNull();
    expect(toastNagradeJeVidljiv(stanje)).toBe(false);
  });

  it('novi legitimni potez normalno prikazuje novu obavijest', () => {
    const vidjeni = new Set<string>();
    const t0 = 1_000;
    let stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      feedback('potez-1', 'Prihvaćena riječ +5 XP'),
      false,
      t0,
      vidjeni,
    );
    stanje = istekToastaNagrade(stanje, t0 + TRAJANJE_TOASTA_NAGRADE_MS);
    expect(stanje.sadrzaj).toBeNull();

    const t1 = t0 + TRAJANJE_TOASTA_NAGRADE_MS + 1_000;
    stanje = prijaviFeedbackToastaNagrade(
      stanje,
      feedback('potez-2', 'Bravo! Odigrana duga riječ donijela ti je +10 XP'),
      false,
      t1,
      vidjeni,
    );
    expect(toastNagradeJeVidljiv(stanje)).toBe(true);
    expect(stanje.dogadajId).toBe('potez-2');
    expect(stanje.istekMs).toBe(t1 + TRAJANJE_TOASTA_NAGRADE_MS);
    expect(stanje.sadrzaj?.retci[0]?.tekst).toBe(
      'Bravo! Odigrana duga riječ donijela ti je +10 XP',
    );
  });

  it('očisti evidenciju pri promjeni partije — isti dogadajId smije ponovno', () => {
    let vidjeni = new Set<string>();
    let stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      feedback('isti', 'Bravo! Odigrana duga riječ!'),
      false,
      0,
      vidjeni,
    );
    stanje = istekToastaNagrade(stanje, TRAJANJE_TOASTA_NAGRADE_MS);
    vidjeni = new Set<string>();
    stanje = prijaviFeedbackToastaNagrade(
      stanje,
      feedback('isti', 'Bravo! Odigrana duga riječ!'),
      false,
      10_000,
      vidjeni,
    );
    expect(toastNagradeJeVidljiv(stanje)).toBe(true);
    expect(stanje.dogadajId).toBe('isti');
  });

  it('odgađa prikaz dok traje mobilni fokus', () => {
    const vidjeni = new Set<string>();
    const t0 = 2_000;
    let stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      feedback('d1', 'Bravo! Odigrana duga riječ!'),
      true,
      t0,
      vidjeni,
    );
    expect(toastNagradeJeVidljiv(stanje)).toBe(false);
    stanje = nastaviToastNagradeNakonFokusa(stanje, t0 + 800);
    expect(toastNagradeJeVidljiv(stanje)).toBe(true);
    expect(stanje.istekMs).toBe(t0 + 800 + TRAJANJE_TOASTA_NAGRADE_MS);
  });

  it('pri ponovnom fokusu sakriva toast i nastavlja preostalo vrijeme', () => {
    const vidjeni = new Set<string>();
    const t0 = 5_000;
    let stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      feedback('d1', 'Bravo! Odigrana duga riječ!'),
      false,
      t0,
      vidjeni,
    );
    stanje = pauzirajToastNagradeZaFokus(stanje, t0 + 2_000);
    expect(toastNagradeJeVidljiv(stanje)).toBe(false);
    stanje = nastaviToastNagradeNakonFokusa(stanje, t0 + 3_000);
    expect(stanje.istekMs).toBe(t0 + 3_000 + (TRAJANJE_TOASTA_NAGRADE_MS - 2_000));
  });

  it('C07 potiskivanje bilježi dogadajId bez sadržaja; izlazak ne briše novi desktop toast', () => {
    const vidjeni = new Set<string>();
    expect(zabiljeziDogadajToastaBezPrikaza(feedback('mob-1', 'Sakrij'), vidjeni)).toBe(true);
    expect(vidjeni.has('mob-1')).toBe(true);
    expect(zabiljeziDogadajToastaBezPrikaza(feedback('mob-1', 'Sakrij'), vidjeni)).toBe(false);

    const prazno = praznoStanjeToastaNagrade();
    // Ponovni isti ID nakon potiskivanja ne enqueuea.
    const nakonDuplikata = prijaviFeedbackToastaNagrade(
      prazno,
      feedback('mob-1', 'Ne smije'),
      false,
      10_000,
      vidjeni,
    );
    expect(nakonDuplikata.sadrzaj).toBeNull();

    // Novi desktop događaj nakon izlaska prolazi normalno.
    const desktop = prijaviFeedbackToastaNagrade(
      prazno,
      feedback('desk-1', 'Bravo!'),
      false,
      11_000,
      vidjeni,
    );
    expect(toastNagradeJeVidljiv(desktop)).toBe(true);
    expect(desktop.sadrzaj?.retci[0]?.tekst).toBe('Bravo!');
  });
});
