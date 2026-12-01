import { get } from 'svelte/store';
import { animacijeSuceljaDopustene } from '../postavke-animacije.js';

export type JednokratniUlazOpcije = {
  /** CSS klasa one-shot ulaza (npr. animacija-fade). */
  klasa: string;
  /** Očekivani @keyframes name; prazan string prihvaća bilo koji. */
  imeAnimacije: string;
};

/**
 * Pokreće jednokratnu ulaznu animaciju na elementu.
 * Ako motion nije dopušten, prilika je potrošena (nema odgode).
 * Vraća cleanup koji skida klasu i pretplate.
 * Ne upravlja vidljivošću, fokusom ni navigacijom.
 */
export function pokreniJednokratniUlaz(
  element: HTMLElement,
  opcije: JednokratniUlazOpcije,
): () => void {
  let ocisceno = false;
  let odjavaDopustenja: (() => void) | undefined;

  const ocisti = () => {
    if (ocisceno) return;
    ocisceno = true;
    odjavaDopustenja?.();
    odjavaDopustenja = undefined;
    element.removeEventListener('animationend', naKraj);
    element.removeEventListener('animationcancel', naKraj);
    element.classList.remove(opcije.klasa);
  };

  const naKraj = (dogadaj: AnimationEvent) => {
    if (dogadaj.target !== element) return;
    if (
      opcije.imeAnimacije &&
      dogadaj.animationName &&
      dogadaj.animationName !== opcije.imeAnimacije
    ) {
      return;
    }
    ocisti();
  };

  if (!get(animacijeSuceljaDopustene)) {
    return ocisti;
  }

  element.addEventListener('animationend', naKraj);
  element.addEventListener('animationcancel', naKraj);
  odjavaDopustenja = animacijeSuceljaDopustene.subscribe((dopustene) => {
    if (!dopustene) ocisti();
  });
  element.classList.add(opcije.klasa);

  return ocisti;
}
