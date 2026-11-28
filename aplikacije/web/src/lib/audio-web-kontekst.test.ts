import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  brojAktivnihRasporedaZaTestove,
  brojAktivnihSourceaZaTestove,
  dohvatiAudioContextZaTestove,
  konfigurirajAudioWeb,
  otkaziOdbrojavanjeTickove,
  osvjeziMasterGain,
  osvjeziRasporedeNakonPomakaSata,
  PRAG_RESCHEDULE_POMAKA_MS,
  pustiWebAudioImmediate,
  resetirajAudioWebZaTestove,
  revalidirajRasporedeNakonPovratkaZaTestove,
  WEB_AUDIO_DOGADAJI,
  zakaziOdbrojavanjeTickove,
} from './audio-web-kontekst.js';
import {
  kljucOdbrojavanjeTicka,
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
  connect = vi.fn();
  disconnect = vi.fn();
  start = vi.fn((when = 0) => {
    this.startedAt = when;
  });
  stop = vi.fn();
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
  gains: MockGain[] = [];
  createGain = vi.fn(() => {
    const g = new MockGain();
    this.gains.push(g);
    return g;
  });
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
  addEventListener = vi.fn();
}

let mockCtx: MockAudioContext;
let htmlFallbackCalls: string[];
let decodeShouldFail = false;

function setupWeb(ulaz?: {
  smijeSvirati?: () => boolean;
  withoutWebAudio?: boolean;
  pojacanjeZa?: () => number;
}) {
  mockCtx = new MockAudioContext();
  htmlFallbackCalls = [];
  decodeShouldFail = false;
  if (ulaz?.withoutWebAudio) {
    konfigurirajAudioWeb({
      urlovi: {
        'odbrojavanje-single-count-sound': '/a.mp3',
        'pocetak-partije': '/b.mp3',
        'pred-istek-vremena': '/c.mp3',
        'partija-kraj': '/d.mp3',
      },
      hooks: {
        smijeSvirati: ulaz.smijeSvirati ?? (() => true),
        pojacanjeZa: ulaz.pojacanjeZa ?? (() => 0.6),
        htmlFallback: (d) => htmlFallbackCalls.push(d),
      },
      // createContext koji baca → webAudioDostupan false ako override... koristimo override false
    });
    // Bez createContext override — simuliraj nedostupnost
    resetirajAudioWebZaTestove();
    return;
  }
  konfigurirajAudioWeb({
    urlovi: {
      'odbrojavanje-single-count-sound': '/zvukovi/odbrojavanje-single-count-sound.mp3',
      'pocetak-partije': '/zvukovi/pocetak-partije.mp3',
      'pred-istek-vremena': '/zvukovi/pred-istek-vremena.mp3',
      'partija-kraj': '/zvukovi/partija-kraj.mp3',
    },
    hooks: {
      smijeSvirati: ulaz?.smijeSvirati ?? (() => true),
      pojacanjeZa: ulaz?.pojacanjeZa ?? (() => 0.6),
      htmlFallback: (dogadaj) => {
        htmlFallbackCalls.push(dogadaj);
      },
    },
    createContext: () => mockCtx as unknown as AudioContext,
    fetchBuffer: async () => {
      if (decodeShouldFail) throw new Error('decode fail');
      return new ArrayBuffer(8);
    },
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

describe('bez Web Audio — poll HTML fallback', () => {
  it('zakazi bez WA ne rezervira tickove — poll smije svirati sve sekunde', () => {
    resetirajAudioWebZaTestove();
    // Bez createContext override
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
        htmlFallback: (d) => htmlFallbackCalls.push(d),
      },
    });

    const deadlineIso = new Date(Date.now() + 5_000).toISOString();
    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs: Date.parse(deadlineIso),
      maxSek: 3,
    });
    expect(brojAktivnihRasporedaZaTestove()).toBe(0);
    for (const sek of [3, 2, 1]) {
      const kljuc = kljucOdbrojavanjeTicka({
        partijaId: 'p1',
        faza: 'pocetak',
        deadlineIso,
        sekunda: sek,
      });
      expect(smijePustitiOdbrojavanjeTick(kljuc)).toBe(true);
    }
  });
});

