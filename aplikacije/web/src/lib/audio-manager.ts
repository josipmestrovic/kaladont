import { writable } from 'svelte/store';
import {
  konfigurirajAudioWeb,
  otkaziOdbrojavanjeTickove,
  osvjeziMasterGain,
  osvjeziRasporedeNakonPomakaSata,
  pustiWebAudioImmediate,
  resumeAudioContext,
  WEB_AUDIO_DOGADAJI,
  webAudioDostupan,
  zagrijWebAudioBuffere,
  zaustaviSveWebAudioSourcee,
  zakaziOdbrojavanjeTickove,
  type WebAudioDogadaj,
} from './audio-web-kontekst.js';
import {
  dijagnostikaAktivna,
  dohvatiKontekstAudioOdbrojavanja,
  zabiljeziKlijentskoOdbrojavanje,
} from './dijagnostika-odbrojavanja.js';
import {
  dohvatiPomakSataMs,
  osigurajSidroSesije,
  pretplatiNaPromjenuPomakaSata,
  procijenjenoServerSadaMs,
} from './klijentski-sat.js';
import { klasificirajKasnenjeTicka } from './odbrojavanje-prikaz.js';

export type AudioDogadaj =
  | 'ulazak-u-sobu'
  | 'izlazak-iz-sobe'
  | 'odbrojavanje-single-count-sound'
  | 'pocetak-partije'
  | 'potez-prihvacen'
  | 'dostignuce-otkljucano'
  | 'potez-odbijen-1'
  | 'potez-odbijen-2'
  | 'potez-odbijen-3'
  | 'tvoj-red'
  | 'promjena-reda'
  | 'eliminacija'
  | 'aplauz-kaladont'
  | 'partija-kraj'
  | 'pred-istek-vremena'
  | 'klik-misa'
  | 'hover-efekt'
  | 'chat-poruka';

const KLJUC_POSTAVKI = 'kaladont_audio_postavke_v1';
const ZVUKOVI: Record<AudioDogadaj, string> = {
  'ulazak-u-sobu': '/zvukovi/ulazak-u-sobu.mp3',
  'izlazak-iz-sobe': '/zvukovi/izlazak-iz-sobe.mp3',
  'odbrojavanje-single-count-sound': '/zvukovi/odbrojavanje-single-count-sound.mp3',
  'pocetak-partije': '/zvukovi/pocetak-partije.mp3',
  'potez-prihvacen': '/zvukovi/potez-prihvacen.mp3',
  'dostignuce-otkljucano': '/zvukovi/potez-prihvacen.mp3',
  'potez-odbijen-1': '/zvukovi/potez-odbijen-1.mp3',
  'potez-odbijen-2': '/zvukovi/potez-odbijen-2.mp3',
  'potez-odbijen-3': '/zvukovi/potez-odbijen-3.mp3',
  'tvoj-red': '/zvukovi/tvoj-red.mp3',
  'promjena-reda': '/zvukovi/promjena-reda.mp3',
  eliminacija: '/zvukovi/eliminacija.mp3',
  'aplauz-kaladont': '/zvukovi/applause-cheering.mp3',
  'partija-kraj': '/zvukovi/partija-kraj.mp3',
  'pred-istek-vremena': '/zvukovi/pred-istek-vremena.mp3',
  'klik-misa': '/zvukovi/klik-misa.mp3',
  'hover-efekt': '/zvukovi/hover-efekt.mp3',
  'chat-poruka': '/zvukovi/chat-poruka.mp3',
};

const UI_ZVUKOVI: AudioDogadaj[] = ['klik-misa', 'hover-efekt'];

/** Kritični HTML SFX — warm do canplaythrough (bez Web Audio četvorke). */
const KRITICNI_WARM_ZVUKOVI: ReadonlySet<AudioDogadaj> = new Set([
  'ulazak-u-sobu',
  'tvoj-red',
  'promjena-reda',
  'potez-prihvacen',
  'klik-misa',
  'hover-efekt',
]);

/** HTML warm — bez 4 Web Audio događaja (izbjegni dvostruki fetch istih MP3). */
const GAMEPLAY_ZVUKOVI: AudioDogadaj[] = [
  'ulazak-u-sobu',
  'izlazak-iz-sobe',
  'potez-prihvacen',
  'potez-odbijen-1',
  'potez-odbijen-2',
  'potez-odbijen-3',
  'tvoj-red',
  'promjena-reda',
  'eliminacija',
  'chat-poruka',
];

