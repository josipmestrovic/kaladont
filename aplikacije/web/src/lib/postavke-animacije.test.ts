import { afterEach, describe, expect, it, vi } from 'vitest';
import { get as getStore } from 'svelte/store';
import {
  __resetirajAnimacijeZaTestove,
  animacijeSuceljaDopustene,
  animacijeSuceljaSpremne,
  animacijeSuceljaUkljucene,
  animiranaPozadinaUkljucena,
  inicijalizirajAnimacijeSucelja,
  inicijalizirajAnimacijuPozadine,
  oznaciAnimacijeSuceljaSpremnima,
  postaviAnimacijeSucelja,
  postaviAnimiranuPozadinu,
  postaviSmanjenoKretanje,
  smanjenoKretanje,
} from './postavke-animacije.js';

afterEach(() => {
  __resetirajAnimacijeZaTestove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function stubBrowser(opcije?: {
  getItem?: (kljuc: string) => string | null;
  setItem?: (kljuc: string, vrijednost: string) => void;
}) {
  const atributi = new Map<string, string>();
  const documentElement = {
    setAttribute: vi.fn((ime: string, vrijednost: string) => {
      atributi.set(ime, vrijednost);
    }),
    removeAttribute: vi.fn((ime: string) => {
      atributi.delete(ime);
    }),
    getAttribute: (ime: string) => atributi.get(ime) ?? null,
    hasAttribute: (ime: string) => atributi.has(ime),
  };
  const localStorage = {
    getItem: vi.fn((kljuc: string) => (opcije?.getItem ? opcije.getItem(kljuc) : null)),
    setItem: vi.fn((kljuc: string, vrijednost: string) => {
      opcije?.setItem?.(kljuc, vrijednost);
    }),
    removeItem: vi.fn(),
  };
  vi.stubGlobal('window', { localStorage });
  vi.stubGlobal('document', { documentElement });
  return { localStorage, documentElement, atributi };
}

function spremiIDopusti(odabir = true, reduced = false) {
  stubBrowser();
  postaviAnimacijeSucelja(odabir);
  postaviSmanjenoKretanje(reduced);
  oznaciAnimacijeSuceljaSpremnima();
}

describe('animacije sučelja — pohrana i default', () => {
  it('zadano je uključeno', () => {
    stubBrowser();
    inicijalizirajAnimacijeSucelja();
    expect(getStore(animacijeSuceljaUkljucene)).toBe(true);
    expect(document.documentElement.hasAttribute('data-animacije-sucelja')).toBe(false);
  });

  it('čita spremljeno true', () => {
    stubBrowser({ getItem: (k) => (k === 'kaladont_animacije_sucelja_v1' ? 'true' : null) });
    inicijalizirajAnimacijeSucelja();
    expect(getStore(animacijeSuceljaUkljucene)).toBe(true);
  });

  it('čita spremljeno false i postavlja HTML atribut', () => {
    stubBrowser({ getItem: (k) => (k === 'kaladont_animacije_sucelja_v1' ? 'false' : null) });
    inicijalizirajAnimacijeSucelja();
    expect(getStore(animacijeSuceljaUkljucene)).toBe(false);
    expect(document.documentElement.getAttribute('data-animacije-sucelja')).toBe('iskljucene');
  });

  it('nevaljanu vrijednost tretira kao default true', () => {
    stubBrowser({ getItem: () => 'možda' });
    inicijalizirajAnimacijeSucelja();
    expect(getStore(animacijeSuceljaUkljucene)).toBe(true);
  });

  it('greška čitanja localStoragea ostavlja default true', () => {
    stubBrowser({
      getItem: () => {
        throw new Error('zabranjeno');
      },
    });
    inicijalizirajAnimacijeSucelja();
    expect(getStore(animacijeSuceljaUkljucene)).toBe(true);
  });
});

describe('animacije sučelja — setter i sesija', () => {
  it('setter sinkronizira store, storage i DOM atribut', () => {
    const { localStorage } = stubBrowser();
    postaviAnimacijeSucelja(false);
    expect(getStore(animacijeSuceljaUkljucene)).toBe(false);
    expect(localStorage.setItem).toHaveBeenCalledWith('kaladont_animacije_sucelja_v1', 'false');
    expect(document.documentElement.getAttribute('data-animacije-sucelja')).toBe('iskljucene');

    postaviAnimacijeSucelja(true);
    expect(getStore(animacijeSuceljaUkljucene)).toBe(true);
    expect(localStorage.setItem).toHaveBeenCalledWith('kaladont_animacije_sucelja_v1', 'true');
    expect(document.documentElement.hasAttribute('data-animacije-sucelja')).toBe(false);
  });

  it('greška pisanja čuva sesijsku preferenciju; re-init je ne pregazi', () => {
    stubBrowser({
      setItem: () => {
        throw new Error('kvota');
      },
      getItem: () => null,
    });
    postaviAnimacijeSucelja(false);
    expect(getStore(animacijeSuceljaUkljucene)).toBe(false);

    inicijalizirajAnimacijeSucelja();
    expect(getStore(animacijeSuceljaUkljucene)).toBe(false);
    expect(document.documentElement.getAttribute('data-animacije-sucelja')).toBe('iskljucene');
  });

  it('inicijalizacija bez windowa mirno izlazi i ne dira store', () => {
    vi.stubGlobal('window', undefined);
    vi.stubGlobal('document', undefined);
    expect(() => inicijalizirajAnimacijeSucelja()).not.toThrow();
    expect(getStore(animacijeSuceljaUkljucene)).toBe(true);
  });

  it('setteri bez windowa ne mutiraju module-level stanje', () => {
    vi.stubGlobal('window', undefined);
    vi.stubGlobal('document', undefined);
    expect(() => postaviAnimacijeSucelja(false)).not.toThrow();
    expect(() => postaviSmanjenoKretanje(true)).not.toThrow();
    expect(() => oznaciAnimacijeSuceljaSpremnima()).not.toThrow();
    expect(getStore(animacijeSuceljaUkljucene)).toBe(true);
    expect(getStore(smanjenoKretanje)).toBe(false);
    expect(getStore(animacijeSuceljaSpremne)).toBe(false);
    expect(getStore(animacijeSuceljaDopustene)).toBe(false);
  });
});

describe('animacije sučelja — efektivna dozvola i neovisnost', () => {
  it('prije oznake spremnosti efektivna dozvola je false', () => {
    stubBrowser();
    postaviAnimacijeSucelja(true);
    postaviSmanjenoKretanje(false);
    expect(getStore(animacijeSuceljaSpremne)).toBe(false);
    expect(getStore(animacijeSuceljaDopustene)).toBe(false);
  });

  it.each([
    { odabir: true, reduced: false, dopustene: true },
    { odabir: false, reduced: false, dopustene: false },
    { odabir: true, reduced: true, dopustene: false },
    { odabir: false, reduced: true, dopustene: false },
  ])(
    'odabir=$odabir reduced=$reduced → dopustene=$dopustene',
    ({ odabir, reduced, dopustene }) => {
      spremiIDopusti(odabir, reduced);
      expect(getStore(animacijeSuceljaDopustene)).toBe(dopustene);
      expect(getStore(animacijeSuceljaUkljucene)).toBe(odabir);
      expect(getStore(smanjenoKretanje)).toBe(reduced);
    },
  );

  it('promjena reduced motiona ne mijenja spremljenu preferenciju', () => {
    const { localStorage } = stubBrowser();
    postaviAnimacijeSucelja(true);
    localStorage.setItem.mockClear();
    postaviSmanjenoKretanje(true);
    expect(getStore(animacijeSuceljaUkljucene)).toBe(true);
    expect(localStorage.setItem).not.toHaveBeenCalled();
    postaviSmanjenoKretanje(false);
    expect(getStore(animacijeSuceljaUkljucene)).toBe(true);
  });

  it('postavka pozadine i sučelja međusobno su neovisne', () => {
    const pohrana = new Map<string, string>();
    stubBrowser({
      getItem: (k) => pohrana.get(k) ?? null,
      setItem: (k, v) => {
        pohrana.set(k, v);
      },
    });

    postaviAnimacijeSucelja(false);
    postaviAnimiranuPozadinu(true);
    expect(getStore(animacijeSuceljaUkljucene)).toBe(false);
    expect(getStore(animiranaPozadinaUkljucena)).toBe(true);

    inicijalizirajAnimacijeSucelja();
    inicijalizirajAnimacijuPozadine();
    expect(getStore(animacijeSuceljaUkljucene)).toBe(false);
    expect(getStore(animiranaPozadinaUkljucena)).toBe(true);
    expect(pohrana.get('kaladont_animacije_sucelja_v1')).toBe('false');
    expect(pohrana.get('kaladont_animirana_pozadina_v1')).toBe('true');
  });
});
