import type { IshodDijeljenja } from './tipovi.js';

function jeAbortError(greska: unknown): boolean {
  if (typeof DOMException !== 'undefined' && greska instanceof DOMException) {
    return greska.name === 'AbortError';
  }
  return (
    typeof greska === 'object'
    && greska !== null
    && 'name' in greska
    && (greska as { name: unknown }).name === 'AbortError'
  );
}

function mozeNativeShare(tekst: string): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
  if (typeof navigator.canShare === 'function') {
    try {
      return navigator.canShare({ text: tekst });
    } catch {
      return false;
    }
  }
  return true;
}

async function kopirajClipboard(tekst: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || typeof navigator.clipboard?.writeText !== 'function') {
    return false;
  }
  try {
    await navigator.clipboard.writeText(tekst);
    return true;
  } catch {
    return false;
  }
}

function kopirajLegacy(tekst: string): boolean {
  if (typeof document === 'undefined' || typeof document.execCommand !== 'function') return false;
  const polje = document.createElement('textarea');
  if (!polje) return false;
  polje.value = tekst;
  polje.setAttribute('readonly', '');
  polje.setAttribute('aria-hidden', 'true');
  polje.style.position = 'fixed';
  polje.style.left = '-9999px';
  document.body.appendChild(polje);
  polje.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    polje.remove();
  }
}

async function kopirajSFallbackom(tekst: string): Promise<IshodDijeljenja> {
  if (await kopirajClipboard(tekst)) {
    return { status: 'kopirano', nacin: 'clipboard' };
  }
  if (kopirajLegacy(tekst)) {
    return { status: 'kopirano', nacin: 'legacy' };
  }
  return { status: 'neuspjeh' };
}

/**
 * Native share kad postoji; AbortError je odustajanje, ne greška i ne fallback.
 * Inače Clipboard API, zatim skriveni textarea + execCommand.
 */
export async function podijeliTekst(tekst: string): Promise<IshodDijeljenja> {
  const sadrzaj = tekst.trim();
  if (!sadrzaj) return { status: 'neuspjeh' };
  if (typeof window === 'undefined') return { status: 'neuspjeh' };

  if (mozeNativeShare(sadrzaj)) {
    try {
      await navigator.share({ text: sadrzaj });
      return { status: 'podijeljeno', nacin: 'native' };
    } catch (greska) {
      if (jeAbortError(greska)) return { status: 'otkazano' };
    }
  }

  return kopirajSFallbackom(sadrzaj);
}
