import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  aktivirajAudio,
  otkaziZvukoveOdbrojavanja,
  postaviUtišano,
  postaviVolumen,
  pustiAudio,
  resetirajAudioManagerWaLatchZaTestove,
  zakaziZvukoveOdbrojavanja,
  zaustaviSveZvukove,
} from './audio-manager.js';
import {
  brojPendingKljucevaZaTestove,
  dohvatiAudioContextZaTestove,
  konfigurirajAudioWeb,
  otkaziOdbrojavanjeTickove,
  postaviAudioWebCreateContextZaTestove,
  postaviAudioWebFetchZaTestove,
  resetirajAudioWebZaTestove,
  resumeAudioContext,
  tickHtmlBezSourceaNijeNastupioPoCtxZaTestove,
  zakaziOdbrojavanjeTickove,
} from './audio-web-kontekst.js';
import {
  kljucOdbrojavanjeTicka,
  resetirajOdbrojavanjeZvukoveZaTestove,
  smijePustitiOdbrojavanjeTick,
  stanjeOdbrojavanjeTicka,
} from './odbrojavanje-prikaz.js';
import { resetirajKlijentskiSatZaTestove } from './klijentski-sat.js';

class MockBufferSource {
  buffer: AudioBuffer | null = null;
  onended: ((ev?: Event) => void) | null = null;
  connect = vi.fn();
  disconnect = vi.fn();
  start = vi.fn();
  stop = vi.fn();
}

class MockGain {
  gain = { value: 0 };
  connect = vi.fn();
  disconnect = vi.fn();
}

class MockAudioContext {
  currentTime = 10;
  state: AudioContextState = 'running';
  destination = {};
  gains: MockGain[] = [];
  createGain = vi.fn(() => {
    const g = new MockGain();
    this.gains.push(g);
    return g;
  });
  createBufferSource = vi.fn(() => new MockBufferSource() as unknown as AudioBufferSourceNode);
  decodeAudioData = vi.fn(async () => ({ duration: 0.05 }) as AudioBuffer);
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  close = vi.fn(async () => {
    this.state = 'closed';
  });
  addEventListener = vi.fn();
}

class MockHtmlAudio {
  static instances: MockHtmlAudio[] = [];
  volume = 1;
  muted = false;
  currentTime = 0;
  preload = '';
  readyState = 4;
  paused = true;
  play = vi.fn(async () => {
    this.paused = false;
  });
  pause = vi.fn(() => {
    this.paused = true;
  });
  load = vi.fn();
  addEventListener = vi.fn();
  removeEventListener = vi.fn();
  constructor(public src?: string) {
    MockHtmlAudio.instances.push(this);
  }
}

let mockCtx: MockAudioContext;

beforeEach(() => {
  resetirajAudioManagerWaLatchZaTestove();
  resetirajOdbrojavanjeZvukoveZaTestove();
  resetirajKlijentskiSatZaTestove();
  resetirajAudioWebZaTestove();
  mockCtx = new MockAudioContext();
  MockHtmlAudio.instances = [];
  // Vitest bez jsdom — produkcijski put treba window/localStorage.
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
  });
  vi.stubGlobal('Audio', MockHtmlAudio as unknown as typeof Audio);
  vi.stubGlobal('HTMLMediaElement', {
    HAVE_NOTHING: 0,
    HAVE_METADATA: 1,
    HAVE_CURRENT_DATA: 2,
    HAVE_FUTURE_DATA: 3,
    HAVE_ENOUGH_DATA: 4,
  });
  postaviAudioWebCreateContextZaTestove(() => mockCtx as unknown as AudioContext);
  postaviAudioWebFetchZaTestove(async () => new ArrayBuffer(8));
});

afterEach(() => {
  zaustaviSveZvukove();
  resetirajAudioManagerWaLatchZaTestove();
  resetirajAudioWebZaTestove();
  resetirajOdbrojavanjeZvukoveZaTestove();
  resetirajKlijentskiSatZaTestove();
  vi.unstubAllGlobals();
});

