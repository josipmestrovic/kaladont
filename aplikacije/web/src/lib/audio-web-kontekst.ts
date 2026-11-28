/**
 * Web Audio jezgra za vremenski osjetljive SFX (#177 Commit 6).
 * Mute/volumen: master Gain = korisnički volumen; per-event Gain = relativno pojačanje.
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

/** Soft timeout za AudioContext.resume() — ne blokiraj re-schedule zauvijek. */
export const RESUME_TIMEOUT_MS = 2_000;

export type AudioWebUrlovi = Record<WebAudioDogadaj, string>;
export type StaleProvjera = () => boolean;

type ZakazaniTick = {
  kljuc: string;
  sekunda: number;
  generacija: number;
  source: AudioBufferSourceNode | null;
  gain: GainNode | null;
  /** null = nema Web Audio source (npr. HTML fallback timeout) — ne uspoređuj s ctx.currentTime. */
  planiraniCtxTime: number | null;
  planiraniDelayMs: number;
  boundaryMs: number;
  potvrdaTimeout: ReturnType<typeof setTimeout> | null;
  htmlTimeout: ReturnType<typeof setTimeout> | null;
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
  /** Pomak prema kojem je ovaj raspored stvarno zakazan. */
  pomakPriZakazivanjuMs: number;
  tickovi: Map<string, ZakazaniTick>;
  /** Rezervirani ključevi tijekom decode/resume, još nisu u tickovi. */
  pendingKljucevi: Set<string>;
};

type AktivniWebSource = {
  source: AudioBufferSourceNode;
  gain: GainNode;
};

export type AudioWebHooks = {
  smijeSvirati: () => boolean;
  /** Relativno pojačanje efekta (0…1), bez korisničkog volumena. */
  pojacanjeZa: (dogadaj: WebAudioDogadaj) => number;
  htmlFallback: (dogadaj: WebAudioDogadaj, stale: StaleProvjera) => void;
};

type FetchBuffer = (url: string) => Promise<ArrayBuffer>;

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
const bufferi = new Map<WebAudioDogadaj, AudioBuffer>();
const decodePromises = new Map<WebAudioDogadaj, Promise<AudioBuffer | null>>();
const aktivniSourcei = new Set<AktivniWebSource>();
const rasporedi = new Map<string, AktivniRaspored>();
let generacijaRasporeda = 0;
let visibilitySlusa = false;
let statechangeSlusa = false;
/** Bump pri zaustaviSve / potpunom otkazu — poništi reschedule nakon await resumea. */
let resumeSesijaGeneracija = 0;
let resumeTokUTijeku = false;
let trebaRevalidacijuNakonRunning = false;
/** Rasporedi otkazani tijekom pending resumea — ne oživljavaj nakon awaita. */
const otkazaniRasporediZaResume = new Set<string>();
let urlovi: AudioWebUrlovi | null = null;
let hooks: AudioWebHooks | null = null;
let fetchBuffer: FetchBuffer = zadaniFetch;
let createContext: () => AudioContext = zadaniCreateContext;
let createContextOverride = false;

function poništiResumeSesiju(): void {
  resumeSesijaGeneracija += 1;
}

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

/** Test-only: injektiraj createContext bez zamjene produkcijskih hooks. */
export function postaviAudioWebCreateContextZaTestove(fn: () => AudioContext): void {
  createContext = fn;
  createContextOverride = true;
}

/** Test-only: zamijeni fetch/decode ulaz bez diranja hooks. */
export function postaviAudioWebFetchZaTestove(fn: (url: string) => Promise<ArrayBuffer>): void {
  fetchBuffer = fn;
}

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
    masterGain.gain.value = 0;
    pokreniVisibilitySlusanje();
    pokreniStatechangeSlusanje(ctx);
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

/** Master = korisnički volumen (0 ako mute). */
export function osvjeziMasterGain(utišano: boolean, volumen: number): void {
  if (!masterGain) return;
  try {
    masterGain.gain.value = utišano || volumen <= 0 ? 0 : Math.min(1, Math.max(0, volumen));
  } catch {
    /* ignore */
  }
}