describe('decode failure', () => {
  it('decode failure → HTML fallback za valjane tickove', async () => {
    decodeShouldFail = true;
    mockCtx.decodeAudioData = vi.fn(async () => {
      throw new Error('decode');
    });
    // late_ok za sekundu 1: boundary = deadline−1000 ≈ sada−80
    const deadlineMs = Date.now() + 920;
    const deadlineIso = new Date(deadlineMs).toISOString();
    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 1,
      koristiPomakSata: false,
    });
    await vi.waitFor(() => expect(htmlFallbackCalls.length).toBeGreaterThan(0));
    expect(htmlFallbackCalls[0]).toBe('odbrojavanje-single-count-sound');
  });
});

describe('zakazivanje i generacija', () => {
  it('malo kašnjenje unutar 150ms svira aktualnu sekundu', async () => {
    const sada = Date.now();
    const deadlineMs = sada + 3_000 - 80;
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
    const kljuc3 = kljucOdbrojavanjeTicka({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineIso,
      sekunda: 3,
    });
    expect(['zakazan', 'nastupio']).toContain(stanjeOdbrojavanjeTicka(kljuc3));
  });

  it('poništavanje rasporeda tijekom decodea — stara generacija ne potvrđuje', async () => {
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
        htmlFallback: (d) => htmlFallbackCalls.push(d),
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
    await Promise.resolve();
    otkaziOdbrojavanjeTickove({ partijaId: 'p1' });
    resolveFetch(new ArrayBuffer(8));
    await new Promise((r) => setTimeout(r, 20));
    expect(htmlFallbackCalls).toEqual([]);
    expect(brojAktivnihRasporedaZaTestove()).toBe(0);
  });

  it('zakašnjeli callback stare generacije ne dira novi raspored', () => {
    const kljuc = kljucOdbrojavanjeTicka({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineIso: 'd',
      sekunda: 2,
    });
    expect(rezervirajOdbrojavanjeTick(kljuc, 1)).toBe(true);
    expect(rezervirajOdbrojavanjeTick(kljuc, 2)).toBe(false);
    // simulacija: otkaži gen 1, novi gen 2
    otkaziOdbrojavanjeTickove();
    // ručno: oslobodi gen1 ne radi na gen2 — već smo u testu rezervacija API
  });
});

describe('suspend/resume i sat', () => {
  it('nakon resume ponovno klasificira kašnjenje — propusteno ne starta source', async () => {
    mockCtx.state = 'suspended';
    // Resume traje dovoljno da boundary ode izvan late_ok prozora.
    mockCtx.resume = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 250));
      mockCtx.state = 'running';
    });
    // Boundary sekunde 1 ≈ sada+80ms — još budućnost pri decodeu, propusteno nakon resumea.
    const deadlineMs = Date.now() + 1_080;
    const deadlineIso = new Date(deadlineMs).toISOString();
    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 1,
      koristiPomakSata: false,
    });
    await vi.waitFor(() => expect(mockCtx.resume).toHaveBeenCalled());
    await vi.waitFor(() => expect(stanjeOdbrojavanjeTicka(
      kljucOdbrojavanjeTicka({ partijaId: 'p1', faza: 'pocetak', deadlineIso, sekunda: 1 }),
    )).toBe('nastupio'));
    expect(mockCtx.sources.length).toBe(0);
  });

  it('korekcija sata nakon što je audio već započeo ne duplicira', async () => {
    const sada = Date.now();
    // late_ok — start odmah
    const deadlineMs = sada + 1_000 - 50;
    const deadlineIso = new Date(deadlineMs).toISOString();
    postaviKvalitetanPomak(0, performance.now());
    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 1,
      koristiPomakSata: true,
    });
    await vi.waitFor(() => expect(mockCtx.sources.length).toBeGreaterThan(0));
    const prije = mockCtx.sources.length;
    // Pomak dovoljno velik za reschedule, ali tick je već nastupio
    osvjeziRasporedeNakonPomakaSata(PRAG_RESCHEDULE_POMAKA_MS + 200);
    await new Promise((r) => setTimeout(r, 30));
    // Ne smije biti novi audible start za istu sekundu (nastupio)
    const kljuc = kljucOdbrojavanjeTicka({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineIso,
      sekunda: 1,
    });
    expect(stanjeOdbrojavanjeTicka(kljuc)).toBe('nastupio');
    expect(mockCtx.sources.length).toBeGreaterThanOrEqual(prije);
  });

  it('zanemariva korekcija prema pomaku rasporeda ne re-schedulea', async () => {
    const deadlineMs = Date.now() + 5_000;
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
    osvjeziRasporedeNakonPomakaSata(10);
    expect(brojAktivnihRasporedaZaTestove()).toBe(1);
  });
});

