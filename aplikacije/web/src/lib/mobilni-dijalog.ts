/**
 * Pristupačni mobilni dijalog (#222 KT1): fokus trap, Escape, VV pozicija.
 * Ne koristi pratiMobilniUnos / zakljucajPozadinu.
 *
 * `aktivan === true` (samo potvrđen mobilni): početni fokus na „Ne”, Tab trap.
 * Desktop (`aktivan` false): bez autofokusa / Tab trapa; Escape i dalje zatvara.
 */

import type { MobilniViewportSnimka } from './mobilni-viewport.js';

const FOKUSABILNO =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function primijeniDijalogViewport(
  overlay: HTMLElement,
  snimka: MobilniViewportSnimka | null,
): void {
  if (!snimka || Math.abs(snimka.scale - 1) > 0.01) {
    overlay.style.removeProperty('top');
    overlay.style.removeProperty('height');
    overlay.style.removeProperty('width');
    overlay.style.removeProperty('left');
    return;
  }
  // VV koordinate u layout viewportu — dijalog ostaje iznad tipkovnice.
  overlay.style.top = `${snimka.offsetTop}px`;
  overlay.style.height = `${Math.max(0, snimka.visualBottom - snimka.offsetTop)}px`;
  overlay.style.left = `${snimka.offsetLeft}px`;
  overlay.style.width = `${snimka.width}px`;
}

/** Sigurni početni fokus: „Ne” (sporedni), inače sam dijalog — nikad „Da”. */
export function odaberiSigurniFokusDijaloga(dijalog: ParentNode): Element | null {
  return dijalog.querySelector('.sporedni-dijalog-gumb');
}

/**
 * Svelte action: Escape → onEscape; na mobilnom i fokus na „Ne” + Tab trap.
 * Ne vraća fokus na input pri destroy (C03 politika).
 */
export function mobilniDijalogTrap(
  dijalog: HTMLElement,
  opcije: { onEscape: () => void; aktivan?: boolean },
): {
  destroy: () => void;
  update: (o: { onEscape: () => void; aktivan?: boolean }) => void;
} {
  let onEscape = opcije.onEscape;
  /** Izričito true — desktop ne smije dobiti autofokus/Tab trap. */
  let aktivan = opcije.aktivan === true;
  let unisten = false;

  const fokusirajSigurno = () => {
    if (unisten || !aktivan || !dijalog.isConnected) return;
    const sigurni = odaberiSigurniFokusDijaloga(dijalog) as HTMLElement | null;
    (sigurni ?? dijalog).focus({ preventScroll: true });
  };

  const naEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    onEscape();
  };

  const naTabTrap = (event: KeyboardEvent) => {
    if (!aktivan || event.key !== 'Tab') return;
    const kandidati = [...dijalog.querySelectorAll<HTMLElement>(FOKUSABILNO)].filter(
      (el) => !el.hasAttribute('disabled') && el.offsetParent !== null,
    );
    if (kandidati.length === 0) {
      event.preventDefault();
      dijalog.focus({ preventScroll: true });
      return;
    }
    const prvi = kandidati[0]!;
    const zadnji = kandidati[kandidati.length - 1]!;
    const aktivniEl = document.activeElement as HTMLElement | null;
    if (event.shiftKey) {
      if (aktivniEl === prvi || !dijalog.contains(aktivniEl)) {
        event.preventDefault();
        zadnji.focus({ preventScroll: true });
      }
    } else if (aktivniEl === zadnji) {
      event.preventDefault();
      prvi.focus({ preventScroll: true });
    }
  };

  // Escape uvijek (desktop + mobilni) dok je dijalog montiran.
  window.addEventListener('keydown', naEscape, true);
  dijalog.addEventListener('keydown', naTabTrap);
  queueMicrotask(fokusirajSigurno);

  return {
    update(o) {
      onEscape = o.onEscape;
      const bio = aktivan;
      aktivan = o.aktivan === true;
      if (aktivan && !bio) queueMicrotask(fokusirajSigurno);
    },
    destroy() {
      unisten = true;
      window.removeEventListener('keydown', naEscape, true);
      dijalog.removeEventListener('keydown', naTabTrap);
      // Namjerno ne vraćamo fokus na prethodni input (ne forsiraj tipkovnicu).
    },
  };
}
