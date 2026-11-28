/**
 * Klijentska dijagnostika prijelaznih odbrojavanja (#177).
 * Opt-in na staging/dev; produkcija uvijek no-op. Bez PII.
 *
 * Konzola (kad je okruženje dopušteno):
 *   __kaladontDijagnostika.ukljuci()
 *   __kaladontDijagnostika.iskljuci()
 *   __kaladontDijagnostika.izvezi()
 *   __kaladontDijagnostika.status()
 */
import {
  MAX_CEKANJE_SPREMNOSTI_POCETKA_MS,
  ODGODA_POCETKA_PARTIJE_MS,
  ODGODA_PRIKAZA_REZULTATA_IZAZOV_MS,
  ODGODA_PRIKAZA_REZULTATA_MS,
  ODGODA_PRIKAZA_REZULTATA_TRENING_MS,
  TRAJANJE_IZBORA_SUSTAVA_MS,
} from 'zajednicko';

export type FazaOdbrojavanja = 'pocetak' | 'medurunda' | 'rezultati' | 'nepoznato';

export type KlijentskiDogadajOdbrojavanja =
  | 'receive_pocetak'
  | 'receive_runda'
  | 'goto_start'
  | 'goto_end'
  | 'route_mount'
  | 'countdown_mount'
  | 'client_ready'
  | 'tick'
  | 'paint'
  | 'longtask'
  | 'audio_request'
  /** play() Promise resolved — nije dokaz zvučnog izlaza. */
  | 'audio_play_promise'
  /** HTMLMediaElement 'playing' — stvarni početak reprodukcije. */
  | 'audio_playing'
  | 'audio_retry'
  /** Web Audio: zakazivanje (planirano, ne audible). */
  | 'audio_schedule'
  /** Web Audio: pozvan source.start(when) — planirani start, ne fizički izlaz. */
  | 'audio_source_start'
  | 'audio_cancel'
  | 'audio_source_ended'
  | 'audio_fallback'
  | 'audio_stale_skip'
  | 'visibility'
  | 'preload'
  | 'rtt_pomak'
  | 'session';

export type OkruzenjeDijagnostike = 'development' | 'test' | 'staging' | 'production' | string;

export type KontekstAudioOdbrojavanja = {
  partijaId?: string;
  faza?: FazaOdbrojavanja;
  deadlineIso?: string;
  broj?: number | null;
};

export type ZapisDijagnostike = {
  tWallMs: number;
  tPerfMs: number;
  dogadaj: KlijentskiDogadajOdbrojavanja;
  sesijaId: string;
  okruzenje: string;
  partijaId?: string;
  faza?: FazaOdbrojavanja;
  deadlineIso?: string;
  traceId?: string;
  putanja?: string;
  broj?: number | null;
  preostaloMsDateNow?: number;
  preostaloMsPomakSata?: number;
  pomakSataMs?: number;
  rttMs?: number;
  readyState?: number;
  durationMs?: number;
  /** PerformanceEntry.startTime (longtask) — ne wall clock callbacka. */
  startTimeMs?: number;
  visibilityState?: string;
  detalj?: string;
  /** AudioContext.currentTime planiranog source.start — nije potvrda zvučnika. */
  planiraniCtxTime?: number;
  planiraniPreostaloMs?: number;
};

const KLJUC_LS = 'kaladont_dijagnostika_odbrojavanja';
const MAX_ZAPISA = 200;
const DOGADJAJI_KONZOLE: ReadonlySet<KlijentskiDogadajOdbrojavanja> = new Set([
  'session',
  'receive_pocetak',
  'receive_runda',
  'goto_start',
  'goto_end',
  'route_mount',
  'countdown_mount',
  'client_ready',
  'longtask',
  'audio_request',
  'audio_play_promise',
  'audio_playing',
  'audio_retry',
  'audio_schedule',
  'audio_source_start',
  'audio_cancel',
  'audio_source_ended',
  'audio_fallback',
  'audio_stale_skip',
  'visibility',
  'preload',
  'rtt_pomak',
]);