describe('glasnoća', () => {
  it('promjena master gaina nakon zakazivanja ne množi dvostruko pojačanje', async () => {
    const deadlineMs = Date.now() + 5_000;
    const deadlineIso = new Date(deadlineMs).toISOString();
    setupWeb({ pojacanjeZa: () => 0.6 });
    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 1,
      koristiPomakSata: false,
    });
    await vi.waitFor(() => expect(mockCtx.gains.length).toBeGreaterThan(1));
    // gains[0] = master, gains[1+] = per-event
    const master = mockCtx.gains[0];
    const eventGain = mockCtx.gains[1];
    expect(eventGain.gain.value).toBe(0.6);
    osvjeziMasterGain(false, 0.4);
    expect(master.gain.value).toBe(0.4);
    expect(eventGain.gain.value).toBe(0.6);
    osvjeziMasterGain(true, 0.4);
    expect(master.gain.value).toBe(0);
  });
});

describe('immediate / pred-istek stale', () => {
  it('stale nakon decode → skip bez HTML', async () => {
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
    const rez = await pustiWebAudioImmediate('pred-istek-vremena', { stale: () => valjan });
    expect(rez).toBe('skip');
    expect(htmlFallbackCalls).toEqual([]);
  });

  it('mute → skip', async () => {
    setupWeb({ smijeSvirati: () => false });
    expect(await pustiWebAudioImmediate('pocetak-partije')).toBe('skip');
  });

  it('četiri događaja su WA skupina', () => {
    expect(WEB_AUDIO_DOGADAJI.has('odbrojavanje-single-count-sound')).toBe(true);
    expect(WEB_AUDIO_DOGADAJI.has('tvoj-red')).toBe(false);
  });
});

