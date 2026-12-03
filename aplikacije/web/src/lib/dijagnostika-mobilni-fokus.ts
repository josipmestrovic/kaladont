/**
 * Opt-in dijagnostika mobilnog fokusa (C03 / #212).
 * Samo staging/development; produkcija uvijek no-op. Bez unesenog teksta / PII.
 *
 * Aktivacija (staging ili lokalni pnpm dev):
 *   1. Otvori URL s `?dijagnostika=mobilni-fokus` (sprema se u localStorage), ili
 *   2. U konzoli: `__kaladontMobilniFokus.ukljuci()`
 * Isključivanje: `?dijagnostika=0` ili `__kaladontMobilniFokus.iskljuci()`
 * Izvoz na mobitelu: USB remote debug / eruda / Safari Web Inspector →
 *   `copy(__kaladontMobilniFokus.izvezi())` ili pregled `__kaladontMobilniFokus.status()`
 */
import {
  okruzenjeDopustaDijagnostiku,
  type OkruzenjeDijagnostike,
} from './dijagnostika-odbrojavanja.js';

const KLJUC_LS = 'kaladont_dijagnostika_mobilni_fokus_v1';
const MAX_ZAPISA = 400;

export type DogadajMobilnogFokusa =
  | 'session'
  | 'mount_forme'
  | 'unmount_forme'
  | 'autofokus_zahtjev'
  | 'autofokus_skip'
  | 'autofokus_okusaj'
  | 'autofokus_uspjeh'
  | 'autofokus_neuspjeh'
  | 'pocetni_fokus'
  | 'namjerni_blur'
  | 'focusin'
  | 'focusout'
  | 'vv_resize'
  | 'vv_scroll'
  | 'layout'
  | 'scroll_lock'
  | 'terminal_otkaz';

export type ZapisMobilnogFokusa = {
  tRelMs: number;
  tWallMs: number;
  dogadaj: DogadajMobilnogFokusa;
  partijaId?: string;
  turnToken?: string | null;
  redniUlazak?: number;
  prviPotezCovjeka?: boolean;
  inputDostupan?: boolean;
  inputDisabled?: boolean;
  activeJeUnos?: boolean;
  jeNaPotezu?: boolean;
  gameplayZavrsen?: boolean;
  namjernoZatvoren?: boolean;
  vvHeight?: number;
  vvWidth?: number;
  vvOffsetTop?: number;
  vvOffsetLeft?: number;
  innerHeight?: number;
  scrollY?: number;
  scrollLock?: boolean;
  formaRect?: { x: number; y: number; w: number; h: number } | null;
  inputRect?: { x: number; y: number; w: number; h: number } | null;
  gumbPosaljiRect?: { x: number; y: number; w: number; h: number } | null;
  gumbNeZnamRect?: { x: number; y: number; w: number; h: number } | null;
  timerRect?: { x: number; y: number; w: number; h: number } | null;
  detalj?: string;
};

let okruzenje: OkruzenjeDijagnostike = 'production';
let optIn = false;
let t0 = 0;
let ring: ZapisMobilnogFokusa[] = [];
let apiIzlozen = false;
let redniUlazak = 0;
let prviPotezCovjeka = true;
let dijagnostikaPartijaId: string | null = null;

