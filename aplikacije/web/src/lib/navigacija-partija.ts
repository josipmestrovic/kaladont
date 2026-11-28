/**
 * Zajednička navigacija na /partija: preloadCode, dedupe i retry nakon rejecta.
 * Bez preloadData — +page.ts vraća samo id.
 */

import {
  dijagnostikaAktivna,
  zabiljeziKlijentskoOdbrojavanje,
} from './dijagnostika-odbrojavanja.js';

export type NavigacijaPartijeApi = {
  goto: (url: string) => Promise<unknown>;
  preloadCode: (url: string) => Promise<unknown>;
};

export type IdiNaPartijuOpcije = {
  izvor: string;
  /** Zadano true — fire-and-forget preload prije goto. */
  preload?: boolean;
};

let navigiranPartijaId: string | null = null;
const preloadUTijeku = new Map<string, Promise<void>>();
let apiOverride: NavigacijaPartijeApi | null = null;
let defaultApiPromise: Promise<NavigacijaPartijeApi> | null = null;

async function dohvatiApi(): Promise<NavigacijaPartijeApi> {
  if (apiOverride) return apiOverride;
  if (!defaultApiPromise) {
    defaultApiPromise = import('$app/navigation').then((m) => ({
      goto: (url: string) => m.goto(url),
      preloadCode: (url: string) => m.preloadCode(url),
    }));
  }
  return defaultApiPromise;
}

/** Testovi: ubaci mock goto/preloadCode umjesto `$app/navigation`. */
export function postaviNavigacijaOvisnostiZaTestove(api: NavigacijaPartijeApi | null): void {
  apiOverride = api;
  defaultApiPromise = null;
}

export function resetirajNavigacijuPartijeZaTestove(): void {
  navigiranPartijaId = null;
  preloadUTijeku.clear();
}

export function putanjaPartije(partijaId: string): string {
  return `/partija/${partijaId}`;
}

/** Stale-guard za async učitavanje chunkova/konfeta (generacijski token). */
export function smijePrimijenitiUcitavanje(generacija: number, aktivna: number): boolean {
  return generacija === aktivna;
}

/**
 * Fire-and-forget preload JS chunkova rute. Nikad ne baca.
 * In-flight dedupe po partijaId.
 */
export function preloadRutePartije(partijaId: string): void {
  if (!partijaId) return;
  if (preloadUTijeku.has(partijaId)) return;
  const putanja = putanjaPartije(partijaId);
  const promise = (async () => {
    try {
      const api = await dohvatiApi();
      await api.preloadCode(putanja);
      if (dijagnostikaAktivna()) {
        try {
          zabiljeziKlijentskoOdbrojavanje({
            dogadaj: 'preload',
            partijaId,
            putanja,
            detalj: 'ruta_preload_ok',
          });
        } catch {
          /* ignore */
        }
      }
    } catch {
      if (dijagnostikaAktivna()) {
        try {
          zabiljeziKlijentskoOdbrojavanje({
            dogadaj: 'preload',
            partijaId,
            putanja,
            detalj: 'ruta_preload_fail',
          });
        } catch {
          /* ignore */
        }
      }
    } finally {
      preloadUTijeku.delete(partijaId);
    }
  })();
  preloadUTijeku.set(partijaId, promise);
  void promise;
}

/**
 * Sinkrono postavi dedupe zastavicu, opcionalno preload, zatim goto.
 * Isti ID → no-op. Reject goto → reset zastavice za taj ID (retry).
 */
export function idiNaPartiju(partijaId: string, opcije: IdiNaPartijuOpcije): void {
  if (!partijaId) return;
  if (navigiranPartijaId === partijaId) return;
  navigiranPartijaId = partijaId;
  const putanja = putanjaPartije(partijaId);
  const izvor = opcije.izvor;

  if (opcije.preload !== false) {
    preloadRutePartije(partijaId);
  }

  if (dijagnostikaAktivna()) {
    try {
      zabiljeziKlijentskoOdbrojavanje({
        dogadaj: 'goto_start',
        partijaId,
        faza: 'pocetak',
        putanja,
        detalj: izvor,
      });
    } catch {
      /* ignore */
    }
  }

  void (async () => {
    try {
      const api = await dohvatiApi();
      await api.goto(putanja);
      if (dijagnostikaAktivna()) {
        try {
          zabiljeziKlijentskoOdbrojavanje({
            dogadaj: 'goto_end',
            partijaId,
            faza: 'pocetak',
            putanja,
            detalj: izvor,
          });
        } catch {
          /* ignore */
        }
      }
    } catch {
      if (navigiranPartijaId === partijaId) {
        navigiranPartijaId = null;
      }
    }
  })();
}
