/**
 * Opt-in dijagnostika odrezanih mobilnih gumba (#256).
 * Nije popravak layouta. Samo staging/development; produkcija je no-op.
 *
 * Uključivanje: `?dijagnostika=viewport` (ostaje u localStorage).
 * Gašenje: `?dijagnostika=off`.
 */
import {
  okruzenjeDopustaDijagnostiku,
  type OkruzenjeDijagnostike,
} from './dijagnostika-odbrojavanja.js';
import { ograniceniDonjiRub } from './mobilni-viewport.js';

const KLJUC_LS = 'kaladont_dijagnostika_viewport_v1';

export type RectViewporta = { x: number; y: number; w: number; h: number };

export type VidljiviOkvir = {
  top: number;
  bottom: number;
  left: number;
  right: number;
};

export type UlazOdrezanosti = {
  /** `.mobilni-unos-host`. null = dock nije u DOM-u; to nije odrezanost. */
  dock: RectViewporta | null;
  vidljivo: VidljiviOkvir;
};

let okruzenje: OkruzenjeDijagnostike = 'production';
let optIn = false;

function procitajOptIn(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const q = new URLSearchParams(window.location.search).get('dijagnostika');
    if (q === 'viewport') {
      window.localStorage.setItem(KLJUC_LS, '1');
      return true;
    }
    if (q === '0' || q === 'off' || q === 'false') {
      window.localStorage.removeItem(KLJUC_LS);
      return false;
    }
    return window.localStorage.getItem(KLJUC_LS) === '1';
  } catch {
    return false;
  }
}

export function dijagnostikaViewportAktivna(): boolean {
  return okruzenjeDopustaDijagnostiku(okruzenje) && optIn;
}

export function osvjeziOptInDijagnostikeViewporta(): void {
  if (!okruzenjeDopustaDijagnostiku(okruzenje)) {
    optIn = false;
    return;
  }
  optIn = procitajOptIn();
}

export function inicijalizirajDijagnostikuViewporta(ulaz: {
  okruzenje: OkruzenjeDijagnostike;
}): void {
  okruzenje = ulaz.okruzenje;
  osvjeziOptInDijagnostikeViewporta();
}

export function vidljiviOkvir(ulaz: {
  innerWidth: number;
  innerHeight: number;
  /** document.documentElement.clientHeight; isti rub kao layout hosta. */
  layoutClientHeight?: number | null;
  vv: { height: number; width: number; offsetTop: number; offsetLeft: number } | null;
}): VidljiviOkvir {
  const vvBottom = ulaz.vv ? ulaz.vv.offsetTop + ulaz.vv.height : ulaz.innerHeight;
  const bottom = ograniceniDonjiRub({
    vvBottom,
    innerHeight: ulaz.innerHeight,
    layoutClientHeight: ulaz.layoutClientHeight,
  });
  if (!ulaz.vv) {
    return { top: 0, bottom, left: 0, right: ulaz.innerWidth };
  }
  return {
    top: ulaz.vv.offsetTop,
    bottom,
    left: ulaz.vv.offsetLeft,
    right: ulaz.vv.offsetLeft + ulaz.vv.width,
  };
}

/**
 * ODREZANO kad dno docka ide ispod vidljivog ruba.
 * Dock koji nije u DOM-u nije odrezan: stari `.red-akcija` više ne postoji,
 * pa njegov izostanak ne smije javiti kvar.
 */
export function izracunajOdrezano(ulaz: UlazOdrezanosti): boolean {
  const dock = ulaz.dock;
  if (!dock || dock.w <= 0 || dock.h <= 0) return false;
  return dock.y + dock.h > ulaz.vidljivo.bottom + 1;
}

/** Samo testovi. */
export function resetirajDijagnostikuViewportaZaTest(): void {
  okruzenje = 'production';
  optIn = false;
}
