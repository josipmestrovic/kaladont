/**
 * Web Audio jezgra za vremenski osjetljive SFX (#177 Commit 6).
 * Bez vlastitih mute/volume postavki — Gain upravlja audio-manager.
 */
import {
  dijagnostikaAktivna,
  type FazaOdbrojavanja,
  zabiljeziKlijentskoOdbrojavanje,
} from './dijagnostika-odbrojavanja.js';
import {
  dohvatiPomakSataMs,
  osigurajSidroSesije,
  procijenjenoServerSadaMs,
} from './klijentski-sat.js';
import {
  klasificirajKasnenjeTicka,
  kljucOdbrojavanjeTicka,
  oslobodiOdbrojavanjeTick,
  potvrdiOdbrojavanjeTick,
  rezervirajOdbrojavanjeTick,
  TOLERANCIJA_KASNJENJA_TICKA_MS,
} from './odbrojavanje-prikaz.js';

export type WebAudioDogadaj =
  | 'odbrojavanje-single-count-sound'
  | 'pocetak-partije'
  | 'pred-istek-vremena'
  | 'partija-kraj';

export const WEB_AUDIO_DOGADAJI: ReadonlySet<string> = new Set([
  'odbrojavanje-single-count-sound',
  'pocetak-partije',
  'pred-istek-vremena',
  'partija-kraj',
]);

/** |Δpomak| ispod ovoga ne re-schedulea (zanemarivi RTT). */
export const PRAG_RESCHEDULE_POMAKA_MS = 100;

export type AudioWebUrlovi = Record<WebAudioDogadaj, string>;

export type StaleProvjera = () => boolean;

type ZakazaniTick = {
  kljuc: string;
  partijaId: string;
  faza: string;
  deadlineKljuc: string;
  sekunda: number;
  deadlineMs: number;
  koristiPomakSata: boolean;
  generacija: number;
  source: AudioBufferSourceNode | null;
  planiraniCtxTime: number;
  /** boundary − sada u trenutku zakazivanja */
  planiraniDelayMs: number;
};

type AktivniRaspored = {
  id: string;
  partijaId: string;
  faza: string;
  deadlineKljuc: string;
  deadlineMs: number;
  maxSek: number;
  koristiPomakSata: boolean;
  generacija: number;
  tickovi: Map<string, ZakazaniTick>;
};

export type AudioWebHooks = {
  /** Je li audio aktiviran + nije mute + volumen > 0 */
  smijeSvirati: () => boolean;
  /** Pojačanje 0…1 za događaj (volumen × per-event). */
  pojacanjeZa: (dogadaj: WebAudioDogadaj) => number;
  /** HTML fallback — samo jednom po pokušaju. */
  htmlFallback: (dogadaj: WebAudioDogadaj, stale: StaleProvjera) => void;
};

type FetchBuffer = (url: string) => Promise<ArrayBuffer>;

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
const bufferi = new Map<WebAudioDogadaj, AudioBuffer>();
const decodePromises = new Map<WebAudioDogadaj, Promise<AudioBuffer | null>>();
const aktivniSourcei = new Set<AudioBufferSourceNode>();
const rasporedi = new Map<string, AktivniRaspored>();
let generacijaRasporeda = 0;
let zadnjiPoznatiPomakMs: number | null = null;
let visibilitySlusa = false;
let urlovi: AudioWebUrlovi | null = null;
let hooks: AudioWebHooks | null = null;
let fetchBuffer: FetchBuffer = zadaniFetch;
let createContext: () => AudioContext = zadaniCreateContext;

function zadaniFetch(url: string): Promise<ArrayBuffer> {
  return fetch(url).then((r) => {
    if (!r.ok) throw new Error(`audio fetch ${r.status}`);
    return r.arrayBuffer();
  });
}

function zadaniCreateContext(): AudioContext {
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) throw new Error('AudioContext nedostupan');
  return new AC();
}

function kaoFaza(faza?: string): FazaOdbrojavanja | undefined {
  if (faza === 'pocetak' || faza === 'medurunda' || faza === 'rezultati' || faza === 'nepoznato') {
    return faza;
  }
  return undefined;
}

