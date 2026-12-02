import { describe, expect, it, vi } from 'vitest';
import {
  mobilniDijalogTrap,
  odaberiSigurniFokusDijaloga,
  primijeniDijalogViewport,
} from './mobilni-dijalog.js';
import type { MobilniViewportSnimka } from './mobilni-viewport.js';

function snimka(djelomicno: Partial<MobilniViewportSnimka>): MobilniViewportSnimka {
  return {
    usableHeight: 400,
    visualBottom: 600,
    offsetTop: 100,
    offsetLeft: 0,
    width: 360,
    scale: 1,
    hostTop: 120,
    ...djelomicno,
  };
}

describe('primijeniDijalogViewport', () => {
  it('KT1: pozicionira overlay u VV; zoom/null čisti stil', () => {
    const el = {
      style: {
        top: '',
        height: '',
        width: '',
        left: '',
        removeProperty: vi.fn(function (this: { top: string }, prop: string) {
          if (prop === 'top') this.top = '';
        }),
      },
    } as unknown as HTMLElement;

    primijeniDijalogViewport(el, snimka({}));
    expect(el.style.top).toBe('100px');
    expect(el.style.height).toBe('500px'); // visualBottom 600 - offsetTop 100
    expect(el.style.left).toBe('0px');
    expect(el.style.width).toBe('360px');

    primijeniDijalogViewport(el, snimka({ scale: 1.2 }));
    expect(el.style.removeProperty).toHaveBeenCalled();

    primijeniDijalogViewport(el, null);
    expect(el.style.removeProperty).toHaveBeenCalled();
  });
});

describe('odaberiSigurniFokusDijaloga', () => {
  it('KT1: bira Ne, ne Da', () => {
    const ne = { className: 'sporedni-dijalog-gumb' };
    const dijalog = {
      querySelector: (sel: string) => (sel === '.sporedni-dijalog-gumb' ? ne : null),
    } as unknown as ParentNode;
    expect(odaberiSigurniFokusDijaloga(dijalog)).toBe(ne);
  });

  it('KT1: bez Ne vraća null (fallback na dijalog u actionu)', () => {
    const dijalog = {
      querySelector: () => null,
    } as unknown as ParentNode;
    expect(odaberiSigurniFokusDijaloga(dijalog)).toBeNull();
  });
});

describe('mobilniDijalogTrap', () => {
  it('KT1: aktivan fokusira Ne; destroy sprječava odgođeni fokus; Escape zove onEscape', async () => {
    const listeners = new Map<string, EventListener>();
    const ne = {
      focus: vi.fn(),
    };
    const da = { focus: vi.fn() };
    const dijalog = {
      isConnected: true,
      querySelector: (sel: string) => {
        if (sel === '.sporedni-dijalog-gumb') return ne;
        if (sel === 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') {
          return da;
        }
        return null;
      },
      querySelectorAll: () => [da, ne],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      focus: vi.fn(),
      contains: () => true,
    } as unknown as HTMLElement;

    const win = {
      addEventListener: (type: string, fn: EventListener, opts?: boolean) => {
        listeners.set(`${type}:${opts === true}`, fn);
      },
      removeEventListener: (type: string, fn: EventListener, opts?: boolean) => {
        if (listeners.get(`${type}:${opts === true}`) === fn) {
          listeners.delete(`${type}:${opts === true}`);
        }
      },
    };
    vi.stubGlobal('window', win);

    const onEscape = vi.fn();
    const trap = mobilniDijalogTrap(dijalog, { onEscape, aktivan: true });
    await Promise.resolve();
    expect(ne.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(da.focus).not.toHaveBeenCalled();

    const escapeFn = listeners.get('keydown:true');
    expect(escapeFn).toBeTypeOf('function');
    escapeFn?.({ key: 'Escape', preventDefault() {}, stopPropagation() {} } as unknown as KeyboardEvent);
    expect(onEscape).toHaveBeenCalledTimes(1);

    trap.destroy();
    // Nakon destroy odgođeni microtask ne smije fokusirati (unisten).
    (dijalog as unknown as { isConnected: boolean }).isConnected = false;
    await Promise.resolve();
    expect(ne.focus).toHaveBeenCalledTimes(1);

    vi.unstubAllGlobals();
  });

  it('KT1: neaktivan (desktop) ne autofokusira', async () => {
    const ne = { focus: vi.fn() };
    const dijalog = {
      isConnected: true,
      querySelector: () => ne,
      querySelectorAll: () => [],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      focus: vi.fn(),
    } as unknown as HTMLElement;
    vi.stubGlobal('window', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    const trap = mobilniDijalogTrap(dijalog, { onEscape: vi.fn(), aktivan: false });
    await Promise.resolve();
    expect(ne.focus).not.toHaveBeenCalled();
    trap.destroy();
    vi.unstubAllGlobals();
  });
});