/** Teži SFX kraja — warm tek približavanjem / na kraj partije. */
const KRAJ_ZVUKOVI: AudioDogadaj[] = ['aplauz-kaladont'];
let krajZvukoviPokrenuti = false;

const WEB_AUDIO_URLOVI: Record<WebAudioDogadaj, string> = {
  'odbrojavanje-single-count-sound': ZVUKOVI['odbrojavanje-single-count-sound'],
  'pocetak-partije': ZVUKOVI['pocetak-partije'],
  'pred-istek-vremena': ZVUKOVI['pred-istek-vremena'],
  'partija-kraj': ZVUKOVI['partija-kraj'],
};

/**
 * webZahtjevGeneracija: invalidira prethodne immediate WA zahtjeve (i njihov HTML fallback).
 * Obíčni HTML SFX koriste per-element playGeneracija — globalni HTML gen ne smije ih gasiti.
 */
let webZahtjevGeneracija = 0;
let webAudioKonfiguriran = false;
let pretplataPomaka: (() => void) | null = null;

/** Samo za unit testove — resetira WA latch, generacije i postavke. */
export function resetirajAudioManagerWaLatchZaTestove(): void {
  webAudioKonfiguriran = false;
  webZahtjevGeneracija = 0;
  pretplataPomaka?.();
  pretplataPomaka = null;
  gameplayZvukoviPokrenuti = false;
  krajZvukoviPokrenuti = false;
  audioUnlockOdraden = false;
  aktiviran = false;
  postavke = { ...zadanePostavke };
  audioPostavke.set({ ...postavke });
}

interface AudioPostavke {
  volumen: number;
  utišano: boolean;
}

// UI feedback (klik/hover) je najucestaliji i najlakse zamara - stisan na 30% (-70%);
// eliminacija i dugi aplauz su tiši da ne preglase tvoj-red / promjena-reda.
const POJACANJE_PO_DOGADAJU: Record<AudioDogadaj, number> = {
  'ulazak-u-sobu': 0.6,
  'izlazak-iz-sobe': 0.6,
  'odbrojavanje-single-count-sound': 0.6,
  'pocetak-partije': 0.6,
  'potez-prihvacen': 0.6,
  'dostignuce-otkljucano': 0.6,
  'potez-odbijen-1': 0.6,
  'potez-odbijen-2': 0.6,
  'potez-odbijen-3': 0.6,
  'tvoj-red': 0.85,
  'promjena-reda': 0.6,
  eliminacija: 0.3,
  'aplauz-kaladont': 0.25,
  'partija-kraj': 0.6,
  'pred-istek-vremena': 0.6,
  'klik-misa': 0.3,
  'hover-efekt': 0.3,
  // Chat bubble — tih, suptilan pop (niži od UI klika).
  'chat-poruka': 0.22,
};

const zadanePostavke: AudioPostavke = { volumen: 0.65, utišano: false };
export const audioPostavke = writable<AudioPostavke>(zadanePostavke);

let aktiviran = false;
let postavke: AudioPostavke = zadanePostavke;
const cache = new Map<AudioDogadaj, HTMLAudioElement>();
/** Trenutno svirajući cached elementi — gasi se pri izlasku iz partije. */
const aktivniZvukovi = new Set<HTMLAudioElement>();
let uiZvukoviPokrenuti = false;
let gameplayZvukoviPokrenuti = false;
let audioUnlockOdraden = false;

function ucitajPostavke(): AudioPostavke {
  if (typeof localStorage === 'undefined') return zadanePostavke;
  try {
    const spremljeno = JSON.parse(localStorage.getItem(KLJUC_POSTAVKI) ?? 'null') as Partial<AudioPostavke> | null;
    return {
      volumen: typeof spremljeno?.volumen === 'number' ? Math.min(1, Math.max(0, spremljeno.volumen)) : 0.65,
      utišano: spremljeno?.utišano === true,
    };
  } catch {
    return zadanePostavke;
  }
}

function spremiPostavke(): void {
  if (typeof localStorage !== 'undefined') localStorage.setItem(KLJUC_POSTAVKI, JSON.stringify(postavke));
  audioPostavke.set({ ...postavke });
}

