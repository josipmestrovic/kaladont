import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  KLJUC_SESIJA_BROJ_IGARA,
  KLJUC_SESIJA_POCETAK_MS,
  KLJUC_SESIJA_ZADNJA_IGRA,
  citajSesijskuVrijednost,
  jeKontekstStvarneIgre,
  oznaciPocetakSesijeAkoTreba,
  oznaciTutorialPrvuIgruAkoTreba,
  pripremiDogadjajIgreZapocete,
  redniIzBrojaIgara,
  resetirajMemorijuSesijeIgaraZaTest,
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
    expect(payload).toEqual({ kontekst: 'privatna', redni: '1' });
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
    });
    expect(pripremiDogadjajIgreZapocete({ partijaId: 'p1', kontekst: 'javna' })).toBeNull();
  });
});