let okruzenje: OkruzenjeDijagnostike = 'production';
let optIn = false;
let sesijaId = '';
let ring: ZapisDijagnostike[] = [];
let longTaskObserver: PerformanceObserver | null = null;
let visibilitySlusa = false;
let apiIzlozen = false;
let kontekstAudio: KontekstAudioOdbrojavanja | null = null;

/** Statička inventura (dokumentacija) — usklađena sa shared konstantama (#177 Commit 4–5). */
export const INVENTURA_PRIJELAZNIH_ODBROJAVANJA = {
  pocetakPartijeMs: ODGODA_POCETKA_PARTIJE_MS,
  maxCekanjeSpremnostiPocetkaMs: MAX_CEKANJE_SPREMNOSTI_POCETKA_MS,
  medurundaIzborSustavaMs: TRAJANJE_IZBORA_SUSTAVA_MS,
  rezultatiJavnaPrivatnaMs: ODGODA_PRIKAZA_REZULTATA_MS,
  rezultatiTreningMs: ODGODA_PRIKAZA_REZULTATA_TRENING_MS,
  rezultatiIzazovMs: ODGODA_PRIKAZA_REZULTATA_IZAZOV_MS,
} as const;

export function okruzenjeDopustaDijagnostiku(v: OkruzenjeDijagnostike): boolean {
  return v === 'staging' || v === 'development';
}

export function traceIdOdbrojavanja(ulaz: {
  partijaId: string;
  faza: FazaOdbrojavanja;
  deadlineIso: string;
}): string {
  return `${ulaz.partijaId}|${ulaz.faza}|${ulaz.deadlineIso}`;
}

export function dijagnostikaAktivna(): boolean {
  return okruzenjeDopustaDijagnostiku(okruzenje) && optIn;
}

/** Kontekst za countdown SFX — postavi neposredno prije pustiAudio. */
export function postaviKontekstAudioOdbrojavanja(k: KontekstAudioOdbrojavanja | null): void {
  kontekstAudio = k;
}

export function dohvatiKontekstAudioOdbrojavanja(): KontekstAudioOdbrojavanja | null {
  return kontekstAudio;
}

function procitajOptInIzSpremnika(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const q = new URLSearchParams(window.location.search).get('dijagnostika');
    if (q === 'odbrojavanje' || q === '1' || q === 'true') {
      window.localStorage.setItem(KLJUC_LS, '1');
      return true;
    }
    if (q === '0' || q === 'off' || q === 'false') {
      window.localStorage.removeItem(KLJUC_LS);
      return false;
    }
    return window.localStorage.getItem(KLJUC_LS) === '1';
  } catch {
    return false;
  }
}

function osigurajSesiju(): void {
  if (sesijaId) return;
  sesijaId =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `s-${Date.now().toString(36)}`;
}

function pokreniLongTaskObserver(): void {
  if (longTaskObserver || typeof PerformanceObserver === 'undefined') return;
  try {
    longTaskObserver = new PerformanceObserver((lista) => {
      if (!dijagnostikaAktivna()) return;
      for (const unos of lista.getEntries()) {
        zabiljeziKlijentskoOdbrojavanje({
          dogadaj: 'longtask',
          startTimeMs: unos.startTime,
          durationMs: unos.duration,
          detalj: unos.name || 'longtask',
        });
      }
    });
    longTaskObserver.observe({ type: 'longtask', buffered: true } as PerformanceObserverInit);
  } catch {
    longTaskObserver = null;
  }
}

function zaustaviLongTaskObserver(): void {
  longTaskObserver?.disconnect();
  longTaskObserver = null;
}

function naVisibility(): void {
  if (!dijagnostikaAktivna() || typeof document === 'undefined') return;
  zabiljeziKlijentskoOdbrojavanje({
    dogadaj: 'visibility',
    visibilityState: document.visibilityState,
  });
}

function pokreniVisibility(): void {
  if (visibilitySlusa || typeof document === 'undefined') return;
  document.addEventListener('visibilitychange', naVisibility);
  visibilitySlusa = true;
}

function zaustaviVisibility(): void {
  if (!visibilitySlusa || typeof document === 'undefined') return;
  document.removeEventListener('visibilitychange', naVisibility);
  visibilitySlusa = false;
}