function zabiljezi(
  dogadaj: Parameters<typeof zabiljeziKlijentskoOdbrojavanje>[0]['dogadaj'],
  meta: {
    partijaId?: string;
    faza?: string;
    deadlineIso?: string;
    broj?: number | null;
    detalj?: string;
    durationMs?: number;
    planiraniCtxTime?: number;
    planiraniPreostaloMs?: number;
  } = {},
): void {
  if (!dijagnostikaAktivna()) return;
  try {
    zabiljeziKlijentskoOdbrojavanje({
      dogadaj,
      partijaId: meta.partijaId,
      faza: kaoFaza(meta.faza),
      deadlineIso: meta.deadlineIso,
      broj: meta.broj,
      detalj: meta.detalj,
      durationMs: meta.durationMs,
      planiraniCtxTime: meta.planiraniCtxTime,
      planiraniPreostaloMs: meta.planiraniPreostaloMs,
    });
  } catch {
    /* ignore */
  }
}

export function konfigurirajAudioWeb(ulaz: {
  urlovi: AudioWebUrlovi;
  hooks: AudioWebHooks;
  fetchBuffer?: FetchBuffer;
  createContext?: () => AudioContext;
}): void {
  urlovi = ulaz.urlovi;
  hooks = ulaz.hooks;
  if (ulaz.fetchBuffer) fetchBuffer = ulaz.fetchBuffer;
  if (ulaz.createContext) {
    createContext = ulaz.createContext;
    createContextOverride = true;
  }
}

let createContextOverride = false;

export function webAudioDostupan(): boolean {
  if (createContextOverride) return true;
  if (typeof window === 'undefined') return false;
  return !!(
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext
  );
}

function osigurajKontekst(): AudioContext | null {
  if (!webAudioDostupan()) return null;
  if (ctx) return ctx;
  try {
    ctx = createContext();
    masterGain = ctx.createGain();
    masterGain.connect(ctx.destination);
    masterGain.gain.value = hooks?.smijeSvirati() ? 1 : 0;
    pokreniVisibilitySlusanje();
    return ctx;
  } catch {
    ctx = null;
    masterGain = null;
    return null;
  }
}

export function dohvatiAudioContextZaTestove(): AudioContext | null {
  return ctx;
}

export function osvjeziMasterGain(utišano: boolean, volumen: number): void {
  if (!masterGain) return;
  const v = utišano || volumen <= 0 ? 0 : 1;
  try {
    masterGain.gain.value = v;
  } catch {
    /* ignore */
  }
}

export async function resumeAudioContext(): Promise<boolean> {
  const c = osigurajKontekst();
  if (!c) return false;
  try {
    if (c.state === 'suspended') await c.resume();
    return c.state === 'running';
  } catch {
    return false;
  }
}

function pokreniVisibilitySlusanje(): void {
  if (visibilitySlusa || typeof document === 'undefined') return;
  visibilitySlusa = true;
  document.addEventListener('visibilitychange', naVisibility);
}

function naVisibility(): void {
  if (typeof document === 'undefined') return;
  if (document.visibilityState === 'visible') {
    void (async () => {
      await resumeAudioContext();
      validirajRasporedeNakonPovratka();
    })();
  }
}

function sadaZaRaspored(koristiPomakSata: boolean): number {
  if (!koristiPomakSata) return Date.now();
  const sidro = osigurajSidroSesije();
  return procijenjenoServerSadaMs({
    sadaMonotonicMs: performance.now(),
    bazaMonotonicMs: sidro.bazaMonotonicMs,
    bazaWallMs: sidro.bazaWallMs,
    pomakSataMs: dohvatiPomakSataMs(),
  });
}

/** Granica ulaska u sekundu n: deadline − n·1000. */
export function granicaSekundeMs(deadlineMs: number, sekunda: number): number {
  return deadlineMs - sekunda * 1000;
}

async function decodeDogadaj(dogadaj: WebAudioDogadaj): Promise<AudioBuffer | null> {
  const cached = bufferi.get(dogadaj);
  if (cached) return cached;
  const inflight = decodePromises.get(dogadaj);
  if (inflight) return inflight;

  const promise = (async () => {
    if (!urlovi) return null;
    const c = osigurajKontekst();
    if (!c) return null;
    try {
      const raw = await fetchBuffer(urlovi[dogadaj]);
      const buf = await c.decodeAudioData(raw.slice(0));
      bufferi.set(dogadaj, buf);
      return buf;
    } catch {
      return null;
    } finally {
      decodePromises.delete(dogadaj);
    }
  })();
  decodePromises.set(dogadaj, promise);
  return promise;
}

