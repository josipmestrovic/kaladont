import { get } from 'svelte/store';
import { animacijeSuceljaDopustene } from '../postavke-animacije.js';

export type JednokratniUlazOpcije = {
  /** CSS klasa one-shot ulaza (npr. animacija-ulaz). */
  klasa: string;
  /** Očekivani @keyframes name; prazan string prihvaća bilo koji. */
  imeAnimacije: string;
  /** Poziva se točno jednom nakon stvarnog cleanupa (end/cancel/motion-off/unmount/zamjena). */
  onOcisceno?: () => void;
};

export type JednokratniUlazCleanup = (() => void) & {
  /** True dok je ovaj ciklus još registriran i nije očišćen. */
  readonly aktivan: boolean;
};

type AktivniZapis = {
  id: number;
  ocisti: () => void;
};

/** Jedan aktivan ciklus po elementu + klasi — novi zamjenjuje starog. */
const aktivniCiklusi = new WeakMap<HTMLElement, Map<string, AktivniZapis>>();
let sljedeciId = 1;

/**
 * Svelte scopea @keyframes (`s-xxx-ime`), pa uspoređujemo točan ili sufiksni naziv.
 * Prazan očekivani / stvarni naziv = prihvati (nepoznati Web Animations zapis).
 */
export function animacijaImeOdgovara(stvarno: string | undefined, ocekivano: string): boolean {
  if (!ocekivano) return true;
  if (!stvarno) return true;
  return stvarno === ocekivano || stvarno.endsWith(`-${ocekivano}`);
}

/**
 * Pokreće jednokratnu ulaznu animaciju na elementu.
 * Ako motion nije dopušten, prilika je potrošena (nema odgode, bez referentnih curenja).
 * Vraća idempotentan cleanup; stari cleanup ne dira novi ciklus na istom elementu+klasi.
 * Ne upravlja vidljivošću, fokusom ni navigacijom.
 */
export function pokreniJednokratniUlaz(
  element: HTMLElement,
  opcije: JednokratniUlazOpcije,
): JednokratniUlazCleanup {
  const id = sljedeciId++;
  let ocisceno = false;
  let odjavaDopustenja: (() => void) | undefined;
  let listenersAktivni = false;
  const stanje = { aktivan: false };

  let poKlasi = aktivniCiklusi.get(element);
  if (!poKlasi) {
    poKlasi = new Map();
    aktivniCiklusi.set(element, poKlasi);
  }

  const prethodni = poKlasi.get(opcije.klasa);
  prethodni?.ocisti();

  const naKraj = (dogadaj: AnimationEvent) => {
    if (dogadaj.target !== element) return;
    if (!animacijaImeOdgovara(dogadaj.animationName, opcije.imeAnimacije)) {
      return;
    }
    ocisti();
  };

  const ocisti = () => {
    if (ocisceno) return;
    ocisceno = true;
    stanje.aktivan = false;
    odjavaDopustenja?.();
    odjavaDopustenja = undefined;

    if (listenersAktivni) {
      element.removeEventListener('animationend', naKraj);
      element.removeEventListener('animationcancel', naKraj);
      listenersAktivni = false;
    }

    const mapa = aktivniCiklusi.get(element);
    const trenutni = mapa?.get(opcije.klasa);
    if (trenutni?.id === id) {
      mapa!.delete(opcije.klasa);
      element.classList.remove(opcije.klasa);
    }

    opcije.onOcisceno?.();
  };

  // defineProperty — Object.assign bi skopirao getter kao zastarjelu data vrijednost.
  Object.defineProperty(ocisti, 'aktivan', {
    get: () => stanje.aktivan,
    enumerable: true,
  });
  const handle = ocisti as JednokratniUlazCleanup;

  poKlasi.set(opcije.klasa, { id, ocisti });

  if (!get(animacijeSuceljaDopustene)) {
    ocisti();
    return handle;
  }

  stanje.aktivan = true;
  element.addEventListener('animationend', naKraj);
  element.addEventListener('animationcancel', naKraj);
  listenersAktivni = true;
  odjavaDopustenja = animacijeSuceljaDopustene.subscribe((dopustene) => {
    if (!dopustene) ocisti();
  });
  element.classList.add(opcije.klasa);

  // SSR / brzi frejm: animacija može završiti prije listenera — skini klasu (forwards inače blokira hover).
  if (typeof element.getAnimations === 'function') {
    const relevantne = element.getAnimations().filter((animacija) => {
      const ime = 'animationName' in animacija ? String(animacija.animationName) : '';
      return animacijaImeOdgovara(ime, opcije.imeAnimacije);
    });
    if (relevantne.length > 0) {
      void Promise.allSettled(relevantne.map((animacija) => animacija.finished)).then(() => {
        if (!ocisceno) ocisti();
      });
    }
  }

  return handle;
}
