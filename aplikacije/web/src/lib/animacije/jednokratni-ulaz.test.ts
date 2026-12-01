import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  __resetirajAnimacijeZaTestove,
  animacijeSuceljaDopustene,
  oznaciAnimacijeSuceljaSpremnima,
  postaviAnimacijeSucelja,
  postaviSmanjenoKretanje,
} from '../postavke-animacije.js';
import { pokreniJednokratniUlaz } from './jednokratni-ulaz.js';
import { stvoriPraceneUlaze } from './praceni-ulazi.js';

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
      for (const listener of [...(listeners.get(dogadaj.type) ?? [])]) {
        listener(dogadaj);
      }
      return true;
    },
    _brojListenera: (tip: string) => listeners.get(tip)?.size ?? 0,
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
    animationName: opcije.animationName ?? 'animacija-ulaz-kf',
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
      klasa: 'animacija-ulaz',
      imeAnimacije: 'animacija-ulaz-kf',
    });
    expect(ocisti.aktivan).toBe(true);
    expect(el.classList.contains('animacija-ulaz')).toBe(true);
    ocisti();
    expect(ocisti.aktivan).toBe(false);
  });

  it('preskače klasu kad motion nije dopušten (prilika potrošena, bez curenja)', () => {
    postaviAnimacijeSucelja(false);
    const el = stvoriElement();
    const onOcisceno = vi.fn();
    const ocisti = pokreniJednokratniUlaz(el, {
      klasa: 'animacija-ulaz',
      imeAnimacije: 'animacija-ulaz-kf',
      onOcisceno,
    });
    expect(el.classList.contains('animacija-ulaz')).toBe(false);
    expect(ocisti.aktivan).toBe(false);
    expect(onOcisceno).toHaveBeenCalledTimes(1);
    ocisti();
    expect(onOcisceno).toHaveBeenCalledTimes(1);
  });

  it('skida klasu na animationend i javlja onOcisceno', () => {
    const el = stvoriElement();
    const onOcisceno = vi.fn();
    pokreniJednokratniUlaz(el, {
      klasa: 'animacija-ulaz',
      imeAnimacije: 'animacija-ulaz-kf',
      onOcisceno,
    });
    emitirajAnimaciju(el, 'animationend');
    expect(el.classList.contains('animacija-ulaz')).toBe(false);
    expect(onOcisceno).toHaveBeenCalledTimes(1);
  });

  it('skida klasu na animationcancel', () => {
    const el = stvoriElement();
    pokreniJednokratniUlaz(el, {
      klasa: 'animacija-ulaz',
      imeAnimacije: 'animacija-ulaz-kf',
    });
    emitirajAnimaciju(el, 'animationcancel');
    expect(el.classList.contains('animacija-ulaz')).toBe(false);
  });

  it('skida klasu kad se postavka ugasi tijekom animacije', () => {
    const el = stvoriElement();
    pokreniJednokratniUlaz(el, {
      klasa: 'animacija-ulaz',
      imeAnimacije: 'animacija-ulaz-kf',
    });
    expect(el.classList.contains('animacija-ulaz')).toBe(true);
    postaviAnimacijeSucelja(false);
    expect(el.classList.contains('animacija-ulaz')).toBe(false);
  });

  it('skida klasu kad se uključi reduced motion tijekom animacije', () => {
    const el = stvoriElement();
    pokreniJednokratniUlaz(el, {
      klasa: 'animacija-ulaz',
      imeAnimacije: 'animacija-ulaz-kf',
    });
    postaviSmanjenoKretanje(true);
    expect(el.classList.contains('animacija-ulaz')).toBe(false);
  });

  it('ponovno uključivanje ne vraća klasu na isti element', () => {
    const el = stvoriElement();
    pokreniJednokratniUlaz(el, {
      klasa: 'animacija-ulaz',
      imeAnimacije: 'animacija-ulaz-kf',
    });
    postaviAnimacijeSucelja(false);
    postaviAnimacijeSucelja(true);
    expect(el.classList.contains('animacija-ulaz')).toBe(false);
  });

  it('cleanup na unmount skida klasu i pretplate', () => {
    const el = stvoriElement();
    const ocisti = pokreniJednokratniUlaz(el, {
      klasa: 'animacija-ulaz',
      imeAnimacije: 'animacija-ulaz-kf',
    });
    ocisti();
    expect(el.classList.contains('animacija-ulaz')).toBe(false);
    postaviAnimacijeSucelja(false);
    postaviAnimacijeSucelja(true);
    expect(el.classList.contains('animacija-ulaz')).toBe(false);
  });

  it('novi aktivan ciklus otkazuje prethodni; stari cleanup ne dira novi', () => {
    const el = stvoriElement();
    const prviKraj = vi.fn();
    const drugiKraj = vi.fn();
    const prvi = pokreniJednokratniUlaz(el, {
      klasa: 'animacija-ulaz',
      imeAnimacije: 'animacija-ulaz-kf',
      onOcisceno: prviKraj,
    });
    expect(el.classList.contains('animacija-ulaz')).toBe(true);
    expect((el as unknown as { _brojListenera: (t: string) => number })._brojListenera('animationend')).toBe(
      1,
    );

    const drugi = pokreniJednokratniUlaz(el, {
      klasa: 'animacija-ulaz',
      imeAnimacije: 'animacija-ulaz-kf',
      onOcisceno: drugiKraj,
    });
    expect(prvi.aktivan).toBe(false);
    expect(prviKraj).toHaveBeenCalledTimes(1);
    expect(drugi.aktivan).toBe(true);
    expect(el.classList.contains('animacija-ulaz')).toBe(true);
    expect((el as unknown as { _brojListenera: (t: string) => number })._brojListenera('animationend')).toBe(
      1,
    );

    prvi();
    expect(el.classList.contains('animacija-ulaz')).toBe(true);
    expect(drugi.aktivan).toBe(true);

    emitirajAnimaciju(el, 'animationend');
    expect(el.classList.contains('animacija-ulaz')).toBe(false);
    expect(drugiKraj).toHaveBeenCalledTimes(1);
    expect(prviKraj).toHaveBeenCalledTimes(1);
  });

  it('događaj animiranog djeteta ne završava roditeljsku animaciju', () => {
    const el = stvoriElement();
    const dijete = stvoriElement();
    pokreniJednokratniUlaz(el, {
      klasa: 'animacija-ulaz',
      imeAnimacije: 'animacija-ulaz-kf',
    });
    emitirajAnimaciju(el, 'animationend', { target: dijete });
    expect(el.classList.contains('animacija-ulaz')).toBe(true);
  });

  it('ignorira animationend s drugim animationName', () => {
    const el = stvoriElement();
    pokreniJednokratniUlaz(el, {
      klasa: 'animacija-ulaz',
      imeAnimacije: 'animacija-ulaz-kf',
    });
    emitirajAnimaciju(el, 'animationend', { animationName: 'nesto-drugo' });
    expect(el.classList.contains('animacija-ulaz')).toBe(true);
  });

  it('prihvaća Svelte-scopano animationName (s-hash-ime)', () => {
    const el = stvoriElement();
    pokreniJednokratniUlaz(el, {
      klasa: 'naslovnica-kartica-ulaz',
      imeAnimacije: 'naslovnica-kartica-ulaz',
    });
    emitirajAnimaciju(el, 'animationend', {
      animationName: 's-y_bCXRrkrYfP-naslovnica-kartica-ulaz',
    });
    expect(el.classList.contains('naslovnica-kartica-ulaz')).toBe(false);
  });

  it('exponira animacijeSuceljaDopustene za gate potrošača', () => {
    expect(typeof animacijeSuceljaDopustene.subscribe).toBe('function');
  });
});

