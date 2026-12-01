import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetirajAnimacijeZaTestove,
  animacijeSuceljaDopustene,
  oznaciAnimacijeSuceljaSpremnima,
  postaviAnimacijeSucelja,
  postaviSmanjenoKretanje,
} from '../postavke-animacije.js';
import { pokreniJednokratniUlaz } from './jednokratni-ulaz.js';

function stubBrowser() {
  vi.stubGlobal('window', { localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } });
  vi.stubGlobal('document', {
    documentElement: {
      setAttribute: () => {},
      removeAttribute: () => {},
      getAttribute: () => null,
      hasAttribute: () => false,
    },
  });
}

function stvoriElement(): HTMLElement {
  const klase = new Set<string>();
  const listeners = new Map<string, Set<EventListener>>();
  const el = {
    classList: {
      add: (ime: string) => {
        klase.add(ime);
      },
      remove: (ime: string) => {
        klase.delete(ime);
      },
      contains: (ime: string) => klase.has(ime),
    },
    addEventListener: (tip: string, listener: EventListener) => {
      if (!listeners.has(tip)) listeners.set(tip, new Set());
      listeners.get(tip)!.add(listener);
    },
    removeEventListener: (tip: string, listener: EventListener) => {
      listeners.get(tip)?.delete(listener);
    },
    dispatchEvent: (dogadaj: Event) => {
      for (const listener of listeners.get(dogadaj.type) ?? []) {
        listener(dogadaj);
      }
      return true;
    },
  };
  return el as unknown as HTMLElement;
}

function emitirajAnimaciju(
  el: HTMLElement,
  tip: 'animationend' | 'animationcancel',
  opcije: { target?: EventTarget; animationName?: string } = {},
) {
  const dogadaj = {
    type: tip,
    target: opcije.target ?? el,
    animationName: opcije.animationName ?? 'animacija-fade-kf',
  } as AnimationEvent;
  el.dispatchEvent(dogadaj);
}

describe('pokreniJednokratniUlaz', () => {
  beforeEach(() => {
    __resetirajAnimacijeZaTestove();
    stubBrowser();
    postaviAnimacijeSucelja(true);
    postaviSmanjenoKretanje(false);
    oznaciAnimacijeSuceljaSpremnima();
  });

  afterEach(() => {
    __resetirajAnimacijeZaTestove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('aktivira klasu kad su animacije dopuštene', () => {
    const el = stvoriElement();
    const ocisti = pokreniJednokratniUlaz(el, {
      klasa: 'animacija-fade',
      imeAnimacije: 'animacija-fade-kf',
    });
    expect(el.classList.contains('animacija-fade')).toBe(true);
    ocisti();
  });

  it('preskače klasu kad motion nije dopušten (prilika potrošena)', () => {
    postaviAnimacijeSucelja(false);
    const el = stvoriElement();
    pokreniJednokratniUlaz(el, {
      klasa: 'animacija-fade',
      imeAnimacije: 'animacija-fade-kf',
    });
    expect(el.classList.contains('animacija-fade')).toBe(false);
  });

  it('skida klasu na animationend', () => {
    const el = stvoriElement();
    pokreniJednokratniUlaz(el, {
      klasa: 'animacija-fade',
      imeAnimacije: 'animacija-fade-kf',
    });
    emitirajAnimaciju(el, 'animationend');
    expect(el.classList.contains('animacija-fade')).toBe(false);
  });

  it('skida klasu na animationcancel', () => {
    const el = stvoriElement();
    pokreniJednokratniUlaz(el, {
      klasa: 'animacija-fade',
      imeAnimacije: 'animacija-fade-kf',
    });
    emitirajAnimaciju(el, 'animationcancel');
    expect(el.classList.contains('animacija-fade')).toBe(false);
  });

  it('skida klasu kad se postavka ugasi tijekom animacije', () => {
    const el = stvoriElement();
    pokreniJednokratniUlaz(el, {
      klasa: 'animacija-fade',
      imeAnimacije: 'animacija-fade-kf',
    });
    expect(el.classList.contains('animacija-fade')).toBe(true);
    postaviAnimacijeSucelja(false);
    expect(el.classList.contains('animacija-fade')).toBe(false);
  });

  it('skida klasu kad se uključi reduced motion tijekom animacije', () => {
    const el = stvoriElement();
    pokreniJednokratniUlaz(el, {
      klasa: 'animacija-fade',
      imeAnimacije: 'animacija-fade-kf',
    });
    postaviSmanjenoKretanje(true);
    expect(el.classList.contains('animacija-fade')).toBe(false);
  });

  it('ponovno uključivanje ne vraća klasu na isti element', () => {
    const el = stvoriElement();
    pokreniJednokratniUlaz(el, {
      klasa: 'animacija-fade',
      imeAnimacije: 'animacija-fade-kf',
    });
    postaviAnimacijeSucelja(false);
    postaviAnimacijeSucelja(true);
    expect(el.classList.contains('animacija-fade')).toBe(false);
  });

  it('cleanup na unmount skida klasu i pretplate', () => {
    const el = stvoriElement();
    const ocisti = pokreniJednokratniUlaz(el, {
      klasa: 'animacija-fade',
      imeAnimacije: 'animacija-fade-kf',
    });
    ocisti();
    expect(el.classList.contains('animacija-fade')).toBe(false);
    postaviAnimacijeSucelja(false);
    postaviAnimacijeSucelja(true);
    expect(el.classList.contains('animacija-fade')).toBe(false);
  });

  it('stari cleanup ne dira novu instancu na istom elementu', () => {
    const el = stvoriElement();
    const prvi = pokreniJednokratniUlaz(el, {
      klasa: 'animacija-fade',
      imeAnimacije: 'animacija-fade-kf',
    });
    prvi();
    const drugi = pokreniJednokratniUlaz(el, {
      klasa: 'animacija-fade',
      imeAnimacije: 'animacija-fade-kf',
    });
    expect(el.classList.contains('animacija-fade')).toBe(true);
    prvi();
    expect(el.classList.contains('animacija-fade')).toBe(true);
    drugi();
    expect(el.classList.contains('animacija-fade')).toBe(false);
  });

  it('događaj animiranog djeteta ne završava roditeljsku animaciju', () => {
    const el = stvoriElement();
    const dijete = stvoriElement();
    pokreniJednokratniUlaz(el, {
      klasa: 'animacija-fade',
      imeAnimacije: 'animacija-fade-kf',
    });
    emitirajAnimaciju(el, 'animationend', { target: dijete });
    expect(el.classList.contains('animacija-fade')).toBe(true);
  });

  it('ignorira animationend s drugim animationName', () => {
    const el = stvoriElement();
    pokreniJednokratniUlaz(el, {
      klasa: 'animacija-fade',
      imeAnimacije: 'animacija-fade-kf',
    });
    emitirajAnimaciju(el, 'animationend', { animationName: 'nesto-drugo' });
    expect(el.classList.contains('animacija-fade')).toBe(true);
  });

  it('exponira animacijeSuceljaDopustene za gate potrošača', () => {
    expect(typeof animacijeSuceljaDopustene.subscribe).toBe('function');
  });
});
