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
  dohvatiAudioContextZaTestove,
  konfigurirajAudioWeb,
  osvjeziMasterGain,
  resetirajAudioWebZaTestove,
  resumeAudioContext,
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
  currentTime = 0;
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

let mockCtx: MockAudioContext;

function predkonfigurirajWa(fetchBuffer?: () => Promise<ArrayBuffer>) {
  konfigurirajAudioWeb({
    urlovi: {
      'odbrojavanje-single-count-sound': '/zvukovi/odbrojavanje-single-count-sound.mp3',
      'pocetak-partije': '/zvukovi/pocetak-partije.mp3',
      'pred-istek-vremena': '/zvukovi/pred-istek-vremena.mp3',
      'partija-kraj': '/zvukovi/partija-kraj.mp3',
    },
    hooks: {
      smijeSvirati: () => true,
      pojacanjeZa: () => 0.6,
      htmlFallback: () => undefined,
    },
    createContext: () => mockCtx as unknown as AudioContext,
    fetchBuffer: fetchBuffer ?? (async () => new ArrayBuffer(8)),
  });
}

beforeEach(() => {
  resetirajAudioManagerWaLatchZaTestove();
  resetirajOdbrojavanjeZvukoveZaTestove();
  resetirajKlijentskiSatZaTestove();
  resetirajAudioWebZaTestove();
  mockCtx = new MockAudioContext();
  predkonfigurirajWa();
});

afterEach(() => {
  zaustaviSveZvukove();
  resetirajAudioManagerWaLatchZaTestove();
  resetirajAudioWebZaTestove();
  resetirajOdbrojavanjeZvukoveZaTestove();
  resetirajKlijentskiSatZaTestove();
});

describe('audio-manager integracija', () => {
  it('aktivacija postavlja master gain na volumen', async () => {
    postaviVolumen(0.5);
    aktivirajAudio();
    await resumeAudioContext();
    osvjeziMasterGain(false, 0.5);
    const ctx = dohvatiAudioContextZaTestove();
    expect(ctx).toBeTruthy();
    expect(mockCtx.gains[0]?.gain.value).toBe(0.5);
  });

  it('mute ne pušta immediate Web Audio', async () => {
    aktivirajAudio();
    await resumeAudioContext();
    postaviUtišano(true);
    pustiAudio('pocetak-partije');
    await new Promise((r) => setTimeout(r, 20));
    expect(mockCtx.createBufferSource).not.toHaveBeenCalled();
  });

  it('pred-istek stale (istek poteza) ne svira nakon decodea', async () => {
    let potezAktivan = true;
    let resolveFetch!: (v: ArrayBuffer) => void;
    resetirajAudioManagerWaLatchZaTestove();
    resetirajAudioWebZaTestove();
    mockCtx = new MockAudioContext();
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

    const { pustiWebAudioImmediate } = await import('./audio-web-kontekst.js');
    const pending = pustiWebAudioImmediate('pred-istek-vremena', {
      partijaId: 'p1',
      stale: () => potezAktivan,
    });
    await vi.waitFor(() => expect(resolveFetch).toBeTypeOf('function'));
    potezAktivan = false;
    resolveFetch(new ArrayBuffer(8));
    expect(await pending).toBe('skip');
    expect(mockCtx.createBufferSource).not.toHaveBeenCalled();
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