/** Prioritet: odbrojavanje, zatim ostala tri. Ne blokira caller. */
export function zagrijWebAudioBuffere(): void {
  if (!urlovi || !webAudioDostupan()) return;
  osigurajKontekst();
  const redoslijed: WebAudioDogadaj[] = [
    'odbrojavanje-single-count-sound',
    'pocetak-partije',
    'pred-istek-vremena',
    'partija-kraj',
  ];
  void (async () => {
    for (const d of redoslijed) {
      await decodeDogadaj(d);
    }
  })();
}

function ocistiSource(source: AudioBufferSourceNode): void {
  aktivniSourcei.delete(source);
  try {
    source.disconnect();
  } catch {
    /* ignore */
  }
}

function zaustaviSource(source: AudioBufferSourceNode | null): void {
  if (!source) return;
  try {
    source.onended = null;
    source.stop();
  } catch {
    /* već zaustavljen */
  }
  ocistiSource(source);
}

function idRasporeda(partijaId: string, faza: string, deadlineKljuc: string): string {
  return `${partijaId}|${faza}|${deadlineKljuc}`;
}

function makniTickIzRasporeda(raspored: AktivniRaspored, kljuc: string): void {
  const t = raspored.tickovi.get(kljuc);
  if (!t) return;
  zaustaviSource(t.source);
  t.source = null;
  raspored.tickovi.delete(kljuc);
}

export function otkaziOdbrojavanjeTickove(ulaz?: {
  partijaId?: string;
  faza?: string;
  deadlineKljuc?: string;
}): void {
  const zaOtkazati = [...rasporedi.values()].filter((r) => {
    if (ulaz?.partijaId && r.partijaId !== ulaz.partijaId) return false;
    if (ulaz?.faza && r.faza !== ulaz.faza) return false;
    if (ulaz?.deadlineKljuc && r.deadlineKljuc !== ulaz.deadlineKljuc) return false;
    return true;
  });
  for (const r of zaOtkazati) {
    for (const [kljuc, tick] of r.tickovi) {
      zaustaviSource(tick.source);
      oslobodiOdbrojavanjeTick(kljuc);
      zabiljezi('audio_cancel', {
        partijaId: r.partijaId,
        faza: r.faza,
        deadlineIso: r.deadlineKljuc,
        broj: tick.sekunda,
        detalj: 'otkazan',
      });
    }
    r.tickovi.clear();
    rasporedi.delete(r.id);
  }
}

function pokreniSource(
  dogadaj: WebAudioDogadaj,
  buffer: AudioBuffer,
  when: number,
  meta: {
    partijaId?: string;
    faza?: string;
    deadlineIso?: string;
    broj?: number | null;
    generacija: number;
    stale: StaleProvjera;
    naStart?: () => void;
  },
): AudioBufferSourceNode | null {
  const c = osigurajKontekst();
  if (!c || !masterGain || !hooks) return null;
  if (!hooks.smijeSvirati()) return null;
  if (!meta.stale()) {
    zabiljezi('audio_stale_skip', {
      partijaId: meta.partijaId,
      faza: meta.faza,
      deadlineIso: meta.deadlineIso,
      broj: meta.broj,
      detalj: dogadaj,
    });
    return null;
  }

  const source = c.createBufferSource();
  source.buffer = buffer;
  const pojacanje = c.createGain();
  pojacanje.gain.value = hooks.pojacanjeZa(dogadaj);
  source.connect(pojacanje);
  pojacanje.connect(masterGain);
  aktivniSourcei.add(source);
  source.onended = () => {
    ocistiSource(source);
    zabiljezi('audio_source_ended', {
      partijaId: meta.partijaId,
      faza: meta.faza,
      deadlineIso: meta.deadlineIso,
      broj: meta.broj,
      detalj: dogadaj,
    });
  };

  try {
    const startAt = Math.max(when, c.currentTime);
    source.start(startAt);
    zabiljezi('audio_source_start', {
      partijaId: meta.partijaId,
      faza: meta.faza,
      deadlineIso: meta.deadlineIso,
      broj: meta.broj,
      detalj: `web:${dogadaj}`,
      planiraniCtxTime: startAt,
    });
    meta.naStart?.();
    return source;
  } catch {
    ocistiSource(source);
    return null;
  }
}

async function osigurajBufferIliFallback(
  dogadaj: WebAudioDogadaj,
  stale: StaleProvjera,
): Promise<AudioBuffer | null> {
  const buf = await decodeDogadaj(dogadaj);
  if (!stale()) {
    zabiljezi('audio_stale_skip', { detalj: `${dogadaj}:decode` });
    return null;
  }
  if (buf) return buf;
  zabiljezi('audio_fallback', { detalj: `${dogadaj}:nema_buffer` });
  hooks?.htmlFallback(dogadaj, stale);
  return null;
}

