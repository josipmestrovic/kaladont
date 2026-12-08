/**
 * Geometrija mobilnog gameplay hosta (#222 C03).
 * Viewport = layout geometrija; nije dokaz otvorene tipkovnice.
 *
 * KT1 (uređaj): scroll dokumenta bez VV/resize eventa (neki Android) može
 * ostaviti zastarjeli --mg-usable-height dok hostTop nije ponovno izmjeren.
 *
 * Chrome na Androidu zna javiti visualViewport i innerHeight kao da je
 * adresna traka skrivena, dok documentElement.clientHeight ostaje stvarni
 * prostor stranice. Dok tipkovnica nije otvorena, donji rub ne ide ispod
 * tog clientHeight. Ograničava se rub (offsetTop + visina), ne samo visina.
 */

/**
 * Razlika veća od trake preglednika: visual viewport je smanjila tipkovnica.
 * Traka je deseci px; tipkovnica je znatno viša.
 */
const PRAG_OTVORENE_TIPKOVNICE_PX = 150;

export type MobilniViewportSnimka = {
  usableHeight: number;
  width: number;
  offsetTop: number;
  offsetLeft: number;
  scale: number;
  hostTop: number;
  visualBottom: number;
};

export type MobilniViewportUlaz = {
  /** VisualViewport ako postoji; inače null. */
  vvHeight: number | null;
  vvWidth: number | null;
  vvOffsetTop: number | null;
  vvOffsetLeft: number | null;
  vvScale: number | null;
  innerHeight: number;
  innerWidth: number;
  /** getBoundingClientRect().top hosta (layout viewport koordinate). */
  hostTop: number;
  /** Dodatni donji padding (ne safe-area — to ide u CSS). */
  paddingBottom?: number;
  /**
   * document.documentElement.clientHeight.
   * Dok tipkovnica nije otvorena, donji rub ne ide ispod ove visine.
   */
  layoutClientHeight?: number | null;
};

/**
 * Donji rub u layout koordinatama.
 * Bez clientHeight ili uz otvorenu tipkovnicu ostaje visualViewport
 * (offsetTop + visina). Inače ne prelazi clientHeight.
 * Razlika manja od 1 px je subpiksel, ne traka preglednika.
 */
export function ograniceniDonjiRub(ulaz: {
  vvBottom: number;
  innerHeight: number;
  layoutClientHeight?: number | null;
}): number {
  const client = ulaz.layoutClientHeight;
  if (client == null || !Number.isFinite(client) || client <= 0) return ulaz.vvBottom;
  const layout = Math.max(ulaz.innerHeight, client);
  if (layout - ulaz.vvBottom > PRAG_OTVORENE_TIPKOVNICE_PX) return ulaz.vvBottom;
  if (ulaz.vvBottom > client + 1) return client;
  return ulaz.vvBottom;
}

/**
 * Korisna visina hosta: vizualni donji rub minus vrh hosta.
 * Ako je host djelomično iznad vidljivog VV (hostTop < offsetTop),
 * i dalje koristimo visualBottom - hostTop da ne „izgubimo” sadržaj iznad.
 */
export function izracunajMobilniViewport(ulaz: MobilniViewportUlaz): MobilniViewportSnimka {
  const imaVv = ulaz.vvHeight != null && Number.isFinite(ulaz.vvHeight);
  const offsetTop = imaVv ? (ulaz.vvOffsetTop ?? 0) : 0;
  const offsetLeft = imaVv ? (ulaz.vvOffsetLeft ?? 0) : 0;
  const height = imaVv ? (ulaz.vvHeight as number) : ulaz.innerHeight;
  const width = imaVv && ulaz.vvWidth != null ? ulaz.vvWidth : ulaz.innerWidth;
  const scale = imaVv && ulaz.vvScale != null ? ulaz.vvScale : 1;
  const visualBottom = ograniceniDonjiRub({
    vvBottom: offsetTop + height,
    innerHeight: ulaz.innerHeight,
    layoutClientHeight: ulaz.layoutClientHeight,
  });
  const padding = Math.max(0, ulaz.paddingBottom ?? 0);
  const usableHeight = Math.max(0, visualBottom - ulaz.hostTop - padding);
  return {
    usableHeight,
    width: Math.max(0, width),
    offsetTop,
    offsetLeft,
    scale,
    hostTop: ulaz.hostTop,
    visualBottom,
  };
}

