import { describe, expect, it } from 'vitest';
import { prvaDva } from 'zajednicko';
import { ZADANA_KONFIGURACIJA_BOTA } from '../src/bot/konfiguracija-bota.js';
import { razrijesiProfilBota } from '../src/bot/profili-bota.js';
import {
  izgradiIndeksSigurnostiPocetnika,
  oblikIzRjecnika,
  UpraviteljBrojacaSigurnosti,
} from '../src/bot/indeks-sigurnosti-pocetnika.js';
import {
  autorZadnjeRijeciJeCovjek,
  filtrirajKaLanacZaBota,
  jeKonfiguracijaPocetnika,
  jePocetnikPartije,
  kaLanacIzbacujeCovjeka,
  konfiguracijaZaPotezPocetnika,
  LJESTVICA_SIGURNOSTI_POCETNIKA,
  MIN_NASTAVAKA_STEDNJE,
  odaberiSigurnuRijecZaCovjeka,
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

function kontekst(oblici: Array<{ rijec: string; frekvencija: number }>) {
  const indeks = izgradiIndeksSigurnostiPocetnika(
    oblici.map((o) => oblikIzRjecnika(o.rijec, [`g:${o.rijec}`], o.frekvencija)),
    1,
  );
  const upravitelj = new UpraviteljBrojacaSigurnosti();
  const brojaci = upravitelj.create('p', indeks);
  const mapa = new Map(oblici.map((o) => [o.rijec, o.frekvencija]));
  return {
    indeks,
    brojaci,
    frekvencijaZa: (rijec: string) => mapa.get(rijec) ?? 0,
  };
}

const KA_NASTAVCI = [
  { rijec: 'kava', frekvencija: 200 },
  { rijec: 'kaza', frekvencija: 200 },
  { rijec: 'kama', frekvencija: 200 },
  { rijec: 'kapa', frekvencija: 200 },
  { rijec: 'kara', frekvencija: 200 },
];

const RA_NASTAVCI = [
  { rijec: 'rana', frekvencija: 200 },
  { rijec: 'raka', frekvencija: 200 },
  { rijec: 'rama', frekvencija: 200 },
];

describe('štednja Početnik bota', () => {
  const pocetnik = razrijesiProfilBota('pocetnik').konfiguracija;

  it('prepoznaje Početnik preko profileId i diže poluge na Iskusni kad je sljedeći bot', () => {
    expect(jePocetnikPartije('pocetnik', ZADANA_KONFIGURACIJA_BOTA)).toBe(true);
    expect(jePocetnikPartije('iskusni', pocetnik)).toBe(false);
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

  it('prepoznaje ka od čovjeka i sustavsku ka riječ', () => {
    const sudionici = [
      { igracId: 'covjek', upravljac: 'covjek' as const, aktivan: true },
      { igracId: 'bot', upravljac: 'bot' as const, aktivan: true },
    ];
    expect(autorZadnjeRijeciJeCovjek({
      zadnjaRijecIgracId: 'covjek',
      zadnjaRijecVrsta: 'rijec',
      sudionici,
    })).toBe(true);
    expect(autorZadnjeRijeciJeCovjek({
      zadnjaRijecIgracId: 'bot',
      zadnjaRijecVrsta: 'rijec',
      sudionici,
    })).toBe(false);
    expect(autorZadnjeRijeciJeCovjek({
      zadnjaRijecIgracId: null,
      zadnjaRijecVrsta: 'sustav_rijec',
      sudionici,
    })).toBe(false);
  });

  it('ljestvica ide 5-3-1 po pragu, zatim bilo koji nastavak', () => {
    expect(LJESTVICA_SIGURNOSTI_POCETNIKA).toEqual([
      { min: 5, prag: 'g100' },
      { min: 3, prag: 'g100' },
      { min: 1, prag: 'g100' },
      { min: 5, prag: 'g10' },
      { min: 3, prag: 'g10' },
      { min: 1, prag: 'g10' },
      { min: 5, prag: 'g1' },
      { min: 3, prag: 'g1' },
      { min: 1, prag: 'g1' },
      { min: 1, prag: 'svi' },
    ]);
  });

  it('protiv čovjeka dopušta poklon ka kad ka ima dovoljno čestih nastavaka', () => {
    const { indeks, brojaci, frekvencijaZa } = kontekst([
      { rijec: 'baka', frekvencija: 200 },
      ...KA_NASTAVCI,
    ]);
    const odluka = odaberiSigurnuRijecZaCovjeka({
      odluka: { vrsta: 'rijec', rijec: 'baka', kategorija: 'uobicajena' },
      kandidati: ['baka'],
      indeks,
      brojaci,
      iskoristene: new Set(),
      frekvencijaZa,
      konfig: pocetnik,
      rng: () => 0,
    });
    expect(odluka).toEqual({ vrsta: 'rijec', rijec: 'baka', kategorija: 'uobicajena' });
  });

  it('mrtvo slovo prema čovjeku vodi na predaju kad nema sigurne zamjene', () => {
    const { indeks, brojaci, frekvencijaZa } = kontekst([
      { rijec: 'cement', frekvencija: 200 },
    ]);
    const odluka = odaberiSigurnuRijecZaCovjeka({
      odluka: { vrsta: 'rijec', rijec: 'cement', kategorija: 'uobicajena' },
      kandidati: ['cement'],
      indeks,
      brojaci,
      iskoristene: new Set(),
      frekvencijaZa,
      konfig: pocetnik,
      rng: () => 0,
    });
    expect(odluka).toEqual({ vrsta: 'odustani', razlog: 'nema_rijeci' });
  });

  it('spušta ljestvicu i bira zamjenu s više čestih nastavaka', () => {
    const { indeks, brojaci, frekvencijaZa } = kontekst([
      { rijec: 'uska', frekvencija: 200 },
      { rijec: 'sir', frekvencija: 200 },
      { rijec: 'ir1a', frekvencija: 200 },
      { rijec: 'ir2a', frekvencija: 200 },
      { rijec: 'ir3a', frekvencija: 200 },
      { rijec: 'ir4a', frekvencija: 200 },
      { rijec: 'ir5a', frekvencija: 200 },
    ]);
    const odluka = odaberiSigurnuRijecZaCovjeka({
      odluka: { vrsta: 'rijec', rijec: 'uska', kategorija: 'uobicajena' },
      kandidati: ['uska', 'sir'],
      indeks,
      brojaci,
      iskoristene: new Set(),
      frekvencijaZa,
      konfig: pocetnik,
      rng: () => 0,
    });
    expect(odluka.vrsta).toBe('rijec');
    if (odluka.vrsta === 'rijec') expect(odluka.rijec).toBe('sir');
  });

  it('na ka od bota ne ostavlja kaladont ako je sljedeći čovjek, nego bira ka riječ', () => {
    const { indeks, brojaci, frekvencijaZa } = kontekst([
      { rijec: 'kava', frekvencija: 200 },
      { rijec: 'vaza', frekvencija: 200 },
      { rijec: 'vaga', frekvencija: 200 },
      { rijec: 'vaga2', frekvencija: 200 },
      { rijec: 'vana', frekvencija: 200 },
      { rijec: 'vaza2', frekvencija: 200 },
      ...RA_NASTAVCI,
    ]);
    const odluka = odaberiSigurnuRijecZaCovjeka({
      odluka: { vrsta: 'rijec', rijec: 'kaladont', kategorija: 'kaladont' },
      kandidati: ['kaladont', 'kava'],
      indeks,
      brojaci,
      iskoristene: new Set(),
      frekvencijaZa,
      konfig: pocetnik,
      rng: () => 0,
    });
    expect(odluka.vrsta).toBe('rijec');
    if (odluka.vrsta === 'rijec') expect(odluka.rijec).toBe('kava');
  });

  it('Klasični ka lanac bot-bot-čovjek izbacuje čovjeka', () => {
    const sudionici = [
      { igracId: 'covjek', upravljac: 'covjek' as const, aktivan: true },
      { igracId: 'botA', upravljac: 'bot' as const, aktivan: true },
      { igracId: 'botB', upravljac: 'bot' as const, aktivan: true },
    ];
    expect(kaLanacIzbacujeCovjeka({ pravilnik: 'klasicni', trenutniId: 'botA', sudionici })).toBe(true);
    expect(kaLanacIzbacujeCovjeka({ pravilnik: 'ka_zna', trenutniId: 'botA', sudionici })).toBe(false);
    expect(kaLanacIzbacujeCovjeka({ pravilnik: 'dokazi_nastavak', trenutniId: 'botA', sudionici })).toBe(false);
  });

  it('bot-bot u Klasičnom ne ostavlja ka ako bi lanac izbacio čovjeka', () => {
    const ctx = kontekst([
      { rijec: 'baka', frekvencija: 200 },
      { rijec: 'bara', frekvencija: 200 },
    ]);
    const sudionici = [
      { igracId: 'covjek', upravljac: 'covjek' as const, aktivan: true },
      { igracId: 'botA', upravljac: 'bot' as const, aktivan: true },
      { igracId: 'botB', upravljac: 'bot' as const, aktivan: true },
    ];
    const odluka = filtrirajKaLanacZaBota({
      odluka: { vrsta: 'rijec', rijec: 'baka', kategorija: 'uobicajena' },
      kandidati: ['baka', 'bara'],
      indeks: ctx.indeks,
      pravilnik: 'klasicni',
      trenutniId: 'botA',
      sudionici,
      frekvencijaZa: ctx.frekvencijaZa,
      konfig: pocetnik,
      rng: () => 0,
    });
    expect(odluka).toEqual({ vrsta: 'rijec', rijec: 'bara', kategorija: 'uobicajena' });
  });

  it('zadržava staru štednju i tutorial predaju', () => {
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
    expect(rijecStediIgraca('dobra', r, new Set(), pocetnik)).toBe(true);
    const zamjenaKa = primijeniStednjuPocetnika({
      odluka: { vrsta: 'rijec', rijec: 'kaladont', kategorija: 'kaladont' },
      kandidati: ['kaladont', 'dobra'],
      rjecnik: r,
      iskoristene: new Set(),
      konfig: pocetnik,
      zabraniKaladont: true,
    });
    expect(zamjenaKa).toEqual({ vrsta: 'rijec', rijec: 'dobra', kategorija: 'uobicajena' });
    const tutorial = sprijeciIzbacivanjeCovjeka({
      odluka: { vrsta: 'rijec', rijec: 'mrtva', kategorija: 'rijetka' },
      kandidati: ['mrtva'],
      rjecnik: rjecnikIz({ mrtva: 10 }),
      iskoristene: new Set(),
    });
    expect(tutorial).toEqual({ vrsta: 'odustani', razlog: 'nema_rijeci' });
  });
});