/**
 * Immediate Web Audio play s stale-guardom. False → caller smije HTML fallback.
 */
export async function pustiWebAudioImmediate(
  dogadaj: WebAudioDogadaj,
  ulaz: {
    partijaId?: string;
    faza?: string;
    deadlineIso?: string;
    broj?: number | null;
    stale?: StaleProvjera;
  } = {},
): Promise<'web' | 'fallback' | 'skip'> {
  if (!hooks?.smijeSvirati()) return 'skip';
  const stale = ulaz.stale ?? (() => true);
  zabiljezi('audio_request', {
    partijaId: ulaz.partijaId,
    faza: ulaz.faza,
    deadlineIso: ulaz.deadlineIso,
    broj: ulaz.broj,
    detalj: `web_immediate:${dogadaj}`,
  });

  const c = osigurajKontekst();
  if (!c) {
    zabiljezi('audio_fallback', { detalj: `${dogadaj}:nema_ctx` });
    hooks.htmlFallback(dogadaj, stale);
    return 'fallback';
  }

  const running = await resumeAudioContext();
  if (!stale()) {
    zabiljezi('audio_stale_skip', { detalj: `${dogadaj}:resume` });
    return 'skip';
  }
  if (!running && c.state !== 'running') {
    zabiljezi('audio_fallback', { detalj: `${dogadaj}:suspended` });
    hooks.htmlFallback(dogadaj, stale);
    return 'fallback';
  }

  const buf = await osigurajBufferIliFallback(dogadaj, stale);
  if (!stale()) {
    zabiljezi('audio_stale_skip', { detalj: `${dogadaj}:prije_start` });
    return 'skip';
  }
  if (!buf) return 'fallback';

  const source = pokreniSource(dogadaj, buf, c.currentTime, {
    partijaId: ulaz.partijaId,
    faza: ulaz.faza,
    deadlineIso: ulaz.deadlineIso,
    broj: ulaz.broj,
    generacija: generacijaRasporeda,
    stale,
  });
  return source ? 'web' : 'fallback';
}

