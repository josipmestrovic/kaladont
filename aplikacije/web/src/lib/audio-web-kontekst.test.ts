import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  brojAktivnihRasporedaZaTestove,
  brojAktivnihSourceaZaTestove,
  granicaSekundeMs,
  konfigurirajAudioWeb,
  otkaziOdbrojavanjeTickove,
  osvjeziRasporedeNakonPomakaSata,
  PRAG_RESCHEDULE_POMAKA_MS,
  pustiWebAudioImmediate,
  resetirajAudioWebZaTestove,
  WEB_AUDIO_DOGADAJI,
  zakaziOdbrojavanjeTickove,
} from './audio-web-kontekst.js';
import {
  klasificirajKasnenjeTicka,
  kljucOdbrojavanjeTicka,
  oslobodiOdbrojavanjeTick,
  potvrdiOdbrojavanjeTick,
  rezervirajOdbrojavanjeTick,
  resetirajOdbrojavanjeZvukoveZaTestove,
  smijePustitiOdbrojavanjeTick,
  stanjeOdbrojavanjeTicka,
  TOLERANCIJA_KASNJENJA_TICKA_MS,
} from './odbrojavanje-prikaz.js';
import {
  osigurajSidroSesije,
  postaviKvalitetanPomak,
  resetirajKlijentskiSatZaTestove,
} from './klijentski-sat.js';

class MockBufferSource {
  buffer: AudioBuffer | null = null;
  onended: ((ev?: Event) => void) | null = null;
  startedAt: number | null = null;
  stopped = false;
  connect = vi.fn();
  disconnect = vi.fn();
  start = vi.fn((when = 0) => {
    this.startedAt = when;
  });
  stop = vi.fn(() => {
    this.stopped = true;
  });
}

class MockGain {
  gain = { value: 1 };
  connect = vi.fn();
  disconnect = vi.fn();
}

class MockAudioContext {
  currentTime = 10;
  state: AudioContextState = 'running';
  destination = {};
  sources: MockBufferSource[] = [];
  createGain = vi.fn(() => new MockGain());
  createBufferSource = vi.fn(() => {
    const s = new MockBufferSource();
    this.sources.push(s);
    return s as unknown as AudioBufferSourceNode;
  });
  decodeAudioData = vi.fn(async () => ({ duration: 0.1 }) as AudioBuffer);
  resume = vi.fn(async () => {
    this.state = 'running';
  });
  close = vi.fn(async () => {
    this.state = 'closed';
  });
}

let mockCtx: MockAudioContext;
let htmlFallbackCalls: string[];

function setupWeb(ulaz?: { smijeSvirati?: () => boolean }) {
  mockCtx = new MockAudioContext();
  htmlFallbackCalls = [];
  konfigurirajAudioWeb({
    urlovi: {
      'odbrojavanje-single-count-sound': '/zvukovi/odbrojavanje-single-count-sound.mp3',
      'pocetak-partije': '/zvukovi/pocetak-partije.mp3',
      'pred-istek-vremena': '/zvukovi/pred-istek-vremena.mp3',
      'partija-kraj': '/zvukovi/partija-kraj.mp3',
    },
    hooks: {
      smijeSvirati: ulaz?.smijeSvirati ?? (() => true),
      pojacanjeZa: () => 0.5,
      htmlFallback: (dogadaj) => {
        htmlFallbackCalls.push(dogadaj);
      },
    },
    createContext: () => mockCtx as unknown as AudioContext,
    fetchBuffer: async () => new ArrayBuffer(8),
  });
}

beforeEach(() => {
  resetirajOdbrojavanjeZvukoveZaTestove();
  resetirajKlijentskiSatZaTestove();
  resetirajAudioWebZaTestove();
  osigurajSidroSesije({ monotonicMs: performance.now(), wallMs: Date.now() });
  setupWeb();
});

afterEach(() => {
  resetirajAudioWebZaTestove();
  resetirajOdbrojavanjeZvukoveZaTestove();
  resetirajKlijentskiSatZaTestove();
});