describe('audio-manager produkcijski put', () => {
  it('postaviVolumen ažurira master Gain kroz produkcijski sinkronizirajGain', async () => {
    aktivirajAudio();
    await resumeAudioContext();
    expect(dohvatiAudioContextZaTestove()).toBeTruthy();
    postaviVolumen(0.42);
    expect(mockCtx.gains[0]?.gain.value).toBe(0.42);
  });

  it('mute kroz produkcijski put ne pokreće Web Audio source', async () => {
    aktivirajAudio();
    await resumeAudioContext();
    postaviUtišano(true);
    pustiAudio('pocetak-partije');
    await new Promise((r) => setTimeout(r, 30));
    expect(mockCtx.createBufferSource).not.toHaveBeenCalled();
  });

  it('HTML fallback kroz audio-manager: razdvojene generacije ne ponište stale', async () => {
    aktivirajAudio();
    MockHtmlAudio.instances = []; // zanemari unlock Audio iz aktivacije
    // Produkcijski hooks (pustiHtmlFallback) + fail decode → HTML Audio
    postaviAudioWebFetchZaTestove(async () => {
      throw new Error('fetch fail');
    });
    pustiAudio('pocetak-partije');
    await vi.waitFor(() => {
      const sfx = MockHtmlAudio.instances.find((a) => a.src?.includes('pocetak-partije'));
      expect(sfx?.play).toHaveBeenCalled();
    });
  });

  it('HTML odbrojavanje: istek vremenske valjanosti otkazuje nepokrenuti play', async () => {
    // Bez WA override — forsira HTML put (poll-style) s deadline/broj guardom.
    resetirajAudioWebZaTestove();
    resetirajAudioManagerWaLatchZaTestove();
    MockHtmlAudio.instances = [];
    vi.stubGlobal(
      'Audio',
      class extends MockHtmlAudio {
        constructor(src?: string) {
          super(src);
          this.play = vi.fn(() => new Promise<void>(() => undefined));
        }
      } as unknown as typeof Audio,
    );
    aktivirajAudio();
    // Boundary sekunde 1 = deadline−1000 ≈ sada+80 → još valjano, zatim propusteno.
    const deadlineIso = new Date(Date.now() + 1_080).toISOString();
    pustiAudio('odbrojavanje-single-count-sound', {
      deadlineIso,
      broj: 1,
      partijaId: 'p-html',
      faza: 'pocetak',
    });
    await vi.waitFor(() => {
      expect(MockHtmlAudio.instances.some((a) => a.src?.includes('odbrojavanje'))).toBe(true);
    });
    const tick = MockHtmlAudio.instances.find((a) => a.src?.includes('odbrojavanje'))!;
    await new Promise((r) => setTimeout(r, 280));
    expect(tick.pause).toHaveBeenCalled();
  });

  it('WA HTML fallback ne gasi nepovezani HTML SFX (chat)', async () => {
    aktivirajAudio();
    MockHtmlAudio.instances = [];
    pustiAudio('chat-poruka');
    await vi.waitFor(() => {
      expect(MockHtmlAudio.instances.some((a) => a.src?.includes('chat-poruka'))).toBe(true);
    });
    const chat = MockHtmlAudio.instances.find((a) => a.src?.includes('chat-poruka'))!;
    expect(chat.play).toHaveBeenCalled();
    const pausePrije = chat.pause.mock.calls.length;
    postaviAudioWebFetchZaTestove(async () => {
      throw new Error('fetch fail');
    });
    pustiAudio('pocetak-partije');
    await new Promise((r) => setTimeout(r, 80));
    // Fallback smije stvoriti vlastiti Audio; ne smije pauzirati chat element.
    expect(chat.pause.mock.calls.length).toBe(pausePrije);
  });

  it('zakazivanje + poll dedupe — smijePustiti false dok je zakazan', async () => {
    aktivirajAudio();
    const deadlineMs = Date.now() + 4_000;
    const deadlineIso = new Date(deadlineMs).toISOString();
    zakaziZvukoveOdbrojavanja({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 3,
      koristiPomakSata: false,
    });
    await vi.waitFor(() => {
      const kljuc = kljucOdbrojavanjeTicka({
        partijaId: 'p1',
        faza: 'pocetak',
        deadlineIso,
        sekunda: 3,
      });
      return stanjeOdbrojavanjeTicka(kljuc) === 'zakazan' || stanjeOdbrojavanjeTicka(kljuc) === 'nastupio';
    });
    const kljuc = kljucOdbrojavanjeTicka({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineIso,
      sekunda: 3,
    });
    expect(smijePustitiOdbrojavanjeTick(kljuc)).toBe(false);
    otkaziZvukoveOdbrojavanja({ partijaId: 'p1', faza: 'pocetak' });
  });
});

