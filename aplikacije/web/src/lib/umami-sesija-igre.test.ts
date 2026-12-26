import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  KLJUC_SESIJA_BROJ_IGARA,
  KLJUC_SESIJA_POCETAK_MS,
  KLJUC_SESIJA_ZADNJA_IGRA,
  citajSesijskuVrijednost,
  jeKontekstStvarneIgre,
  jePotvrdjeniPocetakStvarneIgre,
  kantaTrajanjaLijevka,
  oznaciKrajTutorialaZaLijevak,
  oznaciPocetakSesijeAkoTreba,
  oznaciTutorialPrvuIgruAkoTreba,
  pripremiDogadjajIgreZapocete,
  pripremiTutorialPrvuIgru,
  redniIzBrojaIgara,
  resetirajMemorijuSesijeIgaraZaTest,
  zabiljeziPocetakStvarneIgreUmami,
  zapisiSesijskuVrijednost,
} from './umami-sesija-igre.js';

function lazniStorage(): Storage {
  const mapa = new Map<string, string>();
  return {
    get length() {
      return mapa.size;
    },
    clear() {
      mapa.clear();
    },
    getItem(kljuc: string) {
      return mapa.has(kljuc) ? mapa.get(kljuc)! : null;
    },
    key(indeks: number) {
      return [...mapa.keys()][indeks] ?? null;
    },
    removeItem(kljuc: string) {
      mapa.delete(kljuc);
    },
    setItem(kljuc: string, vrijednost: string) {
      mapa.set(kljuc, vrijednost);
    },
  };
}