function osvjeziPomocneObservers(): void {
  if (dijagnostikaAktivna()) {
    pokreniLongTaskObserver();
    pokreniVisibility();
  } else {
    zaustaviLongTaskObserver();
    zaustaviVisibility();
  }
}

export type KaladontDijagnostikaApi = {
  ukljuci: () => string;
  iskljuci: () => string;
  izvezi: () => string;
  status: () => {
    aktivna: boolean;
    okruzenje: string;
    optIn: boolean;
    sesijaId: string;
    brojZapisa: number;
  };
  isprazni: () => void;
};

function izveziJson(): string {
  return JSON.stringify(
    {
      verzija: 1,
      izvor: 'klijent',
      izvezenoWallIso: new Date().toISOString(),
      sesijaId,
      okruzenje,
      optIn,
      aktivna: dijagnostikaAktivna(),
      inventura: INVENTURA_PRIJELAZNIH_ODBROJAVANJA,
      zapisi: ring,
    },
    null,
    2,
  );
}

function izloziApi(): void {
  if (apiIzlozen || typeof window === 'undefined') return;
  if (!okruzenjeDopustaDijagnostiku(okruzenje)) return;
  const api: KaladontDijagnostikaApi = {
    ukljuci: () => {
      try {
        window.localStorage.setItem(KLJUC_LS, '1');
      } catch {
        /* ignore */
      }
      optIn = true;
      osigurajSesiju();
      osvjeziPomocneObservers();
      zabiljeziKlijentskoOdbrojavanje({ dogadaj: 'session', detalj: 'ukljuci' });
      return 'dijagnostika odbrojavanja uključena';
    },
    iskljuci: () => {
      zabiljeziKlijentskoOdbrojavanje({ dogadaj: 'session', detalj: 'iskljuci' });
      try {
        window.localStorage.removeItem(KLJUC_LS);
      } catch {
        /* ignore */
      }
      optIn = false;
      osvjeziPomocneObservers();
      return 'dijagnostika odbrojavanja isključena';
    },
    izvezi: () => {
      const json = izveziJson();
      console.info('[odbrojavanje:izvoz]', json);
      return json;
    },
    status: () => ({
      aktivna: dijagnostikaAktivna(),
      okruzenje,
      optIn,
      sesijaId,
      brojZapisa: ring.length,
    }),
    isprazni: () => {
      ring = [];
    },
  };
  (window as unknown as { __kaladontDijagnostika?: KaladontDijagnostikaApi }).__kaladontDijagnostika =
    api;
  apiIzlozen = true;
}

/** Poziva se jednom iz root layouta s runtime `okruzenje` (ADR-012). */
export function inicijalizirajDijagnostikuOdbrojavanja(ulaz: {
  okruzenje: OkruzenjeDijagnostike;
}): void {
  okruzenje = ulaz.okruzenje;
  if (!okruzenjeDopustaDijagnostiku(okruzenje)) {
    optIn = false;
    zaustaviLongTaskObserver();
    zaustaviVisibility();
    return;
  }
  if (typeof window === 'undefined') return;
  optIn = procitajOptInIzSpremnika();
  osigurajSesiju();
  izloziApi();
  osvjeziPomocneObservers();
  if (optIn) {
    zabiljeziKlijentskoOdbrojavanje({
      dogadaj: 'session',
      detalj: 'init',
      putanja: window.location.pathname,
    });
  }
}