describe('stvoriPraceneUlaze', () => {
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

  it('skida zapis iz kolekcije nakon animationend', () => {
    const ulazi = stvoriPraceneUlaze();
    const el = stvoriElement();
    ulazi.pokreni(el, { klasa: 'animacija-ulaz', imeAnimacije: 'animacija-ulaz-kf' });
    expect(ulazi.broj).toBe(1);
    emitirajAnimaciju(el, 'animationend');
    expect(ulazi.broj).toBe(0);
  });

  it('preskočeni ulaz ne ostaje u kolekciji', () => {
    postaviAnimacijeSucelja(false);
    const ulazi = stvoriPraceneUlaze();
    const el = stvoriElement();
    ulazi.pokreni(el, { klasa: 'animacija-ulaz', imeAnimacije: 'animacija-ulaz-kf' });
    expect(ulazi.broj).toBe(0);
  });

  it('motion-off tijekom animacije prazni kolekciju', () => {
    const ulazi = stvoriPraceneUlaze();
    const el = stvoriElement();
    ulazi.pokreni(el, { klasa: 'animacija-ulaz', imeAnimacije: 'animacija-ulaz-kf' });
    expect(ulazi.broj).toBe(1);
    postaviAnimacijeSucelja(false);
    expect(ulazi.broj).toBe(0);
  });

  it('velik broj uzastopnih ciklusa ne povećava trajno broj referenci', () => {
    const ulazi = stvoriPraceneUlaze();
    const el = stvoriElement();
    for (let i = 0; i < 40; i += 1) {
      ulazi.pokreni(el, { klasa: 'animacija-ulaz', imeAnimacije: 'animacija-ulaz-kf' });
      emitirajAnimaciju(el, 'animationend');
    }
    expect(ulazi.broj).toBe(0);
    ulazi.pokreni(el, { klasa: 'animacija-ulaz', imeAnimacije: 'animacija-ulaz-kf' });
    expect(ulazi.broj).toBe(1);
    ulazi.ocistiSve();
    expect(ulazi.broj).toBe(0);
  });
});
