import {
  pokreniJednokratniUlaz,
  type JednokratniUlazCleanup,
  type JednokratniUlazOpcije,
} from './jednokratni-ulaz.js';

/**
 * Kolekcija aktivnih one-shot ulaza.
 * Završetak (end/cancel/motion-off/skip/unmount) automatski skida zapis —
 * ne ovisi o tome zove li helper interno svoj cleanup umjesto potrošačeva omotača.
 */
export function stvoriPraceneUlaze() {
  const aktivni = new Set<JednokratniUlazCleanup>();

  return {
    get broj() {
      return aktivni.size;
    },

    pokreni(element: HTMLElement, opcije: JednokratniUlazOpcije): JednokratniUlazCleanup {
      let cleanup!: JednokratniUlazCleanup;
      cleanup = pokreniJednokratniUlaz(element, {
        ...opcije,
        onOcisceno: () => {
          aktivni.delete(cleanup);
          opcije.onOcisceno?.();
        },
      });
      if (cleanup.aktivan) aktivni.add(cleanup);
      return cleanup;
    },

    ocistiSve() {
      const kopija = [...aktivni];
      aktivni.clear();
      for (const ocisti of kopija) ocisti();
    },
  };
}

export type PraceniUlazi = ReturnType<typeof stvoriPraceneUlaze>;