describe('umami sesija igre', () => {
  beforeEach(() => {
    resetirajMemorijuSesijeIgaraZaTest();
    vi.stubGlobal('sessionStorage', lazniStorage());
  });

  afterEach(() => {
    resetirajMemorijuSesijeIgaraZaTest();
    vi.unstubAllGlobals();
  });

  it('prepoznaje samo stvarne kontekste igre', () => {
    expect(jeKontekstStvarneIgre('javna')).toBe(true);
    expect(jeKontekstStvarneIgre('privatna')).toBe(true);
    expect(jeKontekstStvarneIgre('trening')).toBe(true);
    expect(jeKontekstStvarneIgre('izazov')).toBe(true);
    expect(jeKontekstStvarneIgre('tutorial')).toBe(false);
    expect(jeKontekstStvarneIgre(null)).toBe(false);
  });

  it('redni broj ide 1, 2, zatim 3plus', () => {
    expect(redniIzBrojaIgara(1)).toBe('1');
    expect(redniIzBrojaIgara(2)).toBe('2');
    expect(redniIzBrojaIgara(3)).toBe('3plus');
  });

  it('prva, druga i treca stvarna igra dobivaju redni 1 / 2 / 3plus', () => {
    expect(pripremiDogadjajIgreZapocete({ partijaId: 'p1', kontekst: 'javna' })).toEqual({
      kontekst: 'javna',
      redni: '1',
      do_prve_s: '0-30',
    });
    expect(pripremiDogadjajIgreZapocete({ partijaId: 'p2', kontekst: 'trening' })).toEqual({
      kontekst: 'trening',
      redni: '2',
    });
    expect(pripremiDogadjajIgreZapocete({ partijaId: 'p3', kontekst: 'izazov' })).toEqual({
      kontekst: 'izazov',
      redni: '3plus',
    });
  });

  it('reconnect ili ponovni partija:pocetak iste partije ne priprema novi događaj', () => {
    expect(pripremiDogadjajIgreZapocete({ partijaId: 'ista', kontekst: 'javna' })).toEqual({
      kontekst: 'javna',
      redni: '1',
      do_prve_s: '0-30',
    });
    expect(pripremiDogadjajIgreZapocete({ partijaId: 'ista', kontekst: 'javna' })).toBeNull();
    expect(citajSesijskuVrijednost(KLJUC_SESIJA_BROJ_IGARA)).toBe('1');
    expect(citajSesijskuVrijednost(KLJUC_SESIJA_ZADNJA_IGRA)).toBe('ista');
  });

  it('tutorial se ne broji i ne šalje igra-zapoceta', () => {
    expect(pripremiDogadjajIgreZapocete({ partijaId: 'tut', kontekst: 'tutorial' })).toBeNull();
    expect(citajSesijskuVrijednost(KLJUC_SESIJA_BROJ_IGARA)).toBeNull();
    expect(pripremiDogadjajIgreZapocete({ partijaId: 'p1', kontekst: 'javna' })?.redni).toBe('1');
  });

  it('payload nema partijaId', () => {
    const payload = pripremiDogadjajIgreZapocete({ partijaId: 'tajni-id', kontekst: 'privatna' });
    expect(payload).toEqual({ kontekst: 'privatna', redni: '1', do_prve_s: '0-30' });
    expect(payload && 'partijaId' in payload).toBe(false);
  });

  it('pocetak sesije upisuje se samo jednom', () => {
    oznaciPocetakSesijeAkoTreba(1_000);
    oznaciPocetakSesijeAkoTreba(9_000);
    expect(citajSesijskuVrijednost(KLJUC_SESIJA_POCETAK_MS)).toBe('1000');
  });

  it('tutorial prva igra oznacava se samo jednom', () => {
    expect(oznaciTutorialPrvuIgruAkoTreba()).toBe(true);
    expect(oznaciTutorialPrvuIgruAkoTreba()).toBe(false);
  });

  it('blokirani sessionStorage ne baca i koristi memorijski fallback', () => {
    vi.stubGlobal('sessionStorage', {
      getItem() {
        throw new Error('blocked');
      },
      setItem() {
        throw new Error('blocked');
      },
    });
    expect(() => zapisiSesijskuVrijednost('k', 'v')).not.toThrow();
    expect(citajSesijskuVrijednost('k')).toBe('v');
    expect(pripremiDogadjajIgreZapocete({ partijaId: 'p1', kontekst: 'javna' })).toEqual({
      kontekst: 'javna',
      redni: '1',
      do_prve_s: '0-30',
    });
    expect(pripremiDogadjajIgreZapocete({ partijaId: 'p1', kontekst: 'javna' })).toBeNull();
  });

  it('kante do_prve_s i od_tutoriala_s lome na 30/31, 60/61, 180/181 i 600/601', () => {
    expect(kantaTrajanjaLijevka(30)).toBe('0-30');
    expect(kantaTrajanjaLijevka(31)).toBe('31-60');
    expect(kantaTrajanjaLijevka(60)).toBe('31-60');
    expect(kantaTrajanjaLijevka(61)).toBe('61-180');
    expect(kantaTrajanjaLijevka(180)).toBe('61-180');
    expect(kantaTrajanjaLijevka(181)).toBe('181-600');
    expect(kantaTrajanjaLijevka(600)).toBe('181-600');
    expect(kantaTrajanjaLijevka(601)).toBe('601plus');
  });

  it('prva igra nosi kantu do_prve_s od pocetka sesije', () => {
    oznaciPocetakSesijeAkoTreba(1_000);
    expect(pripremiDogadjajIgreZapocete({
      partijaId: 'p1',
      kontekst: 'javna',
      sadaMs: 1_000 + 31_000,
    })).toEqual({
      kontekst: 'javna',
      redni: '1',
      do_prve_s: '31-60',
    });
  });

  it('Client Ready priprema nije potvrđeni početak stvarne igre', () => {
    expect(jePotvrdjeniPocetakStvarneIgre({
      kontekst: 'trening',
      fazaPocetka: 'priprema',
      pocetakIso: null,
    })).toBe(false);
    expect(jePotvrdjeniPocetakStvarneIgre({
      kontekst: 'izazov',
      fazaPocetka: 'priprema',
      pocetakIso: null,
    })).toBe(false);
    expect(jePotvrdjeniPocetakStvarneIgre({
      kontekst: 'tutorial',
      fazaPocetka: 'odbrojavanje',
      pocetakIso: '2026-12-26T10:00:00.000Z',
    })).toBe(false);
    expect(jePotvrdjeniPocetakStvarneIgre({
      kontekst: 'trening',
      fazaPocetka: 'odbrojavanje',
      pocetakIso: '2026-12-26T10:00:00.000Z',
    })).toBe(true);
    expect(jePotvrdjeniPocetakStvarneIgre({
      kontekst: 'javna',
      fazaPocetka: 'odbrojavanje',
      pocetakIso: '2026-12-26T10:00:00.000Z',
    })).toBe(true);
  });

  it('kraj tutoriala upisuje vrijeme samo jednom', () => {
    oznaciKrajTutorialaZaLijevak(1_000);
    oznaciKrajTutorialaZaLijevak(9_000);
    expect(pripremiTutorialPrvuIgru({ kontekst: 'javna', sadaMs: 1_000 + 31_000 })).toEqual({
      kontekst: 'javna',
      od_tutoriala_s: '31-60',
    });
  });

  it('tutorial-prva-igra dobiva od_tutoriala_s ili nepoznato bez vremena kraja', () => {
    expect(pripremiTutorialPrvuIgru({ kontekst: 'javna', sadaMs: 5_000 })).toEqual({
      kontekst: 'javna',
      od_tutoriala_s: 'nepoznato',
    });
    resetirajMemorijuSesijeIgaraZaTest();
    sessionStorage.clear();
    oznaciKrajTutorialaZaLijevak(10_000);
    expect(pripremiTutorialPrvuIgru({ kontekst: 'trening', sadaMs: 10_000 + 61_000 })).toEqual({
      kontekst: 'trening',
      od_tutoriala_s: '61-180',
    });
    expect(pripremiTutorialPrvuIgru({ kontekst: 'javna', sadaMs: 80_000 })).toBeNull();
  });

  it('potvrđeni početak šalje event i kad bi gameplay ignorirao paket zbog turnTokena', () => {
    const track = vi.fn();
    vi.stubGlobal('window', { umami: { track } });
    zabiljeziPocetakStvarneIgreUmami({
      partijaId: 'p-priprema',
      kontekst: 'trening',
      fazaPocetka: 'priprema',
      pocetakIso: null,
      tutorialOdraden: true,
    });
    expect(track).not.toHaveBeenCalled();
    zabiljeziPocetakStvarneIgreUmami({
      partijaId: 'p-priprema',
      kontekst: 'trening',
      fazaPocetka: 'odbrojavanje',
      pocetakIso: '2026-12-26T10:00:00.000Z',
      tutorialOdraden: true,
    });
    expect(track).toHaveBeenCalledWith('igra-zapoceta', {
      kontekst: 'trening',
      redni: '1',
      do_prve_s: '0-30',
    });
    expect(track).toHaveBeenCalledWith('tutorial-prva-igra', {
      kontekst: 'trening',
      od_tutoriala_s: 'nepoznato',
    });
    track.mockClear();
    zabiljeziPocetakStvarneIgreUmami({
      partijaId: 'p-priprema',
      kontekst: 'trening',
      fazaPocetka: 'odbrojavanje',
      pocetakIso: '2026-12-26T10:00:00.000Z',
      tutorialOdraden: true,
    });
    expect(track).not.toHaveBeenCalled();
  });
});