describe('regresije: pending rezervacija i HTML ctx', () => {
  it('otkaz tijekom decodea oslobađa pending rezervaciju', async () => {
    let resolveFetch!: (v: ArrayBuffer) => void;
    konfigurirajAudioWeb({
      urlovi: {
        'odbrojavanje-single-count-sound': '/a.mp3',
        'pocetak-partije': '/b.mp3',
        'pred-istek-vremena': '/c.mp3',
        'partija-kraj': '/d.mp3',
      },
      hooks: {
        smijeSvirati: () => true,
        pojacanjeZa: () => 0.6,
        htmlFallback: () => undefined,
      },
      createContext: () => mockCtx as unknown as AudioContext,
      fetchBuffer: () =>
        new Promise<ArrayBuffer>((resolve) => {
          resolveFetch = resolve;
        }),
    });

    const deadlineMs = Date.now() + 5_000;
    const deadlineIso = new Date(deadlineMs).toISOString();
    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 1,
      koristiPomakSata: false,
    });
    await vi.waitFor(() => expect(brojPendingKljucevaZaTestove()).toBeGreaterThan(0));
    otkaziOdbrojavanjeTickove({ partijaId: 'p1' });
    expect(brojPendingKljucevaZaTestove()).toBe(0);
    const kljuc = kljucOdbrojavanjeTicka({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineIso,
      sekunda: 1,
    });
    expect(stanjeOdbrojavanjeTicka(kljuc)).toBeNull();
    resolveFetch(new ArrayBuffer(8));
    await new Promise((r) => setTimeout(r, 20));
    expect(smijePustitiOdbrojavanjeTick(kljuc)).toBe(true);
  });

  it('HTML fallback tick s planiraniCtxTime null nije nastupio samo zbog ctx.currentTime', async () => {
    konfigurirajAudioWeb({
      urlovi: {
        'odbrojavanje-single-count-sound': '/a.mp3',
        'pocetak-partije': '/b.mp3',
        'pred-istek-vremena': '/c.mp3',
        'partija-kraj': '/d.mp3',
      },
      hooks: {
        smijeSvirati: () => true,
        pojacanjeZa: () => 0.6,
        htmlFallback: () => undefined,
      },
      createContext: () => mockCtx as unknown as AudioContext,
      fetchBuffer: async () => {
        throw new Error('nema buffer');
      },
    });
    const deadlineMs = Date.now() + 5_000;
    const deadlineIso = new Date(deadlineMs).toISOString();
    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 3,
      koristiPomakSata: false,
    });
    await vi.waitFor(() => expect(tickHtmlBezSourceaNijeNastupioPoCtxZaTestove()).toBe(true));
    otkaziOdbrojavanjeTickove({ partijaId: 'p1' });
    const kljuc = kljucOdbrojavanjeTicka({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineIso,
      sekunda: 3,
    });
    expect(stanjeOdbrojavanjeTicka(kljuc)).toBeNull();
  });
});