describe('klasificirajKasnenjeTicka / tolerancija', () => {
  it('150ms late_ok; preko toga propusteno; buducnost >= 0', () => {
    expect(klasificirajKasnenjeTicka(0)).toBe('buducnost');
    expect(klasificirajKasnenjeTicka(-TOLERANCIJA_KASNJENJA_TICKA_MS)).toBe('late_ok');
    expect(klasificirajKasnenjeTicka(-(TOLERANCIJA_KASNJENJA_TICKA_MS + 1))).toBe('propusteno');
  });

  it('granica sekunde = deadline − n·1000', () => {
    expect(granicaSekundeMs(10_000, 3)).toBe(7_000);
  });
});

describe('stanja zakazan / nastupio / otkazan', () => {
  it('rezervacija ne troši kao odsvirano; oslobodi omogućuje ponovno zakazivanje', () => {
    const kljuc = kljucOdbrojavanjeTicka({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineIso: 'd',
      sekunda: 3,
    });
    expect(rezervirajOdbrojavanjeTick(kljuc)).toBe(true);
    expect(stanjeOdbrojavanjeTicka(kljuc)).toBe('zakazan');
    expect(rezervirajOdbrojavanjeTick(kljuc)).toBe(false);
    expect(smijePustitiOdbrojavanjeTick(kljuc)).toBe(false);

    oslobodiOdbrojavanjeTick(kljuc);
    expect(stanjeOdbrojavanjeTicka(kljuc)).toBeNull();
    expect(rezervirajOdbrojavanjeTick(kljuc)).toBe(true);

    potvrdiOdbrojavanjeTick(kljuc);
    expect(stanjeOdbrojavanjeTicka(kljuc)).toBe('nastupio');
    expect(rezervirajOdbrojavanjeTick(kljuc)).toBe(false);
    oslobodiOdbrojavanjeTick(kljuc);
    expect(stanjeOdbrojavanjeTicka(kljuc)).toBe('nastupio');
  });
});

describe('zakaziOdbrojavanjeTickove', () => {
  it('malo mrežno kašnjenje unutar 150ms i dalje zakazuje/svira aktualnu sekundu 3', async () => {
    const sada = Date.now();
    postaviKvalitetanPomak(0, performance.now());
    // Sekunda 3 počela prije 80ms → late_ok
    const deadlineMs = sada + 3_000 - 80;
    const deadlineIso = new Date(deadlineMs).toISOString();

    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 3,
      koristiPomakSata: true,
    });

    await vi.waitFor(() => {
      expect(mockCtx.sources.length).toBeGreaterThan(0);
    });

    const kljuc3 = kljucOdbrojavanjeTicka({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineIso,
      sekunda: 3,
    });
    expect(['zakazan', 'nastupio']).toContain(stanjeOdbrojavanjeTicka(kljuc3));
  });

  it('kašnjenje >150ms za sekundu 3 ne svira tu sekundu (propusteno)', async () => {
    const sada = Date.now();
    postaviKvalitetanPomak(0, performance.now());
    const deadlineMs = sada + 3_000 - 400;
    const deadlineIso = new Date(deadlineMs).toISOString();

    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 3,
      koristiPomakSata: true,
    });

    await vi.waitFor(() => expect(brojAktivnihRasporedaZaTestove()).toBe(1));
    await new Promise((r) => setTimeout(r, 30));

    const kljuc3 = kljucOdbrojavanjeTicka({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineIso,
      sekunda: 3,
    });
    expect(stanjeOdbrojavanjeTicka(kljuc3)).toBe('nastupio');
    // Sourcei samo za 2 i 1 (buduće), ne za propustenu 3 kao audible late
    const startoviZa3 = mockCtx.sources.filter((s) => s.startedAt !== null);
    expect(startoviZa3.length).toBeLessThanOrEqual(2);
  });

  it('otkazivanje budućeg ticka omogućuje ponovno zakazivanje', async () => {
    const sada = Date.now();
    const deadlineMs = sada + 5_000;
    const deadlineIso = new Date(deadlineMs).toISOString();

    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 3,
      koristiPomakSata: false,
    });
    await vi.waitFor(() => expect(mockCtx.sources.length).toBeGreaterThan(0));

    otkaziOdbrojavanjeTickove({ partijaId: 'p1', faza: 'pocetak', deadlineKljuc: deadlineIso });
    expect(brojAktivnihRasporedaZaTestove()).toBe(0);

    const kljuc = kljucOdbrojavanjeTicka({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineIso,
      sekunda: 3,
    });
    expect(stanjeOdbrojavanjeTicka(kljuc)).toBeNull();

    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 3,
      koristiPomakSata: false,
    });
    await vi.waitFor(() => expect(brojAktivnihRasporedaZaTestove()).toBe(1));
    expect(rezervirajOdbrojavanjeTick(kljuc)).toBe(false);
  });

  it('značajna korekcija sata re-schedulea buduće', async () => {
    const sada = Date.now();
    const deadlineMs = sada + 5_000;
    const deadlineIso = new Date(deadlineMs).toISOString();
    postaviKvalitetanPomak(0, performance.now());

    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 3,
      koristiPomakSata: true,
    });
    await vi.waitFor(() => expect(brojAktivnihRasporedaZaTestove()).toBe(1));
    const prije = mockCtx.sources.length;

    osvjeziRasporedeNakonPomakaSata(PRAG_RESCHEDULE_POMAKA_MS + 50);
    await vi.waitFor(() => expect(mockCtx.sources.length).toBeGreaterThanOrEqual(prije));
    expect(brojAktivnihRasporedaZaTestove()).toBe(1);
  });

  it('zanemariva korekcija ne dira raspored', async () => {
    const sada = Date.now();
    const deadlineMs = sada + 5_000;
    const deadlineIso = new Date(deadlineMs).toISOString();

    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 3,
      koristiPomakSata: true,
    });
    await vi.waitFor(() => expect(brojAktivnihRasporedaZaTestove()).toBe(1));
    const idPrije = brojAktivnihRasporedaZaTestove();
    osvjeziRasporedeNakonPomakaSata(10);
    expect(brojAktivnihRasporedaZaTestove()).toBe(idPrije);
  });
});

