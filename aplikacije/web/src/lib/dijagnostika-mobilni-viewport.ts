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

const KLJUC_LS = 'kaladont_dijagnostika_viewport_v1';

export type RectViewporta = { x: number; y: number; w: number; h: number };

export type VidljiviOkvir = {
  top: number;
  bottom: number;
  left: number;
  right: number;
};

export type UlazOdrezanosti = {
  akcija: RectViewporta | null;
  vidljivo: VidljiviOkvir;
  /** false = elementFromPoint u sredini reda nije unutar `.red-akcija`. */
  elementUSrediniJeAkcija: boolean | null;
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
  vv: { height: number; width: number; offsetTop: number; offsetLeft: number } | null;
}): VidljiviOkvir {
  if (!ulaz.vv) {
    return { top: 0, bottom: ulaz.innerHeight, left: 0, right: ulaz.innerWidth };
  }
  return {
    top: ulaz.vv.offsetTop,
    bottom: ulaz.vv.offsetTop + ulaz.vv.height,
    left: ulaz.vv.offsetLeft,
    right: ulaz.vv.offsetLeft + ulaz.vv.width,
  };
}

/**
 * ODREZANO kad red nije izmjeren, kad mu dno ide ispod vidljivog dna,
 * ili kad sredina reda nije sam red ni njegovo dijete.
 */
export function izracunajOdrezano(ulaz: UlazOdrezanosti): boolean {
  const akcija = ulaz.akcija;
  if (!akcija || akcija.w <= 0 || akcija.h <= 0) return true;
  const dno = akcija.y + akcija.h;
  if (dno > ulaz.vidljivo.bottom + 1) return true;
  return ulaz.elementUSrediniJeAkcija === false;
}

/** Samo testovi. */
export function resetirajDijagnostikuViewportaZaTest(): void {
  okruzenje = 'production';
  optIn = false;
}
