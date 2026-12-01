/**
 * Zajednička navigacija na /partija: preloadCode rute, dedupe i životni ciklus.
 * Bez preloadData — +page.ts vraća samo id.
 *
 * SvelteKit: preloadCode('/partija/*') učitava JS chunkove dinamičke rute
 * bez stvarnog ID-a i bez load() / API poziva.
 */

import type { FazaOdbrojavanja } from './dijagnostika-odbrojavanja.js';
import {
  dijagnostikaAktivna,
  zabiljeziKlijentskoOdbrojavanje,
} from './dijagnostika-odbrojavanja.js';

/** Wildcard putanja za preload koda rute (SvelteKit pathname match). */
export const PUTANJA_KODA_PARTIJE = '/partija/*';

export type NavigacijaPartijeGotoOpcije = {
  replaceState?: boolean;
};

export type NavigacijaPartijeApi = {
  goto: (url: string, opcije?: NavigacijaPartijeGotoOpcije) => Promise<unknown>;
  preloadCode: (pathname: string) => Promise<unknown>;
};

export type RazlogGreskeNavigacijePartije = 'reject' | 'otkazano';

export type IdiNaPartijuOpcije = {
  izvor: string;
  /** Zadano true — fire-and-forget preload koda rute prije goto. */
  preload?: boolean;
  /** Serverski deadline (npr. pocetakIso) za korelaciju goto_start/end. */
  deadlineIso?: string;
  faza?: FazaOdbrojavanja;
  /** #208: zamijeni prolaznu rutu (red/zagrijavanje) umjesto pusha u history. */
  replaceState?: boolean;
  /**
   * Samo za ovu navigacijsku sekvencu. Zastarjeli callback (otkaz / supersede)
   * ne dira novo stanje — poziva se isključivo dok je sekvenca još aktualna
   * ili u trenutku otkaza te sekvence.
   */
  onGreska?: (razlog: RazlogGreskeNavigacijePartije) => void;
  /** Uspješan goto ove sekvence (ne poziva se nakon otkaza/supersedea). */
  onGotovo?: () => void;
};

type PreloadStanju = 'idle' | 'u_tijeku' | 'ok' | 'fail';

type AktivnaNavigacija = {
  partijaId: string;
  sekvenca: number;
  stanje: 'u_tijeku' | 'gotovo';
  onGreska?: (razlog: RazlogGreskeNavigacijePartije) => void;
  onGotovo?: () => void;
};

let aktivnaNavigacija: AktivnaNavigacija | null = null;
let navigacijaSekvenca = 0;
let preloadStanju: PreloadStanju = 'idle';
let preloadPromise: Promise<void> | null = null;
let apiOverride: NavigacijaPartijeApi | null = null;
let defaultApiPromise: Promise<NavigacijaPartijeApi> | null = null;

async function dohvatiApi(): Promise<NavigacijaPartijeApi> {
  if (apiOverride) return apiOverride;
  if (!defaultApiPromise) {
    defaultApiPromise = import('$app/navigation').then((m) => ({
      goto: (url: string, opcije?: NavigacijaPartijeGotoOpcije) =>
        m.goto(url, opcije?.replaceState ? { replaceState: true } : undefined),
      preloadCode: (pathname: string) => m.preloadCode(pathname),
    }));
  }
  return defaultApiPromise;
}

/** Testovi: ubaci mock goto/preloadCode umjesto `$app/navigation`. */
export function postaviNavigacijaOvisnostiZaTestove(api: NavigacijaPartijeApi | null): void {
  apiOverride = api;
  defaultApiPromise = null;
}

/**
 * E2E: stvarni SvelteKit API bez overridea.
 * Ne importaj `$app/navigation` izravno unutar `page.evaluate` — Vite virtualni
 * modul ostaje u app kodu; testovi ga dohvaćaju ovim helperom.
 */
export async function dohvatiZadaniNavigacijaApiZaTestove(): Promise<NavigacijaPartijeApi> {
  const m = await import('$app/navigation');
  return {
    goto: (url, opcije) =>
      m.goto(url, opcije?.replaceState ? { replaceState: true } : undefined),
    preloadCode: (pathname) => m.preloadCode(pathname),
  };
}

export function resetirajNavigacijuPartijeZaTestove(): void {
  aktivnaNavigacija = null;
  navigacijaSekvenca = 0;
  preloadStanju = 'idle';
  preloadPromise = null;
}

