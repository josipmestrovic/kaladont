import { describe, expect, it } from 'vitest';
import { prvaDva } from 'zajednicko';
import { ZADANA_KONFIGURACIJA_BOTA } from '../src/bot/konfiguracija-bota.js';
import { razrijesiProfilBota } from '../src/bot/profili-bota.js';
import {
  jeKonfiguracijaPocetnika,
  konfiguracijaZaPotezPocetnika,
  MIN_NASTAVAKA_STEDNJE,
  primijeniStednjuPocetnika,
  rijecStediIgraca,
  sljedeciAktivniSudionik,
  sprijeciIzbacivanjeCovjeka,
  type RjecnikZaStednju,
} from '../src/bot/stednja-pocetnika.js';

function rjecnikIz(oblici: Record<string, number>): RjecnikZaStednju {
  const rijeci = Object.keys(oblici);
  return {
    igriviKandidati(prefiks) {
      return rijeci.filter((rijec) => prvaDva(rijec) === prefiks);
    },
    grupeZa(rijec) {
      return [`g:${rijec}`];
    },
    frekvencijaZa(rijec) {
      return oblici[rijec] ?? 0;
    },
  };
}

describe('štednja Početnik bota', () => {
  const pocetnik = razrijesiProfilBota('pocetnik').konfiguracija;

  it('prepoznaje Početnik poluge i diže ih na Iskusni kad je sljedeći bot', () => {
    expect(jeKonfiguracijaPocetnika(pocetnik)).toBe(true);
    expect(jeKonfiguracijaPocetnika(ZADANA_KONFIGURACIJA_BOTA)).toBe(false);
    const kaoIskusni = konfiguracijaZaPotezPocetnika(pocetnik, false);
    expect(kaoIskusni.vjerojatnostAgresivnosti).toBe(0.3);
    expect(konfiguracijaZaPotezPocetnika(pocetnik, true)).toBe(pocetnik);
  });

  it('računa sljedećeg aktivnog po sjedalima', () => {
    const sudionici = [
      { igracId: 'covjek', upravljac: 'covjek' as const, aktivan: true },
      { igracId: 'bot1', upravljac: 'bot' as const, aktivan: true },
      { igracId: 'bot2', upravljac: 'bot' as const, aktivan: true },
    ];
    expect(sljedeciAktivniSudionik(sudionici, 'bot1')?.igracId).toBe('bot2');
    expect(sljedeciAktivniSudionik(sudionici, 'bot2')?.upravljac).toBe('covjek');
  });

  it('odbija mrtvo slovo, premalo nastavaka, rijetke nastavke i kaladont', () => {
    const r = rjecnikIz({
      mrtva: 200,
      uskaa: 200,
      ka11: 80,
      rijec: 200,
      ec1: 1,
      ec2: 1,
      ec3: 1,
      dobra: 200,
      ra1: 40,
      ra2: 40,
      ra3: 40,
    });
    expect(MIN_NASTAVAKA_STEDNJE).toBe(3);
    expect(rijecStediIgraca('mrtva', r, new Set(), pocetnik)).toBe(false);
    expect(rijecStediIgraca('uskaa', r, new Set(), pocetnik)).toBe(false);
    expect(rijecStediIgraca('rijec', r, new Set(), pocetnik)).toBe(false);
    expect(rijecStediIgraca('dobra', r, new Set(), pocetnik)).toBe(true);
    expect(rijecStediIgraca('kaladont', r, new Set(), pocetnik)).toBe(false);
  });

  it('protiv igrača zamjenjuje kaladont sigurnom riječi', () => {
    const r = rjecnikIz({
      kaladont: 100,
      dobra: 200,
      ra1: 40,
      ra2: 40,
      ra3: 40,
    });
    const zamjenaKa = primijeniStednjuPocetnika({
      odluka: { vrsta: 'rijec', rijec: 'kaladont', kategorija: 'kaladont' },
      kandidati: ['kaladont', 'dobra'],
      rjecnik: r,
      iskoristene: new Set(),
      konfig: pocetnik,
      zabraniKaladont: true,
    });
    expect(zamjenaKa).toEqual({ vrsta: 'rijec', rijec: 'dobra', kategorija: 'uobicajena' });
  });

  it('u tutorialu bot radije odustane nego da izbaci čovjeka', () => {
    const r = rjecnikIz({ mrtva: 10 });
    const odluka = sprijeciIzbacivanjeCovjeka({
      odluka: { vrsta: 'rijec', rijec: 'mrtva', kategorija: 'rijetka' },
      kandidati: ['mrtva'],
      rjecnik: r,
      iskoristene: new Set(),
    });
    expect(odluka).toEqual({ vrsta: 'odustani', razlog: 'nema_rijeci' });
  });
});
