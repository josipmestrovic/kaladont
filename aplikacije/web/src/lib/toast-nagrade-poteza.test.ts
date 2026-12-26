import { describe, expect, it } from 'vitest';
import { TRAJANJE_TOASTA_NAGRADE_MS, TRAJANJE_TOASTA_RIJECI_MS } from 'zajednicko';
import type { FeedbackPrihvacenogPoteza } from './feedback-prihvacenog-poteza.js';
import {
  istekToastaNagrade,
  nastaviToastNagradeNakonFokusa,
  pauzirajToastNagradeZaFokus,
  pauzirajToastNagradeZaKriticnu,
  postaviSpojeniToastNagrade,
  praznoStanjeToastaNagrade,
  prijaviFeedbackToastaNagrade,
  primijeniPotiskivanjeNaToastNagrade,
  nastaviToastNagradeNakonKriticne,
  skratiToastNagradeZaTipkanje,
  toastNagradeJeVidljiv,
  zabiljeziDogadajToastaBezPrikaza,
} from './toast-nagrade-poteza.js';

const feedback = (dogadajId: string, tekst: string): FeedbackPrihvacenogPoteza => ({
  dogadajId,
  sadrzaj: { retci: [{ vrsta: 'kategorija', tekst }] },
});

describe('kontroler toast-a nagrade', () => {
  it('prikazuje odmah izvan mobilnog fokusa i nestaje nakon 3 s za toast riječi', () => {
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
    expect(stanje.istekMs).toBe(t0 + TRAJANJE_TOASTA_RIJECI_MS);
    expect(istekToastaNagrade(stanje, t0 + TRAJANJE_TOASTA_RIJECI_MS).sadrzaj).toBeNull();
  });

  it('novi dogadajId batcha uzastopne kolekcije umjesto zamjene', () => {
    const vidjeni = new Set<string>();
    let stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      {
        dogadajId: 'd1',
        sadrzaj: {
          retci: [{ vrsta: 'kolekcija', tekst: 'Riječ ‘pt’ dodana je u tvoju kolekciju!' }],
        },
      },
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
      { vrsta: 'kolekcija', tekst: 'Nove riječi u kolekciji: 2' },
    ]);
    expect(stanje.dogadajId).toBe('d2');
    expect(stanje.istekMs).toBe(100 + TRAJANJE_TOASTA_RIJECI_MS);
  });

  it('uzastopni obični XP sažima u +N XP', () => {
    const vidjeni = new Set<string>();
    let stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      {
        dogadajId: 'p1',
        sadrzaj: { retci: [{ vrsta: 'potez', tekst: 'Prihvaćena riječ +10 XP' }] },
      },
      false,
      0,
      vidjeni,
    );
    stanje = prijaviFeedbackToastaNagrade(
      stanje,
      {
        dogadajId: 'p2',
        sadrzaj: { retci: [{ vrsta: 'potez', tekst: 'Prihvaćena riječ +10 XP' }] },
      },
      false,
      50,
      vidjeni,
    );
    stanje = prijaviFeedbackToastaNagrade(
      stanje,
      {
        dogadajId: 'p3',
        sadrzaj: { retci: [{ vrsta: 'potez', tekst: 'Prihvaćena riječ +10 XP' }] },
      },
      false,
      80,
      vidjeni,
    );
    expect(stanje.sadrzaj?.retci).toEqual([{ vrsta: 'potez', tekst: '+30 XP' }]);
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
    stanje = istekToastaNagrade(stanje, t0 + TRAJANJE_TOASTA_RIJECI_MS);
    expect(stanje.sadrzaj).toBeNull();
    expect(stanje.dogadajId).toBeNull();

    stanje = prijaviFeedbackToastaNagrade(
      stanje,
      feedback('isti', 'Bravo! Odigrana duga riječ!'),
      false,
      t0 + TRAJANJE_TOASTA_RIJECI_MS + 500,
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
    stanje = istekToastaNagrade(stanje, t0 + TRAJANJE_TOASTA_RIJECI_MS);
    expect(stanje.sadrzaj).toBeNull();

    const t1 = t0 + TRAJANJE_TOASTA_RIJECI_MS + 1_000;
    stanje = prijaviFeedbackToastaNagrade(
      stanje,
      feedback('potez-2', 'Bravo! Odigrana duga riječ donijela ti je +10 XP'),
      false,
      t1,
      vidjeni,
    );
    expect(toastNagradeJeVidljiv(stanje)).toBe(true);
    expect(stanje.dogadajId).toBe('potez-2');
    expect(stanje.istekMs).toBe(t1 + TRAJANJE_TOASTA_RIJECI_MS);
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
    stanje = istekToastaNagrade(stanje, TRAJANJE_TOASTA_RIJECI_MS);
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
    expect(stanje.istekMs).toBe(t0 + 800 + TRAJANJE_TOASTA_RIJECI_MS);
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
    expect(stanje.istekMs).toBe(t0 + 3_000 + (TRAJANJE_TOASTA_RIJECI_MS - 2_000));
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

  it('eliminacija i pobjeda se ne pauziraju u mobilnom fokusu i isteknu za 5 s', () => {
    const t0 = 1_000;
    let stanje = postaviSpojeniToastNagrade(
      praznoStanjeToastaNagrade(),
      {
        retci: [
          { vrsta: 'eliminacija', tekst: 'Bravo, izazvao si eliminaciju! +25 XP' },
          { vrsta: 'pobjeda', tekst: 'Pobjeda! +80 XP' },
        ],
      },
      'pobjeda:partija',
      t0,
    );
    expect(toastNagradeJeVidljiv(stanje)).toBe(true);
    expect(stanje.istekMs).toBe(t0 + TRAJANJE_TOASTA_NAGRADE_MS);
    stanje = pauzirajToastNagradeZaFokus(stanje, t0 + 2_000);
    expect(toastNagradeJeVidljiv(stanje)).toBe(true);
    expect(stanje.sakrivenZbogFokusa).toBe(false);
    expect(stanje.istekMs).toBe(t0 + TRAJANJE_TOASTA_NAGRADE_MS);
    expect(istekToastaNagrade(stanje, t0 + TRAJANJE_TOASTA_NAGRADE_MS).sadrzaj).toBeNull();
  });

  it('običan toast riječi i dalje se pauzira u fokusu', () => {
    const t0 = 4_000;
    let stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      feedback('rijec', 'Prihvaćena riječ +4 XP'),
      false,
      t0,
      new Set(),
    );
    stanje = pauzirajToastNagradeZaFokus(stanje, t0 + 1_000);
    expect(toastNagradeJeVidljiv(stanje)).toBe(false);
    expect(stanje.sakrivenZbogFokusa).toBe(true);
  });

  it('C07 skida redak riječi iz miješanog toasta i ostavlja eliminaciju', () => {
    const stanje = postaviSpojeniToastNagrade(
      praznoStanjeToastaNagrade(),
      {
        retci: [
          { vrsta: 'potez', tekst: 'Prihvaćena riječ +4 XP' },
          { vrsta: 'eliminacija', tekst: 'Bravo, izazvao si eliminaciju! +25 XP' },
        ],
      },
      'elim-xp:1',
      0,
    );
    const potisnuto = primijeniPotiskivanjeNaToastNagrade(stanje, true);
    expect(potisnuto.sadrzaj?.retci).toEqual([
      { vrsta: 'eliminacija', tekst: 'Bravo, izazvao si eliminaciju! +25 XP' },
    ]);
    expect(potisnuto.istekMs).toBe(stanje.istekMs);
  });

  it('eliminacija tijekom kritične veze ostaje sakrivena dok veza ne prođe', () => {
    const stanje = postaviSpojeniToastNagrade(
      praznoStanjeToastaNagrade(),
      { retci: [{ vrsta: 'eliminacija', tekst: 'Bravo, izazvao si eliminaciju! +25 XP' }] },
      'elim:1',
      1_000,
      undefined,
      true,
    );
    expect(toastNagradeJeVidljiv(stanje)).toBe(false);
    expect(stanje.sakrivenZbogKriticne).toBe(true);
    expect(stanje.sadrzaj?.retci[0]?.vrsta).toBe('eliminacija');
  });

  it('kritična obavijest sakrije nagradu i nakon nje nastavi preostalo vrijeme', () => {
    const t0 = 2_000;
    let stanje = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      feedback('k1', 'Prihvaćena riječ +4 XP'),
      false,
      t0,
      new Set(),
    );
    stanje = pauzirajToastNagradeZaKriticnu(stanje, t0 + 1_000);
    expect(toastNagradeJeVidljiv(stanje)).toBe(false);
    expect(stanje.sakrivenZbogKriticne).toBe(true);
    stanje = nastaviToastNagradeNakonKriticne(stanje, t0 + 1_500);
    expect(toastNagradeJeVidljiv(stanje)).toBe(true);
    expect(stanje.istekMs).toBe(t0 + 1_500 + (TRAJANJE_TOASTA_RIJECI_MS - 1_000));
  });

  it('dok igrač tipka, toast riječi skrati na 1,5 s; pobjeda ostaje', () => {
    const t0 = 1_000;
    let rijec = prijaviFeedbackToastaNagrade(
      praznoStanjeToastaNagrade(),
      {
        dogadajId: 'tip-1',
        sadrzaj: { retci: [{ vrsta: 'potez', tekst: 'Prihvaćena riječ +4 XP' }] },
      },
      false,
      t0,
      new Set(),
    );
    rijec = skratiToastNagradeZaTipkanje(rijec, t0 + 200);
    expect(rijec.istekMs).toBe(t0 + 200 + 1_500);

    const pobjeda = postaviSpojeniToastNagrade(
      praznoStanjeToastaNagrade(),
      { retci: [{ vrsta: 'pobjeda', tekst: 'Pobjeda! +50 XP' }] },
      'pobjeda:1',
      t0,
    );
    expect(skratiToastNagradeZaTipkanje(pobjeda, t0 + 200).istekMs).toBe(
      t0 + TRAJANJE_TOASTA_NAGRADE_MS,
    );
  });
});
