import { describe, expect, it } from 'vitest';
import { trebaVratitiFokusMobilnogUnosa } from './mobilni-fokus-unosa.js';

function element(
  tag: string,
  opcije?: { dijalog?: boolean; poveznica?: boolean },
): HTMLElement {
  const cvor = {
    tagName: tag,
    isConnected: true,
    getAttribute: () => null,
    closest(selektor: string) {
      if (opcije?.dijalog && selektor.includes('dialog')) return cvor;
      if (opcije?.poveznica && selektor.includes('a[href]')) return cvor;
      return null;
    },
  };
  return cvor as unknown as HTMLElement;
}

describe('trebaVratitiFokusMobilnogUnosa', () => {
  const input = element('INPUT');

  it('vraća fokus kad nema novog odabira', () => {
    expect(trebaVratitiFokusMobilnogUnosa({
      dijalogOtvoren: false,
      napustaPartiju: false,
      input,
      relatedTarget: null,
      aktivniElement: null,
    })).toBe(true);
  });

  it('ne radi ništa ako je input već aktivan', () => {
    expect(trebaVratitiFokusMobilnogUnosa({
      dijalogOtvoren: false,
      napustaPartiju: false,
      input,
      relatedTarget: null,
      aktivniElement: input,
    })).toBe(false);
  });

  it('ne vraća fokus u otvoreni dijalog ni na poveznicu za napuštanje', () => {
    const uDijalogu = element('BUTTON', { dijalog: true });
    expect(trebaVratitiFokusMobilnogUnosa({
      dijalogOtvoren: false,
      napustaPartiju: false,
      input,
      relatedTarget: uDijalogu,
      aktivniElement: uDijalogu,
    })).toBe(false);
    expect(trebaVratitiFokusMobilnogUnosa({
      dijalogOtvoren: true,
      napustaPartiju: false,
      input,
      relatedTarget: null,
      aktivniElement: null,
    })).toBe(false);
    const poveznica = element('A', { poveznica: true });
    expect(trebaVratitiFokusMobilnogUnosa({
      dijalogOtvoren: false,
      napustaPartiju: false,
      input,
      relatedTarget: poveznica,
      aktivniElement: poveznica,
    })).toBe(false);
    expect(trebaVratitiFokusMobilnogUnosa({
      dijalogOtvoren: false,
      napustaPartiju: true,
      input,
      relatedTarget: null,
      aktivniElement: null,
    })).toBe(false);
  });

  it('gumb unutar docka nije razlog da fokus ostane tamo', () => {
    const dock = { contains: (cilj: unknown) => cilj !== input };
    const unos = {
      tagName: 'INPUT',
      isConnected: true,
      closest: () => dock,
    } as unknown as HTMLElement;
    const gumb = element('BUTTON');
    expect(trebaVratitiFokusMobilnogUnosa({
      dijalogOtvoren: false,
      napustaPartiju: false,
      input: unos,
      relatedTarget: gumb,
      aktivniElement: gumb,
    })).toBe(true);
  });
});