export function inicijalizirajAudio(): void {
  if (typeof window === 'undefined') return;
  postavke = ucitajPostavke();
  audioPostavke.set({ ...postavke });
}

function pustiHtmlFallback(dogadaj: WebAudioDogadaj, stale: () => boolean): void {
  if (!stale()) return;
  if (!aktiviran || postavke.utišano || postavke.volumen <= 0) return;
  // Ne bumpati zasebnu HTML generaciju — stale iz WA/ticka; per-element playGeneracija čuva nepovezane SFX.
  pustiAudioHtml(dogadaj, stale);
}

function osigurajWebAudioKonfiguraciju(): void {
  // U node/vitest window može nedostajati — i dalje dopusti testni createContext override.
  if (typeof window === 'undefined' && webAudioKonfiguriran) return;
  if (webAudioKonfiguriran) return;
  webAudioKonfiguriran = true;
  konfigurirajAudioWeb({
    urlovi: WEB_AUDIO_URLOVI,
    hooks: {
      smijeSvirati: () => aktiviran && !postavke.utišano && postavke.volumen > 0,
      // Relativno pojačanje efekta; korisnički volumen/mute ide na master Gain.
      pojacanjeZa: (dogadaj) => POJACANJE_PO_DOGADAJU[dogadaj],
      htmlFallback: pustiHtmlFallback,
    },
  });
  if (typeof window !== 'undefined' && !pretplataPomaka) {
    pretplataPomaka = pretplatiNaPromjenuPomakaSata(({ noviPomakMs }) => {
      osvjeziRasporedeNakonPomakaSata(noviPomakMs);
    });
  }
}

function odkljucajAudioPipeline(): void {
  if (audioUnlockOdraden || typeof window === 'undefined') return;
  audioUnlockOdraden = true;
  osigurajWebAudioKonfiguraciju();
  try {
    // Odvojeni element — ne diraj cached klik-misa (pointerdown + click bi se preklapali).
    const unlock = new Audio(ZVUKOVI['klik-misa']);
    unlock.preload = 'auto';
    unlock.muted = true;
    unlock.volume = 0;
    const ocisti = () => {
      try {
        unlock.pause();
      } catch {
        // Unlock ne smije bacati.
      }
    };
    void unlock.play().then(ocisti).catch(ocisti);
  } catch {
    // Unlock ne smije bacati.
  }
  void resumeAudioContext();
}

export function aktivirajAudio(): void {
  aktiviran = true;
  odkljucajAudioPipeline();
  sinkronizirajGain();
}

/** Zakazi 3→2→1 (i ostale prijelazne tickove) preko Web Audio; vizual ostaje na pollu. */
export function zakaziZvukoveOdbrojavanja(ulaz: {
  partijaId: string;
  faza: string;
  deadlineKljuc: string;
  deadlineMs: number;
  maxSek: number;
  koristiPomakSata?: boolean;
}): void {
  osigurajWebAudioKonfiguraciju();
  zakaziOdbrojavanjeTickove(ulaz);
}

export function otkaziZvukoveOdbrojavanja(ulaz?: {
  partijaId?: string;
  faza?: string;
  deadlineKljuc?: string;
}): void {
  otkaziOdbrojavanjeTickove(ulaz);
}

function ucitajZvuk(dogadaj: AudioDogadaj): HTMLAudioElement {
  let zvuk = cache.get(dogadaj);
  if (!zvuk) {
    zvuk = new Audio(ZVUKOVI[dogadaj]);
    zvuk.preload = 'auto';
    cache.set(dogadaj, zvuk);
  }
  return zvuk;
}

function cekajCanPlayThrough(zvuk: HTMLAudioElement): void {
  if (zvuk.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) return;
  const naGotovo = () => {
    zvuk.removeEventListener('canplaythrough', naGotovo);
    zvuk.removeEventListener('error', naGotovo);
  };
  zvuk.addEventListener('canplaythrough', naGotovo, { once: true });
  zvuk.addEventListener('error', naGotovo, { once: true });
  try {
    zvuk.load();
  } catch {
    naGotovo();
  }
}