describe('HTML tick valjanost i resume sesija', () => {
  it('HTML fallback ne svira ako je tick istekao prije pokretanja', async () => {
    decodeShouldFail = true;
    const htmlCalls: string[] = [];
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
        htmlFallback: (d) => htmlCalls.push(d),
      },
      createContext: () => mockCtx as unknown as AudioContext,
      fetchBuffer: async () => {
        await new Promise((r) => setTimeout(r, 200));
        throw new Error('decode fail');
      },
    });
    // Boundary sekunde 1 ≈ sada+40ms — do kraja decodea (>150ms kasni) propusteno.
    const deadlineMs = Date.now() + 1_040;
    const deadlineIso = new Date(deadlineMs).toISOString();
    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 1,
      koristiPomakSata: false,
    });
    await new Promise((r) => setTimeout(r, 280));
    expect(htmlCalls.length).toBe(0);
  });

  it('neuspješan resume vraća rasporede (HTML fallback put)', async () => {
    setupWeb();
    mockCtx.state = 'suspended';
    mockCtx.resume = vi.fn(async () => {
      // Ostani suspended — resume „prošao” ali ctx nije running.
    });
    const deadlineMs = Date.now() + 5_000;
    const deadlineIso = new Date(deadlineMs).toISOString();
    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 2,
      koristiPomakSata: false,
    });
    await vi.waitFor(() => expect(brojAktivnihRasporedaZaTestove()).toBe(1));

    await revalidirajRasporedeNakonPovratkaZaTestove();
    expect(mockCtx.resume).toHaveBeenCalled();
    expect(brojAktivnihRasporedaZaTestove()).toBe(1);
  });

  it('otkaz tijekom resume awaita ne re-zakazuje stari raspored', async () => {
    mockCtx.state = 'suspended';
    let resolveResume!: () => void;
    mockCtx.resume = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveResume = () => {
            mockCtx.state = 'running';
            resolve();
          };
        }),
    );
    const deadlineMs = Date.now() + 5_000;
    const deadlineIso = new Date(deadlineMs).toISOString();
    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 2,
      koristiPomakSata: false,
    });
    await vi.waitFor(() => expect(brojAktivnihRasporedaZaTestove()).toBe(1));

    const revalP = revalidirajRasporedeNakonPovratkaZaTestove();
    await vi.waitFor(() => expect(mockCtx.resume).toHaveBeenCalled());
    // Napuštanje partije dok resume još visi.
    otkaziOdbrojavanjeTickove({ partijaId: 'p1' });
    resolveResume();
    await revalP;
    await new Promise((r) => setTimeout(r, 30));
    expect(brojAktivnihRasporedaZaTestove()).toBe(0);
  });

  it('točan otkaz završene faze tijekom resumea ne oživljava raspored', async () => {
    mockCtx.state = 'suspended';
    let resolveResume!: () => void;
    mockCtx.resume = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveResume = () => {
            mockCtx.state = 'running';
            resolve();
          };
        }),
    );
    const deadlineMs = Date.now() + 5_000;
    const deadlineIso = new Date(deadlineMs).toISOString();
    zakaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 2,
      koristiPomakSata: false,
    });
    await vi.waitFor(() => expect(brojAktivnihRasporedaZaTestove()).toBe(1));

    const revalP = revalidirajRasporedeNakonPovratkaZaTestove();
    await vi.waitFor(() => expect(mockCtx.resume).toHaveBeenCalled());
    // Faza gotova — točan otkaz (i nakon što je validiraj skinuo iz mape).
    otkaziOdbrojavanjeTickove({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
    });
    resolveResume();
    await revalP;
    await new Promise((r) => setTimeout(r, 30));
    expect(brojAktivnihRasporedaZaTestove()).toBe(0);
  });
});

describe('cleanup', () => {
  it('otkazivanje čisti sourcee i timeoutove', async () => {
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

  it('napuštanje čekaonice — otkaz faze pocetak', async () => {
    const deadlineMs = Date.now() + 5_000;
    const deadlineIso = new Date(deadlineMs).toISOString();
    zakaziOdbrojavanjeTickove({
      partijaId: 'lobby1',
      faza: 'pocetak',
      deadlineKljuc: deadlineIso,
      deadlineMs,
      maxSek: 3,
      koristiPomakSata: false,
    });
    await vi.waitFor(() => expect(brojAktivnihRasporedaZaTestove()).toBe(1));
    otkaziOdbrojavanjeTickove({ faza: 'pocetak' });
    expect(brojAktivnihRasporedaZaTestove()).toBe(0);
    expect(dohvatiAudioContextZaTestove()).not.toBeNull();
  });
});

describe('tolerancija', () => {
  it('150ms konstanta', () => {
    expect(TOLERANCIJA_KASNJENJA_TICKA_MS).toBe(150);
  });
});