export function zabiljeziKlijentskoOdbrojavanje(
  ulaz: Omit<ZapisDijagnostike, 'tWallMs' | 'tPerfMs' | 'sesijaId' | 'okruzenje' | 'traceId'> & {
    partijaId?: string;
    faza?: FazaOdbrojavanja;
    deadlineIso?: string;
  },
): void {
  if (!dijagnostikaAktivna()) return;
  try {
    osigurajSesiju();
    const zapis: ZapisDijagnostike = {
      tWallMs: Date.now(),
      tPerfMs: typeof performance !== 'undefined' ? performance.now() : 0,
      sesijaId,
      okruzenje,
      dogadaj: ulaz.dogadaj,
      ...(ulaz.partijaId ? { partijaId: ulaz.partijaId } : {}),
      ...(ulaz.faza ? { faza: ulaz.faza } : {}),
      ...(ulaz.deadlineIso ? { deadlineIso: ulaz.deadlineIso } : {}),
      ...(ulaz.partijaId && ulaz.faza && ulaz.deadlineIso
        ? {
            traceId: traceIdOdbrojavanja({
              partijaId: ulaz.partijaId,
              faza: ulaz.faza,
              deadlineIso: ulaz.deadlineIso,
            }),
          }
        : {}),
      ...(ulaz.putanja ? { putanja: ulaz.putanja } : {}),
      ...(ulaz.broj !== undefined ? { broj: ulaz.broj } : {}),
      ...(ulaz.preostaloMsDateNow !== undefined
        ? { preostaloMsDateNow: ulaz.preostaloMsDateNow }
        : {}),
      ...(ulaz.preostaloMsPomakSata !== undefined
        ? { preostaloMsPomakSata: ulaz.preostaloMsPomakSata }
        : {}),
      ...(ulaz.pomakSataMs !== undefined ? { pomakSataMs: ulaz.pomakSataMs } : {}),
      ...(ulaz.rttMs !== undefined ? { rttMs: ulaz.rttMs } : {}),
      ...(ulaz.readyState !== undefined ? { readyState: ulaz.readyState } : {}),
      ...(ulaz.durationMs !== undefined ? { durationMs: ulaz.durationMs } : {}),
      ...(ulaz.startTimeMs !== undefined ? { startTimeMs: ulaz.startTimeMs } : {}),
      ...(ulaz.visibilityState ? { visibilityState: ulaz.visibilityState } : {}),
      ...(ulaz.detalj ? { detalj: ulaz.detalj } : {}),
      ...(ulaz.planiraniCtxTime !== undefined
        ? { planiraniCtxTime: ulaz.planiraniCtxTime }
        : {}),
      ...(ulaz.planiraniPreostaloMs !== undefined
        ? { planiraniPreostaloMs: ulaz.planiraniPreostaloMs }
        : {}),
    };
    ring.push(zapis);
    if (ring.length > MAX_ZAPISA) ring.splice(0, ring.length - MAX_ZAPISA);
    if (DOGADJAJI_KONZOLE.has(ulaz.dogadaj) || ulaz.dogadaj === 'tick') {
      if (ulaz.dogadaj === 'tick' && ulaz.detalj !== 'broj_promjena') return;
      console.info('[odbrojavanje]', JSON.stringify(zapis));
    }
  } catch {
    // Dijagnostika nikad ne smije prekinuti igru.
  }
}

/** rAF aproksimacija sljedećeg painta nakon promjene broja. */
export function zabiljeziPaintOdbrojavanja(ulaz: {
  partijaId?: string;
  faza?: FazaOdbrojavanja;
  deadlineIso?: string;
  broj: number | null;
}): void {
  if (!dijagnostikaAktivna() || typeof requestAnimationFrame === 'undefined') return;
  try {
    const t0 = performance.now();
    requestAnimationFrame(() => {
      zabiljeziKlijentskoOdbrojavanje({
        dogadaj: 'paint',
        partijaId: ulaz.partijaId,
        faza: ulaz.faza,
        deadlineIso: ulaz.deadlineIso,
        broj: ulaz.broj,
        durationMs: Math.round(performance.now() - t0),
      });
    });
  } catch {
    /* ignore */
  }
}

/** Test / izvoz bez window API-ja. */
export function dohvatiRingDijagnostike(): readonly ZapisDijagnostike[] {
  return ring;
}

export function resetirajDijagnostikuZaTestove(ulaz?: {
  okruzenje?: OkruzenjeDijagnostike;
  optIn?: boolean;
}): void {
  zaustaviLongTaskObserver();
  zaustaviVisibility();
  ring = [];
  sesijaId = '';
  apiIzlozen = false;
  kontekstAudio = null;
  okruzenje = ulaz?.okruzenje ?? 'production';
  optIn = ulaz?.optIn ?? false;
}