/** Zagrije cache; kritični SFX dodatno do canplaythrough (ne blokira UI). */
function zagrijZvukove(dogadaji: readonly AudioDogadaj[]): void {
  if (typeof window === 'undefined') return;
  for (const dogadaj of dogadaji) {
    try {
      const zvuk = ucitajZvuk(dogadaj);
      if (KRITICNI_WARM_ZVUKOVI.has(dogadaj)) cekajCanPlayThrough(zvuk);
    } catch {
      // Warm-up ne smije bacati.
    }
  }
}

function pokreniUPozadini(posao: () => void): void {
  if (typeof window === 'undefined') return;
  const ric = window.requestIdleCallback?.bind(window);
  if (ric) ric(() => posao(), { timeout: 2_000 });
  else window.setTimeout(posao, 0);
}

/** Fire-and-forget warm-up — klik/hover (idle OK). */
export function preucitajUiZvukove(): void {
  if (uiZvukoviPokrenuti) return;
  uiZvukoviPokrenuti = true;
  pokreniUPozadini(() => zagrijZvukove(UI_ZVUKOVI));
}

/**
 * Zagrij gameplay SFX odmah (bez idle) — zove se iz user gest-a / ulaska u red.
 * Ne await-a canplaythrough; fetch kreće u istom ticku.
 * Web Audio četvorka: prioritet decode (odbrojavanje prvo), bez paralelnog HTML warma istih MP3.
 */
export function zagrijGameplayZvukove(): void {
  if (gameplayZvukoviPokrenuti) return;
  gameplayZvukoviPokrenuti = true;
  osigurajWebAudioKonfiguraciju();
  zagrijWebAudioBuffere();
  zagrijZvukove(GAMEPLAY_ZVUKOVI);
  // Kraj SFX idle nakon gameplay warm-a — spremni prije aplauza, ne u kritičnom pathu ulaska.
  pokreniUPozadini(() => zagrijKrajZvukove());
}

/** Warm aplauza / kraja partije — zove se iz gameplay warm-a (idle) i kao rezervni na kraj. */
export function zagrijKrajZvukove(): void {
  if (krajZvukoviPokrenuti) return;
  krajZvukoviPokrenuti = true;
  osigurajWebAudioKonfiguraciju();
  zagrijWebAudioBuffere();
  zagrijZvukove(KRAJ_ZVUKOVI);
}

const TIMEOUT_PLAY_RETRY_MS = 1_500;
const STALE_WATCH_MS = 50;

function sadaZaAudioStaleMs(): number {
  try {
    const sidro = osigurajSidroSesije();
    return procijenjenoServerSadaMs({
      sadaMonotonicMs: performance.now(),
      bazaMonotonicMs: sidro.bazaMonotonicMs,
      bazaWallMs: sidro.bazaWallMs,
      pomakSataMs: dohvatiPomakSataMs(),
    });
  } catch {
    return Date.now();
  }
}

/** Vremenska valjanost ticka (poll / HTML fallback) — propusteno nakon 150 ms. */
function vremenskaValjanostOdbrojavanja(deadlineIso: string, sekunda: number): () => boolean {
  const deadlineMs = Date.parse(deadlineIso);
  if (!Number.isFinite(deadlineMs)) return () => true;
  return () => {
    const delay = deadlineMs - sekunda * 1000 - sadaZaAudioStaleMs();
    return klasificirajKasnenjeTicka(delay) !== 'propusteno';
  };
}
/** Generacija po elementu — stari play().catch ne smije load()-ati preko novijeg pustiAudio. */
const playGeneracija = new WeakMap<HTMLAudioElement, number>();
/** Skini ended/error/canplay + retry timer prije novog playa na istom čvoru. */
const ocistiPokusajPoZvuku = new WeakMap<HTMLAudioElement, () => void>();

