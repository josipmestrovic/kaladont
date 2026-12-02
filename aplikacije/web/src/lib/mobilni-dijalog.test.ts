import { describe, expect, it, vi } from 'vitest';
import { primijeniDijalogViewport } from './mobilni-dijalog.js';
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