export function putanjaPartije(partijaId: string): string {
  return `/partija/${partijaId}`;
}

/** Stale-guard za async učitavanje chunkova/konfeta (generacijski token). */
export function smijePrimijenitiUcitavanje(generacija: number, aktivna: number): boolean {
  return generacija === aktivna;
}

/**
 * Smije li se primijeniti async rezultat odgođenog učitavanja za danu partiju.
 * Pokriva promjenu rute, zastarjeli snapshot i uzastopne izazove.
 */
export function smijePrimijenitiUcitavanjePartije(ulaz: {
  generacija: number;
  aktivnaGeneracija: number;
  ucitavanjePartijaId: string;
  rutaPartijaId: string | null | undefined;
  stanjePartijaId?: string | null;
}): boolean {
  if (!smijePrimijenitiUcitavanje(ulaz.generacija, ulaz.aktivnaGeneracija)) return false;
  if (!ulaz.rutaPartijaId || ulaz.rutaPartijaId !== ulaz.ucitavanjePartijaId) return false;
  if (ulaz.stanjePartijaId && ulaz.stanjePartijaId !== ulaz.ucitavanjePartijaId) return false;
  return true;
}

/**
 * Oslobodi dedupe nakon napuštanja stranice partije (uspješan boravak ili izlazak).
 * Omogućuje legitimni ponovni ulazak u isti ID.
 */
export function oslobodiNavigacijuPartije(partijaId?: string): void {
  if (!aktivnaNavigacija) return;
  if (partijaId && aktivnaNavigacija.partijaId !== partijaId) return;
  aktivnaNavigacija = null;
}

/** SvelteKit prekida goto s „navigation aborted” — nije klasični mrežni reject. */
export function jeOtkazNavigacije(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const poruka = err.message.toLowerCase();
  return poruka.includes('navigation aborted') || poruka.includes('navigation was aborted');
}

/**
 * #208: sinkrono poništi in-flight idiNaPartiju (npr. odustajanje iz reda).
 * Bump sekvence sprječava kasni `goto` nakon što je await započeo.
 * Ako je goto još u tijeku, javlja `onGreska('otkazano')` toj sekvenci
 * (otkaz bez Promise rejecta).
 */
export function otkaziAktivnuNavigacijuPartije(): void {
  const prethodna = aktivnaNavigacija;
  navigacijaSekvenca += 1;
  aktivnaNavigacija = null;
  if (prethodna?.stanje === 'u_tijeku' && prethodna.onGreska) {
    try {
      prethodna.onGreska('otkazano');
    } catch {
      /* ignore */
    }
  }
}

/**
 * Otkaži samo nedovršenu navigaciju za dani partijaId.
 * Ne dira `gotovo` niti tuđi ID (uspješan prijelaz / drugi pokušaj).
 */
export function otkaziAktivnuNavigacijuPartijeAko(partijaId?: string): boolean {
  if (!aktivnaNavigacija || aktivnaNavigacija.stanje !== 'u_tijeku') return false;
  if (partijaId && aktivnaNavigacija.partijaId !== partijaId) return false;
  otkaziAktivnuNavigacijuPartije();
  return true;
}

/** Samo za testove / dijagnostiku. */
export function dohvatiAktivnuNavigacijuPartijeZaTestove(): AktivnaNavigacija | null {
  return aktivnaNavigacija ? { ...aktivnaNavigacija } : null;
}

export function dohvatiPreloadStanjuZaTestove(): PreloadStanju {
  return preloadStanju;
}

/**
 * Rani preload JS chunkova rute `/partija/[id]` bez stvarnog ID-a.
 * Dedupe po kodu rute; nakon faila dopušta retry. Nikad ne baca / ne blokira.
 */