function pustiAudioHtml(dogadaj: AudioDogadaj, josValjan?: () => boolean): void {
  if (typeof window === 'undefined' || !aktiviran || postavke.utišano || postavke.volumen <= 0) return;
  if (josValjan && !josValjan()) return;
  try {
    // Reuse istog elementa — cloneNode na mobitelu gubi buffer i čeka canplay po nekoliko sekundi.
    const zvuk = ucitajZvuk(dogadaj);
    ocistiPokusajPoZvuku.get(zvuk)?.();
    const generacija = (playGeneracija.get(zvuk) ?? 0) + 1;
    playGeneracija.set(zvuk, generacija);

    zvuk.volume = postavke.volumen * POJACANJE_PO_DOGADAJU[dogadaj];
    try {
      zvuk.pause();
    } catch {
      // pause na neučitanom elementu može baciti u nekim browserima.
    }
    try {
      zvuk.currentTime = 0;
    } catch {
      // currentTime prije loada — ignoriši.
    }

    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let staleWatch: ReturnType<typeof setInterval> | null = null;
    let naCanPlay: (() => void) | null = null;
    let naPlaying: (() => void) | null = null;
    let audiblyStarted = false;
    const mjeriOdbrojavanje = dogadaj === 'odbrojavanje-single-count-sound' && dijagnostikaAktivna();
    const tRequest = mjeriOdbrojavanje ? performance.now() : 0;
    const audioCtx = mjeriOdbrojavanje ? dohvatiKontekstAudioOdbrojavanja() : null;
    const metaAudio = () => ({
      partijaId: audioCtx?.partijaId,
      faza: audioCtx?.faza,
      deadlineIso: audioCtx?.deadlineIso,
      broj: audioCtx?.broj,
      readyState: zvuk.readyState,
    });
    if (mjeriOdbrojavanje) {
      try {
        zabiljeziKlijentskoOdbrojavanje({
          dogadaj: 'audio_request',
          ...metaAudio(),
          detalj: dogadaj,
        });
      } catch {
        /* ignore */
      }
    }
    const josAktivan = () =>
      playGeneracija.get(zvuk) === generacija &&
      aktivniZvukovi.has(zvuk) &&
      (!josValjan || josValjan());
    const skiniSlusatelje = () => {
      if (retryTimer !== null) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      if (staleWatch !== null) {
        clearInterval(staleWatch);
        staleWatch = null;
      }
      if (naCanPlay) {
        zvuk.removeEventListener('canplay', naCanPlay);
        naCanPlay = null;
      }
      if (naPlaying) {
        zvuk.removeEventListener('playing', naPlaying);
        naPlaying = null;
      }
      zvuk.removeEventListener('ended', ocisti);
      zvuk.removeEventListener('error', naGresku);
      if (ocistiPokusajPoZvuku.get(zvuk) === skiniSlusatelje) ocistiPokusajPoZvuku.delete(zvuk);
    };
    const ocisti = () => {
      skiniSlusatelje();
      if (playGeneracija.get(zvuk) === generacija) aktivniZvukovi.delete(zvuk);
    };
    const otkaziNepokrenuto = () => {
      if (audiblyStarted) return;
      if (playGeneracija.get(zvuk) !== generacija) return;
      try {
        zvuk.pause();
        zvuk.currentTime = 0;
      } catch {
        /* ignore */
      }
      ocisti();
    };
    const naGresku = () => {
      if (playGeneracija.get(zvuk) === generacija) cache.delete(dogadaj);
      ocisti();
    };
    naPlaying = () => {
      if (playGeneracija.get(zvuk) !== generacija) return;
      audiblyStarted = true;
      if (!mjeriOdbrojavanje || !josAktivan()) return;
      try {
        zabiljeziKlijentskoOdbrojavanje({
          dogadaj: 'audio_playing',
          ...metaAudio(),
          durationMs: Math.round(performance.now() - tRequest),
          detalj: dogadaj,
        });
      } catch {
        /* ignore */
      }
    };
    zvuk.addEventListener('playing', naPlaying);
    zvuk.addEventListener('ended', ocisti);
    zvuk.addEventListener('error', naGresku);
    ocistiPokusajPoZvuku.set(zvuk, skiniSlusatelje);
    aktivniZvukovi.add(zvuk);

    // Dok play promise / canplay visi — otkaži nepokrenuto čim vremenska valjanost istekne.
    if (josValjan) {
      staleWatch = globalThis.setInterval(() => {
        if (playGeneracija.get(zvuk) !== generacija) {
          if (staleWatch !== null) {
            clearInterval(staleWatch);
            staleWatch = null;
          }
          return;
        }
        if (!josAktivan()) otkaziNepokrenuto();
      }, STALE_WATCH_MS);
    }

    const pokreni = () => {
      if (!josAktivan()) {
        otkaziNepokrenuto();
        return;
      }
      void zvuk
        .play()
        .then(() => {
          if (playGeneracija.get(zvuk) !== generacija) return;
          // play() prihvaćen — ne pauziraj zbog isteka valjanosti (clip ticka prije `playing`).
          audiblyStarted = true;
          if (!mjeriOdbrojavanje) return;
          try {
            zabiljeziKlijentskoOdbrojavanje({
              dogadaj: 'audio_play_promise',
              ...metaAudio(),
              durationMs: Math.round(performance.now() - tRequest),
              detalj: dogadaj,
            });
          } catch {
            /* ignore */
          }
        })
        .catch(() => {
        // pause()/novi pustiAudio odbija stari play — ne load() jer to abortira noviji play.
        if (!josAktivan()) {
          otkaziNepokrenuto();
          return;
        }
        if (zvuk.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          ocisti();
          return;
        }
        if (mjeriOdbrojavanje) {
          try {
            zabiljeziKlijentskoOdbrojavanje({
              dogadaj: 'audio_retry',
              ...metaAudio(),
              durationMs: Math.round(performance.now() - tRequest),
              detalj: dogadaj,
            });
          } catch {
            /* ignore */
          }
        }
        // Buffer još nije spreman — jedan load + canplay retry s timeoutom.
        naCanPlay = () => {
          if (retryTimer !== null) {
            clearTimeout(retryTimer);
            retryTimer = null;
          }
          naCanPlay = null;
          if (!josAktivan()) {
            otkaziNepokrenuto();
            return;
          }
          void zvuk
            .play()
            .then(() => {
              if (!josAktivan()) {
                otkaziNepokrenuto();
                return;
              }
              if (!mjeriOdbrojavanje) return;
              try {
                zabiljeziKlijentskoOdbrojavanje({
                  dogadaj: 'audio_play_promise',
                  ...metaAudio(),
                  durationMs: Math.round(performance.now() - tRequest),
                  detalj: `${dogadaj}:retry`,
                });
              } catch {
                /* ignore */
              }
            })
            .catch(() => {
              if (josAktivan()) ocisti();
              else otkaziNepokrenuto();
            });
        };
        zvuk.addEventListener('canplay', naCanPlay, { once: true });
        try {
          zvuk.load();
        } catch {
          ocisti();
          return;
        }
        retryTimer = setTimeout(() => {
          retryTimer = null;
          if (naCanPlay) {
            zvuk.removeEventListener('canplay', naCanPlay);
            naCanPlay = null;
          }
          if (josAktivan()) ocisti();
          else otkaziNepokrenuto();
        }, TIMEOUT_PLAY_RETRY_MS);
      });
    };

    // Optimistic play — ne čekaj canplay zauvijek (iOS/Chrome ponekad ga ne emitira nakon seek/load).
    pokreni();
  } catch {
    // Audio nikad ne smije prekinuti Socket.IO/state obradu poteza.
  }
}