describe('pustiWebAudioImmediate / fallback', () => {
  it('mute → skip bez fallbacka', async () => {
    setupWeb({ smijeSvirati: () => false });
    const rez = await pustiWebAudioImmediate('pocetak-partije');
    expect(rez).toBe('skip');
    expect(htmlFallbackCalls).toEqual([]);
  });

  it('stale nakon decode → skip, bez dvostrukog HTML', async () => {
    let valjan = true;
    konfigurirajAudioWeb({
      urlovi: {
        'odbrojavanje-single-count-sound': '/a.mp3',
        'pocetak-partije': '/b.mp3',
        'pred-istek-vremena': '/c.mp3',
        'partija-kraj': '/d.mp3',
      },
      hooks: {
        smijeSvirati: () => true,
        pojacanjeZa: () => 0.5,
        htmlFallback: (d) => htmlFallbackCalls.push(d),
      },
      createContext: () => mockCtx as unknown as AudioContext,
      fetchBuffer: async () => {
        valjan = false;
        return new ArrayBuffer(8);
      },
    });
    const rez = await pustiWebAudioImmediate('partija-kraj', { stale: () => valjan });
    expect(rez).toBe('skip');
    expect(htmlFallbackCalls).toEqual([]);
  });

  it('četiri događaja su Web Audio skupina', () => {
    expect(WEB_AUDIO_DOGADAJI.has('odbrojavanje-single-count-sound')).toBe(true);
    expect(WEB_AUDIO_DOGADAJI.has('tvoj-red')).toBe(false);
  });
});

describe('cleanup', () => {
  it('otkazivanje čisti sourcee', async () => {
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
    await vi.waitFor(() => expect(brojAktivnihSourceaZaTestove()).toBeGreaterThan(0));
    otkaziOdbrojavanjeTickove({ partijaId: 'p1' });
    expect(brojAktivnihSourceaZaTestove()).toBe(0);
    expect(brojAktivnihRasporedaZaTestove()).toBe(0);
  });
});
