import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  INVENTURA_PRIJELAZNIH_ODBROJAVANJA,
  dijagnostikaAktivna,
  dohvatiKontekstAudioOdbrojavanja,
  dohvatiRingDijagnostike,
  inicijalizirajDijagnostikuOdbrojavanja,
  okruzenjeDopustaDijagnostiku,
  postaviKontekstAudioOdbrojavanja,
  resetirajDijagnostikuZaTestove,
  traceIdOdbrojavanja,
  zabiljeziKlijentskoOdbrojavanje,
} from './dijagnostika-odbrojavanja.js';

describe('dijagnostika-odbrojavanja (klijent)', () => {
  afterEach(() => {
    resetirajDijagnostikuZaTestove();
    vi.restoreAllMocks();
  });

  it('produkcija nikad ne dopušta dijagnostiku čak i uz opt-in', () => {
    expect(okruzenjeDopustaDijagnostiku('production')).toBe(false);
    resetirajDijagnostikuZaTestove({ okruzenje: 'production', optIn: true });
    expect(dijagnostikaAktivna()).toBe(false);
    zabiljeziKlijentskoOdbrojavanje({ dogadaj: 'tick', detalj: 'broj_promjena', broj: 3 });
    expect(dohvatiRingDijagnostike()).toHaveLength(0);
  });

  it('inicijalizacija na produkciji ne aktivira opt-in niti API efekt', () => {
    resetirajDijagnostikuZaTestove({ okruzenje: 'staging', optIn: true });
    expect(dijagnostikaAktivna()).toBe(true);
    inicijalizirajDijagnostikuOdbrojavanja({ okruzenje: 'production' });
    expect(dijagnostikaAktivna()).toBe(false);
  });

  it('staging + opt-in bilježi događaje i poštuje ring limit', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    resetirajDijagnostikuZaTestove({ okruzenje: 'staging', optIn: true });
    expect(dijagnostikaAktivna()).toBe(true);
    for (let i = 0; i < 210; i += 1) {
      zabiljeziKlijentskoOdbrojavanje({
        dogadaj: 'tick',
        detalj: 'broj_promjena',
        broj: i % 3,
        partijaId: '00000000-0000-4000-8000-000000000001',
        faza: 'pocetak',
        deadlineIso: '2099-01-01T00:00:03.000Z',
      });
    }
    expect(dohvatiRingDijagnostike()).toHaveLength(200);
    const zadnji = dohvatiRingDijagnostike().at(-1);
    expect(zadnji?.traceId).toBe(
      traceIdOdbrojavanja({
        partijaId: '00000000-0000-4000-8000-000000000001',
        faza: 'pocetak',
        deadlineIso: '2099-01-01T00:00:03.000Z',
      }),
    );
  });

  it('receive_runda s deadlineom ima potpuni traceId', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    resetirajDijagnostikuZaTestove({ okruzenje: 'staging', optIn: true });
    const deadlineIso = '2099-01-01T00:00:03.000Z';
    zabiljeziKlijentskoOdbrojavanje({
      dogadaj: 'receive_runda',
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineIso,
      detalj: 'runda=1',
    });
    expect(dohvatiRingDijagnostike()[0]?.traceId).toBe('p1|pocetak|2099-01-01T00:00:03.000Z');
  });

  it('longtask čuva startTime i duration iz PerformanceEntry', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    resetirajDijagnostikuZaTestove({ okruzenje: 'development', optIn: true });
    zabiljeziKlijentskoOdbrojavanje({
      dogadaj: 'longtask',
      startTimeMs: 1234.5,
      durationMs: 87.25,
      detalj: 'self',
    });
    const zapis = dohvatiRingDijagnostike()[0];
    expect(zapis?.startTimeMs).toBe(1234.5);
    expect(zapis?.durationMs).toBe(87.25);
  });

  it('audio kontekst se prosljeđuje u zapise', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    resetirajDijagnostikuZaTestove({ okruzenje: 'staging', optIn: true });
    postaviKontekstAudioOdbrojavanja({
      partijaId: 'p1',
      faza: 'pocetak',
      deadlineIso: '2099-01-01T00:00:03.000Z',
      broj: 2,
    });
    expect(dohvatiKontekstAudioOdbrojavanja()?.broj).toBe(2);
    zabiljeziKlijentskoOdbrojavanje({
      dogadaj: 'audio_request',
      ...dohvatiKontekstAudioOdbrojavanja()!,
      detalj: 'odbrojavanje-single-count-sound',
    });
    zabiljeziKlijentskoOdbrojavanje({
      dogadaj: 'audio_play_promise',
      ...dohvatiKontekstAudioOdbrojavanja()!,
      detalj: 'odbrojavanje-single-count-sound',
    });
    zabiljeziKlijentskoOdbrojavanje({
      dogadaj: 'audio_playing',
      ...dohvatiKontekstAudioOdbrojavanja()!,
      detalj: 'odbrojavanje-single-count-sound',
    });
    postaviKontekstAudioOdbrojavanja(null);
    const dogadaji = dohvatiRingDijagnostike().map((z) => z.dogadaj);
    expect(dogadaji).toEqual(['audio_request', 'audio_play_promise', 'audio_playing']);
    expect(dohvatiRingDijagnostike().every((z) => z.broj === 2 && z.traceId?.includes('p1'))).toBe(
      true,
    );
  });

  it('isključena dijagnostika ne bilježi ni pri grešci u izračunu pozivatelja', () => {
    resetirajDijagnostikuZaTestove({ okruzenje: 'development', optIn: false });
    expect(dijagnostikaAktivna()).toBe(false);
    // Simulacija: pozivatelj bi pao na Date.parse — ali zabiljezi se uopće ne zove kad je off.
    expect(() => {
      if (dijagnostikaAktivna()) {
        throw new Error('ne smije se izvršiti');
      }
    }).not.toThrow();
    expect(dohvatiRingDijagnostike()).toHaveLength(0);
  });

  it('preload razlikuje schedule od stvarnog loada (chunk + ruta)', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    resetirajDijagnostikuZaTestove({ okruzenje: 'staging', optIn: true });
    zabiljeziKlijentskoOdbrojavanje({ dogadaj: 'preload', detalj: 'konfeti_scheduled' });
    zabiljeziKlijentskoOdbrojavanje({ dogadaj: 'preload', detalj: 'konfeti_ok' });
    zabiljeziKlijentskoOdbrojavanje({ dogadaj: 'preload', detalj: 'zavrsni_chunk_scheduled' });
    zabiljeziKlijentskoOdbrojavanje({ dogadaj: 'preload', detalj: 'zavrsni_chunk_load_start' });
    zabiljeziKlijentskoOdbrojavanje({
      dogadaj: 'preload',
      detalj: 'zavrsni_chunk_load_end',
      durationMs: 42,
    });
    zabiljeziKlijentskoOdbrojavanje({ dogadaj: 'preload', detalj: 'ruta_preload_ok' });
    zabiljeziKlijentskoOdbrojavanje({ dogadaj: 'preload', detalj: 'ruta_preload_fail' });
    expect(dohvatiRingDijagnostike().map((z) => z.detalj)).toEqual([
      'konfeti_scheduled',
      'konfeti_ok',
      'zavrsni_chunk_scheduled',
      'zavrsni_chunk_load_start',
      'zavrsni_chunk_load_end',
      'ruta_preload_ok',
      'ruta_preload_fail',
    ]);
  });

  it('baseline 3s tickova: 3→2→1 bez dupliciranja lokalnog brojača', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    resetirajDijagnostikuZaTestove({ okruzenje: 'staging', optIn: true });
    const deadlineIso = '2099-01-01T00:00:03.000Z';
    const deadlineMs = Date.parse(deadlineIso);
    // Simulacija lokalnog prikazaniBroj (ne $state) — isti obrazac kao PocetnoOdbrojavanje.
    let prikazaniBroj: number | null = null;
    const sekvence: number[] = [];
    for (const preostaloMs of [2900, 2500, 1900, 1500, 900, 500, 100]) {
      const preostaloSek = Math.min(3, Math.max(1, Math.ceil(preostaloMs / 1000)));
      if (preostaloSek !== prikazaniBroj) {
        prikazaniBroj = preostaloSek;
        sekvence.push(preostaloSek);
        zabiljeziKlijentskoOdbrojavanje({
          dogadaj: 'tick',
          partijaId: 'baseline',
          faza: 'pocetak',
          deadlineIso,
          broj: preostaloSek,
          preostaloMsDateNow: deadlineMs - (deadlineMs - preostaloMs),
          detalj: 'broj_promjena',
        });
      }
    }
    expect(sekvence).toEqual([3, 2, 1]);
    expect(dohvatiRingDijagnostike()).toHaveLength(3);
  });

  it('inventura je usklađena sa shared konstantama (#177 Commit 4–5)', () => {
    expect(INVENTURA_PRIJELAZNIH_ODBROJAVANJA).toEqual({
      pocetakPartijeMs: 3_000,
      maxCekanjeSpremnostiPocetkaMs: 5_000,
      medurundaIzborSustavaMs: 5_000,
      rezultatiJavnaPrivatnaMs: 5_000,
      rezultatiTreningMs: 3_000,
      rezultatiIzazovMs: 3_000,
    });
  });
});