export type PustiAudioOpcije = {
  /** Ponovna provjera nakon decode/resume — npr. turnToken / faza. */
  stale?: () => boolean;
  partijaId?: string;
  faza?: string;
  deadlineIso?: string;
  broj?: number | null;
};

export function pustiAudio(dogadaj: AudioDogadaj, opcije?: PustiAudioOpcije): void {
  if (typeof window === 'undefined' || !aktiviran || postavke.utišano || postavke.volumen <= 0) {
    return;
  }
  const deadlineIso = opcije?.deadlineIso;
  const broj = opcije?.broj;
  const vremenskiStale =
    dogadaj === 'odbrojavanje-single-count-sound' &&
    typeof deadlineIso === 'string' &&
    typeof broj === 'number' &&
    broj >= 1
      ? vremenskaValjanostOdbrojavanja(deadlineIso, broj)
      : null;
  const spojeniStale = () =>
    (!opcije?.stale || opcije.stale()) && (!vremenskiStale || vremenskiStale());
  if (WEB_AUDIO_DOGADAJI.has(dogadaj) && webAudioDostupan()) {
    osigurajWebAudioKonfiguraciju();
    const audioCtx = dohvatiKontekstAudioOdbrojavanja();
    const webDogadaj = dogadaj as WebAudioDogadaj;
    const webGen = ++webZahtjevGeneracija;
    void pustiWebAudioImmediate(webDogadaj, {
      partijaId: opcije?.partijaId ?? audioCtx?.partijaId,
      faza: opcije?.faza ?? audioCtx?.faza,
      deadlineIso: deadlineIso ?? audioCtx?.deadlineIso,
      broj: broj ?? audioCtx?.broj,
      stale: () =>
        webZahtjevGeneracija === webGen &&
        aktiviran &&
        !postavke.utišano &&
        spojeniStale(),
    });
    return;
  }
  if (!spojeniStale()) return;
  // Per-element playGeneracija invalidira prethodni play istog asseta; ne diraj WA/tick fallbacke.
  pustiAudioHtml(dogadaj, spojeniStale);
}