export function jeZumiranViewport(scale: number, prag = 0.01): boolean {
  return Math.abs(scale - 1) > prag;
}

export type MobilniViewportPretplata = {
  osvjezi: () => void;
  destroy: () => void;
};

type ViewportApi = {
  addEventListener: (type: string, fn: () => void) => void;
  removeEventListener: (type: string, fn: () => void) => void;
  height: number;
  width: number;
  offsetTop: number;
  offsetLeft: number;
  scale: number;
};

/**
 * Event-driven pretplata uz rAF coalesce. Bez polling petlje.
 */
export function pretplatiMobilniViewport(opcije: {
  host: HTMLElement;
  naSnimku: (snimka: MobilniViewportSnimka) => void;
  visualViewport?: ViewportApi | null;
  windowObj?: Window & typeof globalThis;
  paddingBottom?: number;
}): MobilniViewportPretplata {
  const win = opcije.windowObj ?? (typeof window !== 'undefined' ? window : null);
  if (!win) {
    return { osvjezi: () => {}, destroy: () => {} };
  }
  const vv =
    opcije.visualViewport !== undefined
      ? opcije.visualViewport
      : (win.visualViewport as ViewportApi | null | undefined) ?? null;

  let okvir = 0;
  let unisten = false;

  const snimi = () => {
    if (unisten) return;
    const rect = opcije.host.getBoundingClientRect();
    const snimka = izracunajMobilniViewport({
      vvHeight: vv?.height ?? null,
      vvWidth: vv?.width ?? null,
      vvOffsetTop: vv?.offsetTop ?? null,
      vvOffsetLeft: vv?.offsetLeft ?? null,
      vvScale: vv?.scale ?? null,
      innerHeight: win.innerHeight,
      innerWidth: win.innerWidth,
      hostTop: rect.top,
      paddingBottom: opcije.paddingBottom,
      layoutClientHeight: win.document?.documentElement?.clientHeight ?? null,
    });
    opcije.naSnimku(snimka);
  };

  const zakazi = () => {
    if (unisten) return;
    cancelAnimationFrame(okvir);
    okvir = requestAnimationFrame(() => {
      okvir = 0;
      snimi();
    });
  };

  const naVv = () => zakazi();
  const naWin = () => zakazi();

  vv?.addEventListener('resize', naVv);
  vv?.addEventListener('scroll', naVv);
  win.addEventListener('resize', naWin);
  win.addEventListener('orientationchange', naWin);
  // hostTop može zastarjeti kad se dokument pomakne bez VV/resize hosta (Android).
  win.addEventListener('scroll', naWin, { passive: true, capture: true });

  const ro =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => zakazi())
      : null;
  ro?.observe(opcije.host);
  // Traka mijenja clientHeight i kad visualViewport ne pošalje resize.
  const korijen = win.document?.documentElement;
  if (korijen && korijen !== opcije.host) ro?.observe(korijen);

  snimi();

  return {
    osvjezi: zakazi,
    destroy() {
      unisten = true;
      cancelAnimationFrame(okvir);
      vv?.removeEventListener('resize', naVv);
      vv?.removeEventListener('scroll', naVv);
      win.removeEventListener('resize', naWin);
      win.removeEventListener('orientationchange', naWin);
      win.removeEventListener('scroll', naWin, true);
      ro?.disconnect();
    },
  };
}

let zadnjaPrimijenjenaSnimka: MobilniViewportSnimka | null = null;

/** Zadnja snimka koja je stvarno upisana na host. Dijagnostika je samo čita. */
export function zadnjaMobilniViewportSnimka(): MobilniViewportSnimka | null {
  return zadnjaPrimijenjenaSnimka;
}

export function primijeniMobilniViewportCss(
  host: HTMLElement,
  snimka: MobilniViewportSnimka | null,
): void {
  zadnjaPrimijenjenaSnimka = snimka;
  if (!snimka) {
    host.style.removeProperty('--mg-usable-height');
    host.style.removeProperty('--mg-vv-offset-top');
    host.style.removeProperty('--mg-vv-width');
    host.style.removeProperty('--mg-zoomed');
    return;
  }
  host.style.setProperty('--mg-usable-height', `${snimka.usableHeight}px`);
  host.style.setProperty('--mg-vv-offset-top', `${snimka.offsetTop}px`);
  host.style.setProperty('--mg-vv-width', `${snimka.width}px`);
  host.style.setProperty('--mg-zoomed', jeZumiranViewport(snimka.scale) ? '1' : '0');
}
