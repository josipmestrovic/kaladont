import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  otkljucajPozadinu,
  resetirajZakljucajPozadinuZaTest,
  zakljucajPozadinu,
} from './zakljucaj-pozadinu.js';

function stvoriDom() {
  const html = {
    classList: {
      _set: new Set<string>(),
      add(k: string) {
        this._set.add(k);
      },
      remove(k: string) {
        this._set.delete(k);
      },
      contains(k: string) {
        return this._set.has(k);
      },
    },
  };
  const bodyStyle: Record<string, string> = {};
  const body = {
    classList: {
      _set: new Set<string>(),
      add(k: string) {
        this._set.add(k);
      },
      remove(k: string) {
        this._set.delete(k);
      },
      contains(k: string) {
        return this._set.has(k);
      },
    },
    style: {
      setProperty(name: string, value: string) {
        bodyStyle[name] = value;
      },
      removeProperty(name: string) {
        delete bodyStyle[name];
      },
      get position() {
        return bodyStyle.position ?? '';
      },
      set position(v: string) {
        if (v) bodyStyle.position = v;
        else delete bodyStyle.position;
      },
      get top() {
        return bodyStyle.top ?? '';
      },
      set top(v: string) {
        if (v) bodyStyle.top = v;
        else delete bodyStyle.top;
      },
      get width() {
        return bodyStyle.width ?? '';
      },
      set width(v: string) {
        if (v) bodyStyle.width = v;
        else delete bodyStyle.width;
      },
    },
  };
  return { html, body, bodyStyle };
}

beforeEach(() => {
  const { html, body } = stvoriDom();
  const scrollTo = vi.fn();
  vi.stubGlobal('document', {
    documentElement: html,
    body,
  });
  vi.stubGlobal('window', {
    scrollY: 40,
    scrollTo,
  });
});

afterEach(() => {
  resetirajZakljucajPozadinuZaTest();
  vi.unstubAllGlobals();
});

describe('zakljucaj-pozadinu', () => {
  it('ref-count: drugi unlock ne skida lock prerano', () => {
    const klasa = 'mobilni-fokus-pozadina';
    const html = document.documentElement;
    const body = document.body;

    zakljucajPozadinu();
    zakljucajPozadinu();
    expect(html.classList.contains(klasa)).toBe(true);
    expect(body.style.position).toBe('fixed');

    otkljucajPozadinu();
    expect(html.classList.contains(klasa)).toBe(true);
    otkljucajPozadinu();
    expect(html.classList.contains(klasa)).toBe(false);
    expect(body.style.position).toBe('');
    expect(window.scrollTo).toHaveBeenCalledWith(0, 40);
  });
});