/** Prekida sve trenutno svirajuće SFX (npr. izlazak iz partije). */
export function zaustaviSveZvukove(): void {
  webZahtjevGeneracija += 1;
  zaustaviSveWebAudioSourcee();
  const izAktivnih = [...aktivniZvukovi];
  aktivniZvukovi.clear();
  const kandidati = new Set<HTMLAudioElement>([...izAktivnih, ...cache.values()]);
  for (const zvuk of kandidati) {
    ocistiPokusajPoZvuku.get(zvuk)?.();
    playGeneracija.set(zvuk, (playGeneracija.get(zvuk) ?? 0) + 1);
    try {
      zvuk.pause();
      zvuk.currentTime = 0;
    } catch {
      // Čišćenje audia ne smije ometati navigaciju.
    }
  }
}

function sinkronizirajGain(): void {
  osigurajWebAudioKonfiguraciju();
  osvjeziMasterGain(postavke.utišano, postavke.volumen);
}

export function postaviVolumen(volumen: number): void {
  postavke = { ...postavke, volumen: Math.min(1, Math.max(0, volumen)) };
  spremiPostavke();
  sinkronizirajGain();
}

export function postaviUtišano(utišano: boolean): void {
  postavke = { ...postavke, utišano };
  spremiPostavke();
  sinkronizirajGain();
}

/** Pomak slidera dok je zvuk utišan mora ga i odmutirati - jedan store-update umjesto dva. */
export function postaviGlasnocu(volumen: number): void {
  postavke = { ...postavke, volumen: Math.min(1, Math.max(0, volumen)), utišano: false };
  spremiPostavke();
  sinkronizirajGain();
}

export function dohvatiAudioPostavke(): AudioPostavke {
  return { ...postavke };
}

let globalniUiZvukoviInicijalizirani = false;
let zadnjiHoveraniGumb: Element | null = null;
const KLIKABILNI_SELEKTOR = 'button:not(:disabled), a[href], [data-ui-klikabilno]';

export function inicijalizirajGlobalneUiZvukove(): void {
  if (typeof document === 'undefined' || globalniUiZvukoviInicijalizirani) return;
  globalniUiZvukoviInicijalizirani = true;

  // Prva prava korisnicka interakcija bilo gdje u appu naoruzava zvuk (aktiviran flag resetira se na svaki refresh).
  document.addEventListener('pointerdown', aktivirajAudio, { capture: true, passive: true });
  document.addEventListener('keydown', aktivirajAudio, { capture: true, passive: true });

  document.addEventListener(
    'click',
    (event) => {
      if ((event.target as Element | null)?.closest(KLIKABILNI_SELEKTOR)) pustiAudio('klik-misa');
    },
    true,
  );

  document.addEventListener(
    'mouseover',
    (event) => {
      const gumb = (event.target as Element | null)?.closest(KLIKABILNI_SELEKTOR) ?? null;
      if (gumb && gumb !== zadnjiHoveraniGumb) {
        zadnjiHoveraniGumb = gumb;
        pustiAudio('hover-efekt');
      }
    },
    true,
  );

  document.addEventListener(
    'mouseout',
    (event) => {
      const napusteniGumb = (event.target as Element | null)?.closest(KLIKABILNI_SELEKTOR) ?? null;
      const ulazi = (event as MouseEvent).relatedTarget as Element | null;
      if (napusteniGumb && napusteniGumb === zadnjiHoveraniGumb && !napusteniGumb.contains(ulazi)) {
        zadnjiHoveraniGumb = null;
      }
    },
    true,
  );
}
