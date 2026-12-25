import { describe, expect, it, vi } from 'vitest';
import { BotKontroler } from '../src/bot/kontroler.js';
import { razrijesiProfilBota } from '../src/bot/profili-bota.js';
import {
  izgradiIndeksSigurnostiPocetnika,
  oblikIzRjecnika,
} from '../src/bot/indeks-sigurnosti-pocetnika.js';
import { izgradiRepertoarBotova } from '../src/bot/repertoar.js';
import { RasporedjivacOdziva } from '../src/bot/raspored-odziva.js';
import type { DogadajPoteza, RezultatNaredbe } from '../src/igra/politika-ucinka.js';

const PRAZNI_POOLOVI = {
  generacija: 0,
  verzijaRjecnika: 1,
  poPrefiksu: new Map(),
  clanovi: new Set<string>(),
  pool1Clanovi: new Set<string>(),
  pool2Clanovi: new Set<string>(),
};

const KA_RIJECI = ['kava', 'kaza', 'kama', 'kapa', 'kara'];

function rjecnikPocetnika() {
  const oblici = [
    { rijec: 'baka', frekvencija: 200 },
    ...KA_RIJECI.map((rijec) => ({ rijec, frekvencija: 200 })),
    { rijec: 'vaza', frekvencija: 200 },
    { rijec: 'vaga', frekvencija: 200 },
    { rijec: 'vana', frekvencija: 200 },
    { rijec: 'vala', frekvencija: 200 },
    { rijec: 'vara', frekvencija: 200 },
  ];
  const mapa = new Map(oblici.map((o) => [o.rijec, o]));
  const indeks = izgradiIndeksSigurnostiPocetnika(
    oblici.map((o) => oblikIzRjecnika(o.rijec, [`g:${o.rijec}`], o.frekvencija)),
    1,
  );
  const snimka = izgradiRepertoarBotova({
    prefiksi: () => ['ka', 'ba', 'va'].values(),
    rijeciNaPrefiksu: (prefiks) => oblici.filter((o) => o.rijec.startsWith(prefiks)).map((o) => o.rijec),
    frekvencijaZa: (rijec) => mapa.get(rijec)?.frekvencija ?? 0,
    grupeZa: (rijec) => [`g:${rijec}`],
    jeOsnovniOblik: () => true,
    jePostojecaRijec: (rijec) => mapa.has(rijec),
  }, 1);
  return {
    igriviKandidati: function* (prefiks: string) {
      for (const o of oblici) if (o.rijec.startsWith(prefiks)) yield o.rijec;
    },
    frekvencijaZa: (rijec: string) => mapa.get(rijec)?.frekvencija ?? null,
    grupeZa: (rijec: string) => (mapa.has(rijec) ? [`g:${rijec}`] : []),
    verzijaRjecnika: () => 1,
    imaSlobodnuRijecNa: () => true,
    jeIgrivaRijec: (rijec: string) => mapa.has(rijec),
    repertoarBotova: () => snimka,
    pooloviBotova: () => PRAZNI_POOLOVI,
    indeksSigurnostiPocetnika: () => indeks,
  };
}

function dogadaj(preko: Partial<DogadajPoteza> = {}): DogadajPoteza {
  return {
    partijaId: 'p-pocetnik',
    kontekst: 'javna',
    zavrsena: false,
    izborUToku: false,
    pravila: 'klasicni',
    naPotezuId: 'bot',
    turnToken: 't1',
    trazenaSlova: 'ka',
    zadnjaRijec: 'baka',
    zadnjaRijecIgracId: 'covjek',
    zadnjaRijecVrsta: 'rijec',
    profileIdBota: 'pocetnik',
    istekPotezaMs: 30_000,
    pocetakPotezaMs: 0,
    trajanjePotezaMs: 30_000,
    iskoristeneGrupe: new Set(),
    sudionici: [
      { igracId: 'covjek', upravljac: 'covjek', aktivan: true },
      { igracId: 'bot', upravljac: 'bot', aktivan: true },
    ],
    ...preko,
  };
}