export async function resumeAudioContext(): Promise<boolean> {
  const c = osigurajKontekst();
  if (!c) return false;
  try {
    const stanje = c.state as string;
    if (stanje === 'suspended' || stanje === 'interrupted') {
      await Promise.race([
        c.resume(),
        new Promise<never>((_, reject) => {
          globalThis.setTimeout(() => reject(new Error('resume_timeout')), RESUME_TIMEOUT_MS);
        }),
      ]);
    }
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

function pokreniStatechangeSlusanje(c: AudioContext): void {
  if (statechangeSlusa) return;
  statechangeSlusa = true;
  c.addEventListener('statechange', () => {
    const stanje = c.state as string;
    if (stanje === 'suspended' || stanje === 'interrupted') {
      // Ne resume ovdje — čekaj gesture / visibility; ctx timeline više nije pouzdan.
      if (rasporedi.size > 0) trebaRevalidacijuNakonRunning = true;
      return;
    }
    if (stanje === 'running' && trebaRevalidacijuNakonRunning) {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      trebaRevalidacijuNakonRunning = false;
      void revalidirajRasporedeNakonPovratka();
    }
  });
}

function naVisibility(): void {
  if (typeof document === 'undefined') return;
  if (document.visibilityState !== 'visible') return;
  void revalidirajRasporedeNakonPovratka();
}

/**
 * Zastarjele poništi prije resumea; nakon awaita ne re-zakazuj ako je korisnik napustio partiju
 * ili je resume ostao pending predugo.
 */
async function revalidirajRasporedeNakonPovratka(): Promise<void> {
  if (resumeTokUTijeku) return;
  resumeTokUTijeku = true;
  const gen = resumeSesijaGeneracija;
  try {
    const zaReschedule = validirajRasporedePrijeResume();
    const running = await resumeAudioContext();
    if (gen !== resumeSesijaGeneracija) return;
    // I kad resume padne/timeouta — vrati neotkazane rasporede (HTML fallback ako ctx nije running).
    if (!running) trebaRevalidacijuNakonRunning = true;
    for (const k of zaReschedule) {
      const id = idRasporeda(k.partijaId, k.faza, k.deadlineKljuc);
      // Točan otkaz ili već ponovno zakazano tijekom awaita — ne oživljavaj završenu fazu.
      if (otkazaniRasporediZaResume.has(id) || rasporedi.has(id)) continue;
      zakaziOdbrojavanjeTickove(k);
    }
  } finally {
    otkazaniRasporediZaResume.clear();
    resumeTokUTijeku = false;
  }
}

function sadaZaRaspored(koristiPomakSata: boolean, pomakOverrideMs?: number): number {
  if (!koristiPomakSata) return Date.now();
  const sidro = osigurajSidroSesije();
  return procijenjenoServerSadaMs({
    sadaMonotonicMs: performance.now(),
    bazaMonotonicMs: sidro.bazaMonotonicMs,
    bazaWallMs: sidro.bazaWallMs,
    pomakSataMs: pomakOverrideMs ?? dohvatiPomakSataMs(),
  });
}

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

function ocistiAktivni(a: AktivniWebSource): void {
  aktivniSourcei.delete(a);
  try {
    a.source.disconnect();
  } catch {
    /* ignore */
  }
  try {
    a.gain.disconnect();
  } catch {
    /* ignore */
  }
}

function zaustaviSource(tick: ZakazaniTick | null): void {
  if (!tick?.source) return;
  const source = tick.source;
  const gain = tick.gain;
  tick.source = null;
  tick.gain = null;
  try {
    source.onended = null;
    source.stop();
  } catch {
    /* već zaustavljen */
  }
  const found = [...aktivniSourcei].find((a) => a.source === source);
  if (found) ocistiAktivni(found);
  else {
    try {
      source.disconnect();
    } catch {
      /* ignore */
    }
    if (gain) {
      try {
        gain.disconnect();
      } catch {
        /* ignore */
      }
    }
  }
}

function ocistiTickTimeoutove(tick: ZakazaniTick): void {
  if (tick.potvrdaTimeout !== null) {
    clearTimeout(tick.potvrdaTimeout);
    tick.potvrdaTimeout = null;
  }
  if (tick.htmlTimeout !== null) {
    clearTimeout(tick.htmlTimeout);
    tick.htmlTimeout = null;
  }
}

function idRasporeda(partijaId: string, faza: string, deadlineKljuc: string): string {
  return `${partijaId}|${faza}|${deadlineKljuc}`;
}

function tickVecNastupioPoVremenu(tick: ZakazaniTick, raspored: AktivniRaspored): boolean {
  const sada = sadaZaRaspored(raspored.koristiPomakSata);
  if (tick.boundaryMs - sada <= 0) return true;
  // HTML fallback bez sourcea ima planiraniCtxTime null/0 — ne smije biti „nastupio” zbog ctx.currentTime.
  if (
    tick.source &&
    tick.planiraniCtxTime != null &&
    ctx &&
    tick.planiraniCtxTime <= ctx.currentTime + 1e-4
  ) {
    return true;
  }
  return false;
}

function otkaziJedanTick(
  raspored: AktivniRaspored,
  kljuc: string,
  tick: ZakazaniTick,
  razlog: string,
): void {
  ocistiTickTimeoutove(tick);
  const nastupio = tickVecNastupioPoVremenu(tick, raspored);
  zaustaviSource(tick);
  if (nastupio) {
    potvrdiOdbrojavanjeTick(kljuc, raspored.generacija);
    zabiljezi('audio_cancel', {
      partijaId: raspored.partijaId,
      faza: raspored.faza,
      deadlineIso: raspored.deadlineKljuc,
      broj: tick.sekunda,
      detalj: `${razlog}:vec_nastupio`,
    });
  } else {
    oslobodiOdbrojavanjeTick(kljuc, raspored.generacija);
    zabiljezi('audio_cancel', {
      partijaId: raspored.partijaId,
      faza: raspored.faza,
      deadlineIso: raspored.deadlineKljuc,
      broj: tick.sekunda,
      detalj: razlog,
    });
  }
}

export function otkaziOdbrojavanjeTickove(ulaz?: {
  partijaId?: string;
  faza?: string;
  deadlineKljuc?: string;
}): void {
  // Zamjena istog rasporeda (zakazi→otkazi) ne smije poništiti in-flight resume;
  // napuštanje čekaonice/partije (djelomični filter) mora.
  const zamjenaIstogRasporeda = !!(ulaz?.partijaId && ulaz?.faza && ulaz?.deadlineKljuc);
  if (!zamjenaIstogRasporeda) {
    poništiResumeSesiju();
  } else {
    // Točan id i ako je raspored već skinut u validirajPrijeResume — ne oživljavaj.
    otkazaniRasporediZaResume.add(
      idRasporeda(ulaz!.partijaId!, ulaz!.faza!, ulaz!.deadlineKljuc!),
    );
  }
  const zaOtkazati = [...rasporedi.values()].filter((r) => {
    if (ulaz?.partijaId && r.partijaId !== ulaz.partijaId) return false;
    if (ulaz?.faza && r.faza !== ulaz.faza) return false;
    if (ulaz?.deadlineKljuc && r.deadlineKljuc !== ulaz.deadlineKljuc) return false;
    return true;
  });
  for (const r of zaOtkazati) {
    otkazaniRasporediZaResume.add(r.id);
    for (const [kljuc, tick] of r.tickovi) {
      otkaziJedanTick(r, kljuc, tick, 'otkazan');
      r.pendingKljucevi.delete(kljuc);
    }
    // Rezervacije u decode/resume fazi — još nisu u tickovi.
    for (const kljuc of r.pendingKljucevi) {
      oslobodiOdbrojavanjeTick(kljuc, r.generacija);
      zabiljezi('audio_cancel', {
        partijaId: r.partijaId,
        faza: r.faza,
        deadlineIso: r.deadlineKljuc,
        detalj: 'otkazan_pending',
      });
    }
    r.pendingKljucevi.clear();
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
): { source: AudioBufferSourceNode; gain: GainNode } | null {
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
  const aktivni: AktivniWebSource = { source, gain: pojacanje };
  aktivniSourcei.add(aktivni);
  source.onended = () => {
    ocistiAktivni(aktivni);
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
    return { source, gain: pojacanje };
  } catch {
    ocistiAktivni(aktivni);
    return null;
  }
}

function htmlFallbackTick(
  raspored: AktivniRaspored,
  kljuc: string,
  sekunda: number,
  delayMs: number,
  stale: StaleProvjera,
  detalj: string,
): void {
  if (!hooks) {
    oslobodiOdbrojavanjeTick(kljuc, raspored.generacija);
    return;
  }
  const boundary = granicaSekundeMs(raspored.deadlineMs, sekunda);
  /** Valjanost ticka i nakon asinkronog canplay/retry/play — ne sviraj nakon isteka. */
  const tickJosValjan: StaleProvjera = () => {
    if (!stale()) return false;
    const delay = boundary - sadaZaRaspored(raspored.koristiPomakSata);
    return klasificirajKasnenjeTicka(delay) !== 'propusteno';
  };
  const pokreni = () => {
    if (!stale()) {
      oslobodiOdbrojavanjeTick(kljuc, raspored.generacija);
      return;
    }
    if (!tickJosValjan()) {
      potvrdiOdbrojavanjeTick(kljuc, raspored.generacija);
      zabiljezi('audio_stale_skip', {
        partijaId: raspored.partijaId,
        broj: sekunda,
        detalj: `html_propusteno:${detalj}`,
      });
      return;
    }
    potvrdiOdbrojavanjeTick(kljuc, raspored.generacija);
    zabiljezi('audio_fallback', {
      partijaId: raspored.partijaId,
      faza: raspored.faza,
      deadlineIso: raspored.deadlineKljuc,
      broj: sekunda,
      detalj,
    });
    hooks!.htmlFallback('odbrojavanje-single-count-sound', tickJosValjan);
  };

  if (delayMs <= TOLERANCIJA_KASNJENJA_TICKA_MS) {
    pokreni();
    return;
  }

  const tick = raspored.tickovi.get(kljuc);
  const htmlTimeout = globalThis.setTimeout(pokreni, Math.max(0, delayMs));
  if (tick) {
    tick.htmlTimeout = htmlTimeout;
  } else {
    raspored.tickovi.set(kljuc, {
      kljuc,
      sekunda,
      generacija: raspored.generacija,
      source: null,
      gain: null,
      planiraniCtxTime: null,
      planiraniDelayMs: delayMs,
      boundaryMs: granicaSekundeMs(raspored.deadlineMs, sekunda),
      potvrdaTimeout: null,
      htmlTimeout,
    });
    raspored.pendingKljucevi.delete(kljuc);
  }
}

/**
 * Immediate Web Audio play s stale-guardom.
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
    if (!stale()) return 'skip';
    zabiljezi('audio_fallback', { detalj: `${dogadaj}:nema_ctx` });
    hooks.htmlFallback(dogadaj, stale);
    return 'fallback';
  }

  if (!stale()) {
    zabiljezi('audio_stale_skip', { detalj: `${dogadaj}:prije_resume` });
    return 'skip';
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

  const buf = await decodeDogadaj(dogadaj);
  if (!stale()) {
    zabiljezi('audio_stale_skip', { detalj: `${dogadaj}:decode` });
    return 'skip';
  }
  if (!buf) {
    zabiljezi('audio_fallback', { detalj: `${dogadaj}:nema_buffer` });
    hooks.htmlFallback(dogadaj, stale);
    return 'fallback';
  }

  const pokrenut = pokreniSource(dogadaj, buf, c.currentTime, {
    partijaId: ulaz.partijaId,
    faza: ulaz.faza,
    deadlineIso: ulaz.deadlineIso,
    broj: ulaz.broj,
    generacija: generacijaRasporeda,
    stale,
  });
  if (pokrenut) return 'web';
  if (!stale()) return 'skip';
  zabiljezi('audio_fallback', { detalj: `${dogadaj}:start_fail` });
  hooks.htmlFallback(dogadaj, stale);
  return 'fallback';
}

function makniPending(raspored: AktivniRaspored, kljuc: string): void {
  raspored.pendingKljucevi.delete(kljuc);
}

async function zakaziJedanTick(raspored: AktivniRaspored, sekunda: number): Promise<void> {
  const kljuc = kljucOdbrojavanjeTicka({
    partijaId: raspored.partijaId,
    faza: raspored.faza,
    deadlineIso: raspored.deadlineKljuc,
    sekunda,
  });
  if (!rezervirajOdbrojavanjeTick(kljuc, raspored.generacija)) return;
  raspored.pendingKljucevi.add(kljuc);

  const boundary = granicaSekundeMs(raspored.deadlineMs, sekunda);
  const sada = sadaZaRaspored(raspored.koristiPomakSata, raspored.pomakPriZakazivanjuMs);
  const delayMs = boundary - sada;
  const klasa = klasificirajKasnenjeTicka(delayMs);

  if (klasa === 'propusteno') {
    makniPending(raspored, kljuc);
    potvrdiOdbrojavanjeTick(kljuc, raspored.generacija);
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
  if (!c || !webAudioDostupan()) {
    htmlFallbackTick(raspored, kljuc, sekunda, delayMs, stale, 'nema_ctx');
    makniPending(raspored, kljuc);
    return;
  }

  // Decode dok je rezervacija u pendingKljucevi — otkaz oslobađa i pending.
  const buf = await decodeDogadaj('odbrojavanje-single-count-sound');
  if (!stale()) {
    // Stari decode — oslobodi samo ako smo još vlasnici (generacija).
    oslobodiOdbrojavanjeTick(kljuc, raspored.generacija);
    makniPending(raspored, kljuc);
    zabiljezi('audio_stale_skip', {
      partijaId: raspored.partijaId,
      broj: sekunda,
      detalj: 'decode_kasni_generacija',
    });
    return;
  }

  let sada2 = sadaZaRaspored(raspored.koristiPomakSata);
  let delay2 = boundary - sada2;
  let klasa2 = klasificirajKasnenjeTicka(delay2);

  if (klasa2 === 'propusteno') {
    makniPending(raspored, kljuc);
    potvrdiOdbrojavanjeTick(kljuc, raspored.generacija);
    zabiljezi('audio_stale_skip', {
      partijaId: raspored.partijaId,
      broj: sekunda,
      detalj: `propusteno_nakon_decode:${Math.round(delay2)}`,
    });
    return;
  }

  if (!buf) {
    htmlFallbackTick(raspored, kljuc, sekunda, delay2, stale, 'nema_buffer_tick');
    makniPending(raspored, kljuc);
    return;
  }

  if ((c.state as string) !== 'running') {
    await resumeAudioContext();
    if (!stale()) {
      oslobodiOdbrojavanjeTick(kljuc, raspored.generacija);
      makniPending(raspored, kljuc);
      return;
    }
    // Nakon resume ponovno izračunaj delay / klasifikaciju.
    sada2 = sadaZaRaspored(raspored.koristiPomakSata);
    delay2 = boundary - sada2;
    klasa2 = klasificirajKasnenjeTicka(delay2);
    if (klasa2 === 'propusteno') {
      makniPending(raspored, kljuc);
      potvrdiOdbrojavanjeTick(kljuc, raspored.generacija);
      zabiljezi('audio_stale_skip', {
        partijaId: raspored.partijaId,
        broj: sekunda,
        detalj: `propusteno_nakon_resume:${Math.round(delay2)}`,
      });
      return;
    }
    if ((c.state as string) !== 'running') {
      htmlFallbackTick(raspored, kljuc, sekunda, delay2, stale, 'ctx_nije_running');
      makniPending(raspored, kljuc);
      return;
    }
  }

  const when = klasa2 === 'late_ok' ? c.currentTime : c.currentTime + delay2 / 1000;
  const tick: ZakazaniTick = {
    kljuc,
    sekunda,
    generacija: raspored.generacija,
    source: null,
    gain: null,
    planiraniCtxTime: when,
    planiraniDelayMs: delay2,
    boundaryMs: boundary,
    potvrdaTimeout: null,
    htmlTimeout: null,
  };

  const pokrenut = pokreniSource('odbrojavanje-single-count-sound', buf, when, {
    partijaId: raspored.partijaId,
    faza: raspored.faza,
    deadlineIso: raspored.deadlineKljuc,
    broj: sekunda,
    generacija: raspored.generacija,
    stale,
    naStart:
      klasa2 === 'late_ok'
        ? () => potvrdiOdbrojavanjeTick(kljuc, raspored.generacija)
        : undefined,
  });

  if (!pokrenut) {
    htmlFallbackTick(raspored, kljuc, sekunda, delay2, stale, 'start_fail');
    makniPending(raspored, kljuc);
    return;
  }

  tick.source = pokrenut.source;
  tick.gain = pokrenut.gain;
  raspored.tickovi.set(kljuc, tick);
  makniPending(raspored, kljuc);

  if (klasa2 === 'buducnost') {
    tick.potvrdaTimeout = globalThis.setTimeout(() => {
      tick.potvrdaTimeout = null;
      const r = rasporedi.get(raspored.id);
      if (!r || r.generacija !== raspored.generacija) return;
      if (!r.tickovi.has(kljuc)) return;
      potvrdiOdbrojavanjeTick(kljuc, raspored.generacija);
    }, Math.max(0, delay2));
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

  otkaziOdbrojavanjeTickove({
    partijaId: ulaz.partijaId,
    faza: ulaz.faza,
    deadlineKljuc: ulaz.deadlineKljuc,
  });
  // Aktivno (re)zakazivanje — ne blokiraj kao „završena faza” nakon resumea.
  otkazaniRasporediZaResume.delete(id);

  // Bez Web Audio — poll HTML dijeli dedupe; ne rezerviraj unaprijed.
  if (!webAudioDostupan()) {
    zabiljezi('audio_fallback', {
      partijaId: ulaz.partijaId,
      faza: ulaz.faza,
      deadlineIso: ulaz.deadlineKljuc,
      detalj: 'poll_html_nema_wa',
    });
    return;
  }

  generacijaRasporeda += 1;
  const pomakPriZakazivanjuMs = dohvatiPomakSataMs();
  const raspored: AktivniRaspored = {
    id,
    partijaId: ulaz.partijaId,
    faza: ulaz.faza,
    deadlineKljuc: ulaz.deadlineKljuc,
    deadlineMs: ulaz.deadlineMs,
    maxSek: ulaz.maxSek,
    koristiPomakSata,
    generacija: generacijaRasporeda,
    pomakPriZakazivanjuMs,
    tickovi: new Map(),
    pendingKljucevi: new Set(),
  };
  rasporedi.set(id, raspored);

  void (async () => {
    for (let n = ulaz.maxSek; n >= 1; n -= 1) {
      if (!rasporedi.has(id) || rasporedi.get(id)?.generacija !== raspored.generacija) return;
      await zakaziJedanTick(raspored, n);
    }
  })();
}

function snimiRasporedZaReschedule(r: AktivniRaspored) {
  return {
    partijaId: r.partijaId,
    faza: r.faza,
    deadlineKljuc: r.deadlineKljuc,
    deadlineMs: r.deadlineMs,
    maxSek: r.maxSek,
    koristiPomakSata: r.koristiPomakSata,
  };
}

/**
 * Zastarjele tickove potroši; buduće oslobodi za re-schedule.
 * Pozvati PRIJE AudioContext.resume().
 */
function validirajRasporedePrijeResume(): Array<ReturnType<typeof snimiRasporedZaReschedule>> {
  const zaReschedule: Array<ReturnType<typeof snimiRasporedZaReschedule>> = [];
  for (const r of [...rasporedi.values()]) {
    const sada = sadaZaRaspored(r.koristiPomakSata);
    let imaBuducih = false;
    for (const [kljuc, tick] of [...r.tickovi]) {
      ocistiTickTimeoutove(tick);
      const delay = tick.boundaryMs - sada;
      const klasa = klasificirajKasnenjeTicka(delay);
      if (klasa === 'propusteno') {
        zaustaviSource(tick);
        potvrdiOdbrojavanjeTick(kljuc, r.generacija);
        r.tickovi.delete(kljuc);
        zabiljezi('audio_stale_skip', {
          partijaId: r.partijaId,
          broj: tick.sekunda,
          detalj: 'prije_resume_propusteno',
        });
      } else {
        // Budući / late_ok — poništi zakazani source (ctx timeline može biti kriv), re-zakazi poslije.
        zaustaviSource(tick);
        oslobodiOdbrojavanjeTick(kljuc, r.generacija);
        r.tickovi.delete(kljuc);
        imaBuducih = true;
        zabiljezi('audio_cancel', {
          partijaId: r.partijaId,
          broj: tick.sekunda,
          detalj: 'prije_resume_reset',
        });
      }
    }
    for (const kljuc of r.pendingKljucevi) {
      oslobodiOdbrojavanjeTick(kljuc, r.generacija);
      imaBuducih = true;
    }
    r.pendingKljucevi.clear();
    if (imaBuducih) zaReschedule.push(snimiRasporedZaReschedule(r));
    rasporedi.delete(r.id);
  }
  return zaReschedule;
}

/** Korekcija sata prema pomaku aktivnog rasporeda, ne zadnjem RTT uzorku. */
export function osvjeziRasporedeNakonPomakaSata(noviPomakMs: number): void {
  const zaReschedule: Array<ReturnType<typeof snimiRasporedZaReschedule>> = [];

  for (const r of [...rasporedi.values()]) {
    if (!r.koristiPomakSata) continue;
    if (Math.abs(noviPomakMs - r.pomakPriZakazivanjuMs) < PRAG_RESCHEDULE_POMAKA_MS) continue;

    zaReschedule.push(snimiRasporedZaReschedule(r));
    for (const [kljuc, tick] of r.tickovi) {
      ocistiTickTimeoutove(tick);
      if (tickVecNastupioPoVremenu(tick, r)) {
        // Audio već započeo (ctx ili boundary) — potvrdi, ne dupliciraj.
        zaustaviSource(tick);
        potvrdiOdbrojavanjeTick(kljuc, r.generacija);
        zabiljezi('audio_cancel', {
          partijaId: r.partijaId,
          broj: tick.sekunda,
          detalj: 'reschedule_pomak_vec_nastupio',
        });
      } else {
        zaustaviSource(tick);
        oslobodiOdbrojavanjeTick(kljuc, r.generacija);
        zabiljezi('audio_cancel', {
          partijaId: r.partijaId,
          broj: tick.sekunda,
          detalj: 'reschedule_pomak',
        });
      }
    }
    for (const kljuc of r.pendingKljucevi) {
      oslobodiOdbrojavanjeTick(kljuc, r.generacija);
    }
    r.pendingKljucevi.clear();
    r.tickovi.clear();
    rasporedi.delete(r.id);
  }

  for (const k of zaReschedule) {
    zakaziOdbrojavanjeTickove(k);
  }
}

export function zaustaviSveWebAudioSourcee(): void {
  poništiResumeSesiju();
  trebaRevalidacijuNakonRunning = false;
  for (const r of rasporedi.values()) {
    for (const [kljuc, tick] of r.tickovi) {
      ocistiTickTimeoutove(tick);
      zaustaviSource(tick);
      oslobodiOdbrojavanjeTick(kljuc, r.generacija);
    }
    for (const kljuc of r.pendingKljucevi) {
      oslobodiOdbrojavanjeTick(kljuc, r.generacija);
    }
    r.pendingKljucevi.clear();
    r.tickovi.clear();
  }
  rasporedi.clear();
  for (const a of [...aktivniSourcei]) {
    try {
      a.source.onended = null;
      a.source.stop();
    } catch {
      /* ignore */
    }
    ocistiAktivni(a);
  }
}

export function resetirajAudioWebZaTestove(): void {
  zaustaviSveWebAudioSourcee();
  bufferi.clear();
  decodePromises.clear();
  generacijaRasporeda = 0;
  resumeSesijaGeneracija = 0;
  resumeTokUTijeku = false;
  trebaRevalidacijuNakonRunning = false;
  otkazaniRasporediZaResume.clear();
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
  visibilitySlusa = false;
  statechangeSlusa = false;
}

export function brojAktivnihRasporedaZaTestove(): number {
  return rasporedi.size;
}

export function brojAktivnihSourceaZaTestove(): number {
  return aktivniSourcei.size;
}

export function brojPendingKljucevaZaTestove(): number {
  let n = 0;
  for (const r of rasporedi.values()) n += r.pendingKljucevi.size;
  return n;
}

/** Test-only: pokreni isti tok kao visibility/statechange povratak. */
export function revalidirajRasporedeNakonPovratkaZaTestove(): Promise<void> {
  return revalidirajRasporedeNakonPovratka();
}

export function dohvatiPomakRasporedaZaTestove(idDio: string): number | null {
  for (const r of rasporedi.values()) {
    if (r.id.includes(idDio)) return r.pomakPriZakazivanjuMs;
  }
  return null;
}

/**
 * Test-only: true tek kad postoji HTML-fallback tick (bez sourcea / ctx) koji
 * nije krivo označen kao nastupio samo zbog ctx.currentTime.
 */
export function tickHtmlBezSourceaNijeNastupioPoCtxZaTestove(): boolean {
  let nasaoHtml = false;
  for (const r of rasporedi.values()) {
    for (const tick of r.tickovi.values()) {
      if (tick.source || tick.planiraniCtxTime != null) continue;
      nasaoHtml = true;
      if (tickVecNastupioPoVremenu(tick, r) && tick.boundaryMs - sadaZaRaspored(r.koristiPomakSata) > 0) {
        return false;
      }
    }
  }
  return nasaoHtml;
}