async function zakaziJedanTick(
  raspored: AktivniRaspored,
  sekunda: number,
): Promise<void> {
  const kljuc = kljucOdbrojavanjeTicka({
    partijaId: raspored.partijaId,
    faza: raspored.faza,
    deadlineIso: raspored.deadlineKljuc,
    sekunda,
  });
  if (!rezervirajOdbrojavanjeTick(kljuc)) return;

  const boundary = granicaSekundeMs(raspored.deadlineMs, sekunda);
  const sada = sadaZaRaspored(raspored.koristiPomakSata);
  const delayMs = boundary - sada;
  const klasa = klasificirajKasnenjeTicka(delayMs);

  if (klasa === 'propusteno') {
    // Propušteno — potroši ključ bez zvuka (nema kasnijeg replaya).
    potvrdiOdbrojavanjeTick(kljuc);
    zabiljezi('audio_stale_skip', {
      partijaId: raspored.partijaId,
      faza: raspored.faza,
      deadlineIso: raspored.deadlineKljuc,
      broj: sekunda,
      detalj: `propusteno:${Math.round(delayMs)}`,
    });
    return;
  }

  const stale: StaleProvjera = () => {
    const r = rasporedi.get(raspored.id);
    return !!r && r.generacija === raspored.generacija;
  };

  zabiljezi('audio_schedule', {
    partijaId: raspored.partijaId,
    faza: raspored.faza,
    deadlineIso: raspored.deadlineKljuc,
    broj: sekunda,
    detalj: klasa === 'late_ok' ? 'web:late_ok' : 'web:buducnost',
    planiraniPreostaloMs: Math.max(0, raspored.deadlineMs - sada),
  });

  const c = osigurajKontekst();
  if (!c || !hooks?.smijeSvirati()) {
    // Bez konteksta — late_ok immediate HTML; budućnost: oslobodi i HTML ne zakazuj unaprijed.
    if (klasa === 'late_ok') {
      potvrdiOdbrojavanjeTick(kljuc);
      zabiljezi('audio_fallback', {
        partijaId: raspored.partijaId,
        faza: raspored.faza,
        deadlineIso: raspored.deadlineKljuc,
        broj: sekunda,
        detalj: 'nema_ctx_late',
      });
      hooks?.htmlFallback('odbrojavanje-single-count-sound', stale);
    } else {
      oslobodiOdbrojavanjeTick(kljuc);
    }
    return;
  }

  await resumeAudioContext();
  if (!stale()) {
    oslobodiOdbrojavanjeTick(kljuc);
    return;
  }

  const buf = await decodeDogadaj('odbrojavanje-single-count-sound');
  if (!stale()) {
    oslobodiOdbrojavanjeTick(kljuc);
    zabiljezi('audio_stale_skip', {
      partijaId: raspored.partijaId,
      broj: sekunda,
      detalj: 'decode_kasni',
    });
    return;
  }

  // Ponovno izračunaj delay nakon decodea
  const sada2 = sadaZaRaspored(raspored.koristiPomakSata);
  const delay2 = boundary - sada2;
  const klasa2 = klasificirajKasnenjeTicka(delay2);

  if (klasa2 === 'propusteno') {
    potvrdiOdbrojavanjeTick(kljuc);
    zabiljezi('audio_stale_skip', {
      partijaId: raspored.partijaId,
      broj: sekunda,
      detalj: `propusteno_nakon_decode:${Math.round(delay2)}`,
    });
    return;
  }

  if (!buf) {
    if (klasa2 === 'late_ok' || delay2 <= TOLERANCIJA_KASNJENJA_TICKA_MS) {
      potvrdiOdbrojavanjeTick(kljuc);
      zabiljezi('audio_fallback', {
        partijaId: raspored.partijaId,
        broj: sekunda,
        detalj: 'nema_buffer_tick',
      });
      hooks.htmlFallback('odbrojavanje-single-count-sound', stale);
    } else {
      oslobodiOdbrojavanjeTick(kljuc);
    }
    return;
  }

  const when = klasa2 === 'late_ok' ? c.currentTime : c.currentTime + delay2 / 1000;
  const tick: ZakazaniTick = {
    kljuc,
    partijaId: raspored.partijaId,
    faza: raspored.faza,
    deadlineKljuc: raspored.deadlineKljuc,
    sekunda,
    deadlineMs: raspored.deadlineMs,
    koristiPomakSata: raspored.koristiPomakSata,
    generacija: raspored.generacija,
    source: null,
    planiraniCtxTime: when,
    planiraniDelayMs: delay2,
  };

  // late_ok: potvrdi odmah. buducnost: ostavi zakazan do planiranog when (timer).
  const source = pokreniSource('odbrojavanje-single-count-sound', buf, when, {
    partijaId: raspored.partijaId,
    faza: raspored.faza,
    deadlineIso: raspored.deadlineKljuc,
    broj: sekunda,
    generacija: raspored.generacija,
    stale,
    naStart: klasa2 === 'late_ok' ? () => potvrdiOdbrojavanjeTick(kljuc) : undefined,
  });

  if (!source) {
    if (klasa2 === 'late_ok') {
      potvrdiOdbrojavanjeTick(kljuc);
      hooks.htmlFallback('odbrojavanje-single-count-sound', stale);
    } else {
      oslobodiOdbrojavanjeTick(kljuc);
    }
    return;
  }

  tick.source = source;
  raspored.tickovi.set(kljuc, tick);

  if (klasa2 === 'buducnost') {
    const kasnjenjePotvrdeMs = Math.max(0, delay2);
    globalThis.setTimeout(() => {
      const r = rasporedi.get(raspored.id);
      if (!r || r.generacija !== raspored.generacija) return;
      if (!r.tickovi.has(kljuc)) return;
      potvrdiOdbrojavanjeTick(kljuc);
    }, kasnjenjePotvrdeMs);
  }
}

export function zakaziOdbrojavanjeTickove(ulaz: {
  partijaId: string;
  faza: string;
  deadlineKljuc: string;
  deadlineMs: number;
  maxSek: number;
  koristiPomakSata?: boolean;
}): void {
  if (typeof window === 'undefined' && !createContextOverride) return;
  const koristiPomakSata = ulaz.koristiPomakSata !== false;
  const id = idRasporeda(ulaz.partijaId, ulaz.faza, ulaz.deadlineKljuc);

  // Remount / lobby→partija: otkaži buduće iste faze, zadrži nastupio ključeve.
  otkaziOdbrojavanjeTickove({
    partijaId: ulaz.partijaId,
    faza: ulaz.faza,
    deadlineKljuc: ulaz.deadlineKljuc,
  });

  generacijaRasporeda += 1;
  const raspored: AktivniRaspored = {
    id,
    partijaId: ulaz.partijaId,
    faza: ulaz.faza,
    deadlineKljuc: ulaz.deadlineKljuc,
    deadlineMs: ulaz.deadlineMs,
    maxSek: ulaz.maxSek,
    koristiPomakSata,
    generacija: generacijaRasporeda,
    tickovi: new Map(),
  };
  rasporedi.set(id, raspored);
  zadnjiPoznatiPomakMs = dohvatiPomakSataMs();

  void (async () => {
    for (let n = ulaz.maxSek; n >= 1; n -= 1) {
      if (!rasporedi.has(id) || rasporedi.get(id)?.generacija !== raspored.generacija) return;
      await zakaziJedanTick(raspored, n);
    }
  })();
}