describe('kontroler početnik bota', () => {
  it('na ka od čovjeka igra kaladont i čisti brojače na kraju partije', async () => {
    const izvrsi = vi.fn(() => ({ ishod: 'prihvacen' }) as RezultatNaredbe);
    const timeri: { posao: () => void; ms: number }[] = [];
    let satRasporeda = 0;
    const raspored = new RasporedjivacOdziva({
      predaj: async () => undefined,
      sada: () => { satRasporeda += 1; return satRasporeda; },
    });
    const kontroler = new BotKontroler({
      rjecnik: rjecnikPocetnika(),
      predajKontrolu: async () => undefined,
      rasporedOdziva: raspored,
      izvrsiNaredbu: izvrsi as never,
      konfiguracija: razrijesiProfilBota('pocetnik').konfiguracija,
      rng: () => 0,
      rngPrezentacije: () => 0.5,
      sada: () => 0,
      zakazi: (posao, ms) => {
        timeri.push({ posao, ms });
        return timeri.length as unknown as NodeJS.Timeout;
      },
      otkazi: () => undefined,
    });
    kontroler.postaviKonfiguracijuPartije('p-pocetnik', razrijesiProfilBota('pocetnik').konfiguracija);
    kontroler.naPromjenuPoteza(dogadaj());
    expect(kontroler.brojBrojacaSigurnosti()).toBe(1);
    timeri[0]!.posao();
    for (let i = 0; i < 40 && raspored.brojAktivnih() > 0; i += 1) {
      await new Promise((r) => setImmediate(r));
    }
    await new Promise((r) => setImmediate(r));
    expect(izvrsi).toHaveBeenCalledWith('p-pocetnik', 'bot', expect.objectContaining({
      vrsta: 'rijec',
      rijec: 'kaladont',
    }));
    kontroler.naPromjenuPoteza(dogadaj({ zavrsena: true, turnToken: 't-kraj' }));
    expect(kontroler.brojBrojacaSigurnosti()).toBe(0);
  });

  it('oporavak na živoj partiji i dalje filtrira početnika prema čovjeku', async () => {
    let pokusaji = 0;
    const izvrsi = vi.fn(() => {
      pokusaji += 1;
      if (pokusaji === 1) throw new Error('privremeni kvar');
      return { ishod: 'prihvacen' } as RezultatNaredbe;
    });
    const timeri: { posao: () => void; ms: number }[] = [];
    let satRasporeda = 0;
    const raspored = new RasporedjivacOdziva({
      predaj: async () => undefined,
      sada: () => { satRasporeda += 1; return satRasporeda; },
    });
    const kontroler = new BotKontroler({
      rjecnik: rjecnikPocetnika(),
      predajKontrolu: async () => undefined,
      rasporedOdziva: raspored,
      izvrsiNaredbu: izvrsi as never,
      konfiguracija: razrijesiProfilBota('pocetnik').konfiguracija,
      rng: () => 0,
      rngPrezentacije: () => 0.5,
      sada: () => 0,
      zakazi: (posao, ms) => {
        timeri.push({ posao, ms });
        return timeri.length as unknown as NodeJS.Timeout;
      },
      otkazi: () => undefined,
      dohvatiPotez: () => dogadaj({
        trazenaSlova: 'ba',
        zadnjaRijec: 'soba',
        turnToken: 't-oporavak',
      }),
    });
    kontroler.postaviKonfiguracijuPartije('p-pocetnik', razrijesiProfilBota('pocetnik').konfiguracija);
    kontroler.naPromjenuPoteza(dogadaj({
      trazenaSlova: 'ba',
      zadnjaRijec: 'soba',
      turnToken: 't-oporavak',
    }));
    timeri[0]!.posao();
    for (let i = 0; i < 60 && (raspored.brojAktivnih() > 0 || pokusaji < 2); i += 1) {
      timeri.forEach((t) => { if (t.ms >= 0) t.posao(); });
      await new Promise((r) => setImmediate(r));
    }
    expect(kontroler.brojBrojacaSigurnosti()).toBe(1);
    const odigrano = izvrsi.mock.calls.map((poziv) => poziv[2] as { vrsta: string; rijec?: string });
    expect(odigrano.some((naredba) => naredba.vrsta === 'rijec' && naredba.rijec === 'baka')).toBe(true);
  });
});