export function preloadKodaRutePartije(): void {
  if (preloadStanju === 'u_tijeku' || preloadStanju === 'ok') return;

  preloadStanju = 'u_tijeku';
  preloadPromise = (async () => {
    try {
      const api = await dohvatiApi();
      await api.preloadCode(PUTANJA_KODA_PARTIJE);
      preloadStanju = 'ok';
      if (dijagnostikaAktivna()) {
        try {
          zabiljeziKlijentskoOdbrojavanje({
            dogadaj: 'preload',
            putanja: PUTANJA_KODA_PARTIJE,
            detalj: 'ruta_preload_ok',
          });
        } catch {
          /* ignore */
        }
      }
    } catch {
      preloadStanju = 'fail';
      if (dijagnostikaAktivna()) {
        try {
          zabiljeziKlijentskoOdbrojavanje({
            dogadaj: 'preload',
            putanja: PUTANJA_KODA_PARTIJE,
            detalj: 'ruta_preload_fail',
          });
        } catch {
          /* ignore */
        }
      }
    } finally {
      preloadPromise = null;
    }
  })();
  void preloadPromise;
}

/**
 * Kompatibilni alias: ID nije potreban za preload koda — delegira na wildcard rutu.
 */
export function preloadRutePartije(partijaId?: string): void {
  void partijaId;
  preloadKodaRutePartije();
}

/**
 * Sinkrono zatraži navigaciju: sprječava paralelne/redundantne goto za isti ID,
 * ali dopušta drugi ID i ponovni ulazak nakon oslobodiNavigacijuPartije.
 * Reject / supersede → reset za taj pokušaj.
 */
export function idiNaPartiju(partijaId: string, opcije: IdiNaPartijuOpcije): void {
  if (!partijaId) return;

  // Isti ID već u tijeku ili uspješno zadržan do napuštanja stranice → no-op.
  // Ne pozivaj zastarjeli onGreska/onGotovo novog pozivatelja.
  if (aktivnaNavigacija?.partijaId === partijaId) return;

  const sekvenca = ++navigacijaSekvenca;
  const onGreska = opcije.onGreska;
  const onGotovo = opcije.onGotovo;
  aktivnaNavigacija = {
    partijaId,
    sekvenca,
    stanje: 'u_tijeku',
    ...(onGreska ? { onGreska } : {}),
    ...(onGotovo ? { onGotovo } : {}),
  };
  const putanja = putanjaPartije(partijaId);
  const izvor = opcije.izvor;
  const faza: FazaOdbrojavanja = opcije.faza ?? 'pocetak';
  const deadlineIso = opcije.deadlineIso;

  if (opcije.preload !== false) {
    preloadKodaRutePartije();
  }

  if (dijagnostikaAktivna()) {
    try {
      zabiljeziKlijentskoOdbrojavanje({
        dogadaj: 'goto_start',
        partijaId,
        faza,
        putanja,
        detalj: izvor,
        ...(deadlineIso ? { deadlineIso } : {}),
      });
    } catch {
      /* ignore */
    }
  }

  const replaceState = opcije.replaceState === true;

  void (async () => {
    try {
      // Yield — odustani može sinkrono otkazati u istom ticku nakon idiNaPartiju.
      await Promise.resolve();
      if (aktivnaNavigacija?.sekvenca !== sekvenca) return;
      const api = await dohvatiApi();
      // Otkazano tijekom dohvata API-ja — ne pokreći goto.
      if (aktivnaNavigacija?.sekvenca !== sekvenca) return;
      await api.goto(putanja, replaceState ? { replaceState: true } : undefined);
      // Prekinuto / zamijenjeno novijom navigacijom — ne diraj novo stanje ni callbacke.
      if (aktivnaNavigacija?.sekvenca !== sekvenca) return;
      aktivnaNavigacija = {
        partijaId,
        sekvenca,
        stanje: 'gotovo',
        ...(onGreska ? { onGreska } : {}),
        ...(onGotovo ? { onGotovo } : {}),
      };
      if (dijagnostikaAktivna()) {
        try {
          zabiljeziKlijentskoOdbrojavanje({
            dogadaj: 'goto_end',
            partijaId,
            faza,
            putanja,
            detalj: izvor,
            ...(deadlineIso ? { deadlineIso } : {}),
          });
        } catch {
          /* ignore */
        }
      }
      try {
        onGotovo?.();
      } catch {
        /* ignore */
      }
    } catch (err) {
      if (aktivnaNavigacija?.sekvenca !== sekvenca) return;
      aktivnaNavigacija = null;
      const razlog: RazlogGreskeNavigacijePartije = jeOtkazNavigacije(err) ? 'otkazano' : 'reject';
      try {
        onGreska?.(razlog);
      } catch {
        /* ignore */
      }
    }
  })();
}