function procitajOptIn(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const q = new URLSearchParams(window.location.search).get('dijagnostika');
    if (q === 'mobilni-fokus') {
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

export function dijagnostikaMobilnogFokusaAktivna(): boolean {
  return okruzenjeDopustaDijagnostiku(okruzenje) && optIn;
}

function rectSnap(el: Element | null | undefined): ZapisMobilnogFokusa['formaRect'] {
  if (!el || typeof el.getBoundingClientRect !== 'function') return null;
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
}

export function zabiljeziMobilniFokus(
  dogadaj: DogadajMobilnogFokusa,
  detalj?: Partial<ZapisMobilnogFokusa> & { detalj?: string },
): void {
  if (!dijagnostikaMobilnogFokusaAktivna()) return;
  if (!t0) t0 = performance.now();
  const zapis: ZapisMobilnogFokusa = {
    tRelMs: Math.round(performance.now() - t0),
    tWallMs: Date.now(),
    dogadaj,
    redniUlazak,
    prviPotezCovjeka,
    ...detalj,
  };
  ring.push(zapis);
  if (ring.length > MAX_ZAPISA) ring = ring.slice(-MAX_ZAPISA);
  try {
    console.info('[mobilni-fokus]', zapis);
  } catch {
    /* ignore */
  }
}

export function biljeziUlazakUMobilniFokus(): void {
  if (!dijagnostikaMobilnogFokusaAktivna()) return;
  redniUlazak += 1;
}

/** Reset zastavice za svaku novu partiju (ne na privremeni flicker jeNaPotezu). */
export function resetirajPrviPotezCovjekaZaPartiju(partijaId: string | null | undefined): void {
  if (!partijaId) return;
  if (partijaId === dijagnostikaPartijaId) return;
  dijagnostikaPartijaId = partijaId;
  prviPotezCovjeka = true;
}

/** Tek nakon stvarnog završetka prvog poteza čovjeka (novi ključ / terminal). */
export function oznaciPotezCovjekaZavrsen(): void {
  prviPotezCovjeka = false;
}

export function snimiLayoutMobilnogFokusa(opcije: {
  forma: Element | null;
  input: Element | null;
  gumbPosalji?: Element | null;
  gumbNeZnam?: Element | null;
  timer?: Element | null;
  scrollLock?: boolean;
}): Partial<ZapisMobilnogFokusa> {
  // Bez opt-ina nema querySelector / getBoundingClientRect mjerenja.
  if (!dijagnostikaMobilnogFokusaAktivna()) return {};
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  return {
    vvHeight: vv?.height,
    vvWidth: vv?.width,
    vvOffsetTop: vv?.offsetTop,
    vvOffsetLeft: vv?.offsetLeft,
    innerHeight: typeof window !== 'undefined' ? window.innerHeight : undefined,
    scrollY: typeof window !== 'undefined' ? window.scrollY : undefined,
    scrollLock: opcije.scrollLock,
    formaRect: rectSnap(opcije.forma),
    inputRect: rectSnap(opcije.input),
    gumbPosaljiRect: rectSnap(opcije.gumbPosalji ?? null),
    gumbNeZnamRect: rectSnap(opcije.gumbNeZnam ?? null),
    timerRect: rectSnap(opcije.timer ?? null),
  };
}

type Api = {
  ukljuci: () => string;
  iskljuci: () => string;
  izvezi: () => string;
  status: () => {
    aktivna: boolean;
    okruzenje: string;
    optIn: boolean;
    brojZapisa: number;
    redniUlazak: number;
  };
  isprazni: () => void;
};

function izveziJson(): string {
  return JSON.stringify(
    {
      verzija: 1,
      izvor: 'mobilni-fokus',
      izvezenoWallIso: new Date().toISOString(),
      okruzenje,
      optIn,
      aktivna: dijagnostikaMobilnogFokusaAktivna(),
      zapisi: ring,
    },
    null,
    2,
  );
}

function izloziApi(): void {
  if (apiIzlozen || typeof window === 'undefined') return;
  if (!okruzenjeDopustaDijagnostiku(okruzenje)) return;
  const api: Api = {
    ukljuci: () => {
      try {
        window.localStorage.setItem(KLJUC_LS, '1');
      } catch {
        /* ignore */
      }
      optIn = true;
      if (!t0) t0 = performance.now();
      zabiljeziMobilniFokus('session', { detalj: 'ukljuci' });
      return 'dijagnostika mobilnog fokusa uključena';
    },
    iskljuci: () => {
      zabiljeziMobilniFokus('session', { detalj: 'iskljuci' });
      try {
        window.localStorage.removeItem(KLJUC_LS);
      } catch {
        /* ignore */
      }
      optIn = false;
      return 'dijagnostika mobilnog fokusa isključena';
    },
    izvezi: () => {
      const json = izveziJson();
      console.info('[mobilni-fokus:izvoz]', json);
      return json;
    },
    status: () => ({
      aktivna: dijagnostikaMobilnogFokusaAktivna(),
      okruzenje,
      optIn,
      brojZapisa: ring.length,
      redniUlazak,
    }),
    isprazni: () => {
      ring = [];
    },
  };
  (window as unknown as { __kaladontMobilniFokus?: Api }).__kaladontMobilniFokus = api;
  apiIzlozen = true;
}

/** Poziva se iz root layouta uz odbrojavanje dijagnostiku. */
export function inicijalizirajDijagnostikuMobilnogFokusa(ulaz: {
  okruzenje: OkruzenjeDijagnostike;
}): void {
  okruzenje = ulaz.okruzenje;
  if (!okruzenjeDopustaDijagnostiku(okruzenje)) {
    optIn = false;
    return;
  }
  optIn = procitajOptIn();
  if (optIn && !t0) t0 = performance.now();
  izloziApi();
}

/** Samo testovi. */
export function resetirajDijagnostikuMobilnogFokusaZaTest(): void {
  okruzenje = 'production';
  optIn = false;
  t0 = 0;
  ring = [];
  apiIzlozen = false;
  redniUlazak = 0;
  prviPotezCovjeka = true;
  dijagnostikaPartijaId = null;
}
