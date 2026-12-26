/**
 * Swipe/drag za zatvaranje toast kartice (#349).
 * `pointerdown` s `preventDefault` čuva fokus mobilnog unosa i ne zatvara tipkovnicu:
 * isti obrazac kao `MobilnaGreskaPoteza` (dodir na karticu ne smije ukrasti fokus s inputa).
 */

export const PRAG_SWIPE_ZATVARANJA_PX = 64;

export function swipeTrebaZatvoriti(dx: number, dy: number, prag = PRAG_SWIPE_ZATVARANJA_PX): boolean {
  return Math.abs(dx) >= prag && Math.abs(dx) > Math.abs(dy);
}

export function ciljJeKontrola(cilj: EventTarget | null): boolean {
  if (!cilj || typeof cilj !== 'object') return false;
  const kandidat = cilj as { closest?: (selektor: string) => unknown };
  if (typeof kandidat.closest !== 'function') return false;
  return Boolean(kandidat.closest('button, a, input, textarea, select, [role="button"]'));
}

/**
 * Sprječava da dodir/klik na toast prebaci fokus s polja za riječ.
 * Mora se zvati iz `pointerdown` na kartici tosta, ne na gumbu za zatvaranje.
 */
export function zadrziFokusUnosaPriDodiruToasta(dogadaj: {
  preventDefault: () => void;
  target: EventTarget | null;
}): boolean {
  if (ciljJeKontrola(dogadaj.target)) return false;
  dogadaj.preventDefault();
  return true;
}

export type OpcijePovlacenjaZatvaranja = {
  onZatvori: () => void;
  prag?: number;
};

export function povuciZaZatvaranje(element: HTMLElement, opcije: OpcijePovlacenjaZatvaranja) {
  let trenutne = opcije;
  let pracenje = false;
  let pocetniX = 0;
  let pocetniY = 0;
  let aktivanId: number | null = null;
  let pomakX = 0;

  const ocistiPomak = () => {
    pomakX = 0;
    element.style.removeProperty('--toast-swipe-x');
    element.style.transition = '';
  };

  const naPritisak = (dogadaj: PointerEvent) => {
    if (dogadaj.pointerType === 'mouse' && dogadaj.button !== 0) return;
    if (!zadrziFokusUnosaPriDodiruToasta(dogadaj)) return;
    pracenje = true;
    aktivanId = dogadaj.pointerId;
    pocetniX = dogadaj.clientX;
    pocetniY = dogadaj.clientY;
    pomakX = 0;
    try {
      element.setPointerCapture(dogadaj.pointerId);
    } catch {
      /* capture nije dostupan */
    }
  };

  const naPomak = (dogadaj: PointerEvent) => {
    if (!pracenje || aktivanId !== dogadaj.pointerId) return;
    pomakX = dogadaj.clientX - pocetniX;
    const smanjiPokret =
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (smanjiPokret) return;
    element.style.transition = 'none';
    element.style.setProperty('--toast-swipe-x', `${pomakX}px`);
  };

  const zavrsi = (dogadaj: PointerEvent) => {
    if (!pracenje || aktivanId !== dogadaj.pointerId) return;
    pracenje = false;
    aktivanId = null;
    const dx = dogadaj.clientX - pocetniX;
    const dy = dogadaj.clientY - pocetniY;
    const prag = trenutne.prag ?? PRAG_SWIPE_ZATVARANJA_PX;
    ocistiPomak();
    if (swipeTrebaZatvoriti(dx, dy, prag)) trenutne.onZatvori();
  };

  const otkazi = (dogadaj: PointerEvent) => {
    if (aktivanId !== dogadaj.pointerId) return;
    pracenje = false;
    aktivanId = null;
    ocistiPomak();
  };

  element.addEventListener('pointerdown', naPritisak);
  element.addEventListener('pointermove', naPomak);
  element.addEventListener('pointerup', zavrsi);
  element.addEventListener('pointercancel', otkazi);

  return {
    update(nove: OpcijePovlacenjaZatvaranja) {
      trenutne = nove;
    },
    destroy() {
      element.removeEventListener('pointerdown', naPritisak);
      element.removeEventListener('pointermove', naPomak);
      element.removeEventListener('pointerup', zavrsi);
      element.removeEventListener('pointercancel', otkazi);
      ocistiPomak();
    },
  };
}
