/**
 * Pristupačni mobilni dijalog (#222 KT1): fokus trap, Escape, VV pozicija.
 * Ne koristi pratiMobilniUnos / zakljucajPozadinu.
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

/**
 * Svelte action: fokus na dijalog, Tab trap, Escape → onEscape.
 * Ne vraća fokus na input pri destroy (C03 politika).
 */
export function mobilniDijalogTrap(
  dijalog: HTMLElement,
  opcije: { onEscape: () => void },
): { destroy: () => void; update: (o: { onEscape: () => void }) => void } {
  let onEscape = opcije.onEscape;
  const prethodni = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;

  const fokusirajPrvi = () => {
    const kandidati = dijalog.querySelectorAll<HTMLElement>(FOKUSABILNO);
    const prvi = kandidati[0] ?? dijalog;
    prvi.focus({ preventScroll: true });
  };

  const naKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onEscape();
      return;
    }
    if (event.key !== 'Tab') return;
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
    const aktivni = document.activeElement as HTMLElement | null;
    if (event.shiftKey) {
      if (aktivni === prvi || !dijalog.contains(aktivni)) {
        event.preventDefault();
        zadnji.focus({ preventScroll: true });
      }
    } else if (aktivni === zadnji) {
      event.preventDefault();
      prvi.focus({ preventScroll: true });
    }
  };

  dijalog.addEventListener('keydown', naKeyDown);
  queueMicrotask(fokusirajPrvi);

  return {
    update(o) {
      onEscape = o.onEscape;
    },
    destroy() {
      dijalog.removeEventListener('keydown', naKeyDown);
      // Namjerno ne vraćamo fokus na prethodni input (ne forsiraj tipkovnicu).
      void prethodni;
    },
  };
}