function snimiRasporedZaReschedule(r: AktivniRaspored): {
  partijaId: string;
  faza: string;
  deadlineKljuc: string;
  deadlineMs: number;
  maxSek: number;
  koristiPomakSata: boolean;
} {
  return {
    partijaId: r.partijaId,
    faza: r.faza,
    deadlineKljuc: r.deadlineKljuc,
    deadlineMs: r.deadlineMs,
    maxSek: r.maxSek,
    koristiPomakSata: r.koristiPomakSata,
  };
}

/** Nakon značajne korekcije sata — otkaži buduće i ponovno zakaži. */
export function osvjeziRasporedeNakonPomakaSata(noviPomakMs: number): void {
  const prethodni = zadnjiPoznatiPomakMs;
  zadnjiPoznatiPomakMs = noviPomakMs;
  if (prethodni == null) return;
  if (Math.abs(noviPomakMs - prethodni) < PRAG_RESCHEDULE_POMAKA_MS) return;

  const kopije = [...rasporedi.values()].map(snimiRasporedZaReschedule);
  for (const r of [...rasporedi.values()]) {
    for (const [kljuc, tick] of r.tickovi) {
      // Samo budući (još zakazani) — nastupio ne diraj.
      const sada = sadaZaRaspored(r.koristiPomakSata);
      const delay = granicaSekundeMs(r.deadlineMs, tick.sekunda) - sada;
      if (delay > 0) {
        zaustaviSource(tick.source);
        oslobodiOdbrojavanjeTick(kljuc);
        zabiljezi('audio_cancel', {
          partijaId: r.partijaId,
          broj: tick.sekunda,
          detalj: 'reschedule_pomak',
        });
      }
    }
    rasporedi.delete(r.id);
  }
  for (const k of kopije) {
    zakaziOdbrojavanjeTickove(k);
  }
}

function validirajRasporedeNakonPovratka(): void {
  for (const r of [...rasporedi.values()]) {
    const sada = sadaZaRaspored(r.koristiPomakSata);
    for (const [kljuc, tick] of [...r.tickovi]) {
      const delay = granicaSekundeMs(r.deadlineMs, tick.sekunda) - sada;
      const klasa = klasificirajKasnenjeTicka(delay);
      if (klasa === 'propusteno') {
        zaustaviSource(tick.source);
        potvrdiOdbrojavanjeTick(kljuc);
        r.tickovi.delete(kljuc);
        zabiljezi('audio_stale_skip', {
          partijaId: r.partijaId,
          broj: tick.sekunda,
          detalj: 'visibility_propusteno',
        });
      }
    }
  }
}

export function zaustaviSveWebAudioSourcee(): void {
  for (const r of rasporedi.values()) {
    for (const [kljuc, tick] of r.tickovi) {
      zaustaviSource(tick.source);
      oslobodiOdbrojavanjeTick(kljuc);
    }
    r.tickovi.clear();
  }
  rasporedi.clear();
  for (const s of [...aktivniSourcei]) {
    zaustaviSource(s);
  }
  aktivniSourcei.clear();
}

export function resetirajAudioWebZaTestove(): void {
  zaustaviSveWebAudioSourcee();
  bufferi.clear();
  decodePromises.clear();
  generacijaRasporeda = 0;
  zadnjiPoznatiPomakMs = null;
  if (ctx) {
    try {
      void ctx.close();
    } catch {
      /* ignore */
    }
  }
  ctx = null;
  masterGain = null;
  fetchBuffer = zadaniFetch;
  createContext = zadaniCreateContext;
  createContextOverride = false;
  urlovi = null;
  hooks = null;
}

export function brojAktivnihRasporedaZaTestove(): number {
  return rasporedi.size;
}

export function brojAktivnihSourceaZaTestove(): number {
  return aktivniSourcei.size;
}
