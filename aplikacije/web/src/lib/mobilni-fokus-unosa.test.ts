import { describe, expect, it } from 'vitest';
import {
  jeLegitimanOdabirFokusa,
  trebaVratitiFokusMobilnogUnosa,
  trebaVratitiFokusNakonVanjskogKlika,
} from './mobilni-fokus-unosa.js';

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

describe('jeLegitimanOdabirFokusa', () => {
  type Lazni = {
    tagName: string;
    isConnected: boolean;
    parentElement: Lazni | null;
    atributi: Record<string, string>;
    getAttribute: (ime: string) => string | null;
    hasAttribute: (ime: string) => boolean;
    closest: (selektor: string) => Lazni | null;
    contains: (cilj: unknown) => boolean;
  };

  function stablo(
    tag: string,
    roditelj: Lazni | null = null,
    atributi: Record<string, string> = {},
  ): Lazni {
    const cvor: Lazni = {
      tagName: tag,
      isConnected: true,
      parentElement: roditelj,
      atributi,
      getAttribute: (ime) => atributi[ime] ?? null,
      hasAttribute: (ime) => ime in atributi,
      closest(selektor) {
        let trenutni: Lazni | null = cvor;
        while (trenutni) {
          const dijalog = selektor.includes('dialog')
            && (trenutni.atributi.role === 'dialog' || trenutni.tagName === 'DIALOG');
          const izlaz = selektor.includes('a[href]') && trenutni.tagName === 'A' && 'href' in trenutni.atributi;
          const napusti = selektor.includes('napusti-igru') && trenutni.atributi.class?.includes('napusti-igru');
          if (dijalog || izlaz || napusti) return trenutni;
          trenutni = trenutni.parentElement;
        }
        return null;
      },
      contains(cilj) {
        let trenutni = cilj as Lazni | null;
        while (trenutni) {
          if (trenutni === cvor) return true;
          trenutni = trenutni.parentElement;
        }
        return false;
      },
    };
    return cvor;
  }

  const input = stablo('INPUT') as unknown as HTMLElement;

  it('gumb, dijete gumba, contenteditable i tabindex izvan docka zadržavaju odabir', () => {
    const gumb = stablo('BUTTON');
    const dijete = stablo('SPAN', gumb);
    const uredljivo = stablo('DIV', null, { contenteditable: 'true' });
    const tab = stablo('DIV', null, { tabindex: '0' });
    expect(jeLegitimanOdabirFokusa(gumb as unknown as EventTarget, input)).toBe(true);
    expect(jeLegitimanOdabirFokusa(dijete as unknown as EventTarget, input)).toBe(true);
    expect(jeLegitimanOdabirFokusa(uredljivo as unknown as EventTarget, input)).toBe(true);
    expect(jeLegitimanOdabirFokusa(tab as unknown as EventTarget, input)).toBe(true);
    expect(trebaVratitiFokusMobilnogUnosa({
      dijalogOtvoren: false,
      napustaPartiju: false,
      input,
      relatedTarget: dijete as unknown as EventTarget,
      aktivniElement: gumb as unknown as EventTarget,
    })).toBe(false);
  });

  it('prazan gameplay i dock i dalje pripadaju unosu', () => {
    const dock = stablo('DIV', null, { 'data-testid': 'mobilni-unos' });
    const unos = stablo('INPUT', dock);
    unos.closest = () => dock;
    const prazno = stablo('DIV');
    const gumbDocka = stablo('BUTTON', dock);
    expect(jeLegitimanOdabirFokusa(prazno as unknown as EventTarget, unos as unknown as HTMLElement)).toBe(false);
    expect(jeLegitimanOdabirFokusa(gumbDocka as unknown as EventTarget, unos as unknown as HTMLElement)).toBe(false);
    expect(jeLegitimanOdabirFokusa(dock as unknown as EventTarget, unos as unknown as HTMLElement)).toBe(false);
  });
});

describe('trebaVratitiFokusNakonVanjskogKlika', () => {
  const input = {
    tagName: 'INPUT',
    isConnected: true,
    parentElement: null,
    getAttribute: () => null,
    hasAttribute: () => false,
    closest: () => null,
  } as unknown as HTMLElement;
  const tijelo = { tagName: 'BODY', parentElement: null, getAttribute: () => null, hasAttribute: () => false, closest: () => null };
  const gumb = { tagName: 'BUTTON', parentElement: null, getAttribute: () => null, hasAttribute: () => false, closest: () => null };

  it('vraća fokus kad gumb samo odradi akciju i ništa nije otvoreno', () => {
    expect(trebaVratitiFokusNakonVanjskogKlika({
      dijalogOtvoren: false,
      izbornikOtvoren: false,
      napustaPartiju: false,
      input,
      aktivniElement: gumb as unknown as EventTarget,
    })).toBe(true);
    expect(trebaVratitiFokusNakonVanjskogKlika({
      dijalogOtvoren: false,
      izbornikOtvoren: false,
      napustaPartiju: false,
      input,
      aktivniElement: tijelo as unknown as EventTarget,
    })).toBe(true);
  });

  it('ne dira unos dok je izbornik ili dijalog otvoren, ni poveznicu za izlaz', () => {
    expect(trebaVratitiFokusNakonVanjskogKlika({
      dijalogOtvoren: false,
      izbornikOtvoren: true,
      napustaPartiju: false,
      input,
      aktivniElement: gumb as unknown as EventTarget,
    })).toBe(false);
    expect(trebaVratitiFokusNakonVanjskogKlika({
      dijalogOtvoren: true,
      izbornikOtvoren: false,
      napustaPartiju: false,
      input,
      aktivniElement: null,
    })).toBe(false);
    expect(trebaVratitiFokusNakonVanjskogKlika({
      dijalogOtvoren: false,
      izbornikOtvoren: false,
      napustaPartiju: true,
      input,
      aktivniElement: null,
    })).toBe(false);
    expect(trebaVratitiFokusNakonVanjskogKlika({
      dijalogOtvoren: false,
      izbornikOtvoren: false,
      napustaPartiju: false,
      input,
      aktivniElement: input,
    })).toBe(false);
    const izlaz = {
      tagName: 'A',
      parentElement: null,
      getAttribute: () => null,
      hasAttribute: (ime: string) => ime === 'href',
      closest: (selektor: string) => (selektor.includes('a[href]') ? izlaz : null),
    };
    expect(trebaVratitiFokusNakonVanjskogKlika({
      dijalogOtvoren: false,
      izbornikOtvoren: false,
      napustaPartiju: false,
      input,
      aktivniElement: izlaz as unknown as EventTarget,
    })).toBe(false);
    expect(trebaVratitiFokusNakonVanjskogKlika({
      dijalogOtvoren: false,
      izbornikOtvoren: false,
      napustaPartiju: false,
      input,
      aktivniElement: tijelo as unknown as EventTarget,
      ciljKlika: izlaz as unknown as EventTarget,
    })).toBe(false);
    const neZnam = {
      tagName: 'BUTTON',
      parentElement: null,
      getAttribute: () => null,
      hasAttribute: () => false,
      closest: (selektor: string) => (selektor.includes('napusti-igru') ? neZnam : null),
    };
    expect(trebaVratitiFokusNakonVanjskogKlika({
      dijalogOtvoren: false,
      izbornikOtvoren: false,
      napustaPartiju: false,
      input,
      aktivniElement: neZnam as unknown as EventTarget,
      ciljKlika: neZnam as unknown as EventTarget,
    })).toBe(true);
  });
});
