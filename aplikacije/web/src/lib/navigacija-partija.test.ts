import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  dohvatiAktivnuNavigacijuPartijeZaTestove,
  dohvatiPreloadStanjuZaTestove,
  idiNaPartiju,
  oslobodiNavigacijuPartije,
  otkaziAktivnuNavigacijuPartije,
  otkaziAktivnuNavigacijuPartijeAko,
  postaviNavigacijaOvisnostiZaTestove,
  preloadKodaRutePartije,
  preloadRutePartije,
  PUTANJA_KODA_PARTIJE,
  resetirajNavigacijuPartijeZaTestove,
  smijePrimijenitiUcitavanje,
  smijePrimijenitiUcitavanjePartije,
} from './navigacija-partija.js';
import {
  dohvatiRingDijagnostike,
  resetirajDijagnostikuZaTestove,
} from './dijagnostika-odbrojavanja.js';

afterEach(() => {
  resetirajNavigacijuPartijeZaTestove();
  postaviNavigacijaOvisnostiZaTestove(null);
  resetirajDijagnostikuZaTestove();
  vi.restoreAllMocks();
});

function mockApi(overrides?: {
  goto?: ReturnType<typeof vi.fn>;
  preloadCode?: ReturnType<typeof vi.fn>;
}) {
  const goto = overrides?.goto ?? vi.fn(() => Promise.resolve());
  const preloadCode = overrides?.preloadCode ?? vi.fn(() => Promise.resolve());
  postaviNavigacijaOvisnostiZaTestove({ goto, preloadCode });
  return { goto, preloadCode };
}

describe('životni ciklus idiNaPartiju', () => {
  it('paralelni/redundantni pozivi istog ID-a → jedan goto', async () => {
    const { goto } = mockApi();
    idiNaPartiju('p1', { izvor: 'a' });
    idiNaPartiju('p1', { izvor: 'b' });
    idiNaPartiju('p1', { izvor: 'c' });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));
    expect(dohvatiAktivnuNavigacijuPartijeZaTestove()?.stanje).toBe('gotovo');
  });

  it('reject goto → reset; ponovni ulazak u isti ID radi', async () => {
    const goto = vi
      .fn()
      .mockRejectedValueOnce(new Error('odbijeno'))
      .mockResolvedValueOnce(undefined);
    mockApi({ goto });

    idiNaPartiju('p2', { izvor: 'fail', preload: false });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));
    expect(dohvatiAktivnuNavigacijuPartijeZaTestove()).toBeNull();

    idiNaPartiju('p2', { izvor: 'retry', preload: false });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(2));
    expect(dohvatiAktivnuNavigacijuPartijeZaTestove()?.stanje).toBe('gotovo');
  });

  it('uspješna navigacija + oslobodi → legitimni ponovni ulazak u isti ID', async () => {
    const { goto } = mockApi();
    idiNaPartiju('p3', { izvor: 'prvi', preload: false });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));

    // Bez oslobađanja — i dalje no-op (još smo „na” partiji).
    idiNaPartiju('p3', { izvor: 'duplikat', preload: false });
    expect(goto).toHaveBeenCalledTimes(1);

    oslobodiNavigacijuPartije('p3');
    expect(dohvatiAktivnuNavigacijuPartijeZaTestove()).toBeNull();

    idiNaPartiju('p3', { izvor: 'povratak', preload: false });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(2));
  });

  it('događaj za drugi ID zamjenjuje in-flight navigaciju', async () => {
    let resolvePrvi!: () => void;
    const goto = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolvePrvi = resolve;
          }),
      )
      .mockResolvedValueOnce(undefined);
    mockApi({ goto });

    idiNaPartiju('stara', { izvor: 'stara', preload: false });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));

    idiNaPartiju('nova', { izvor: 'nova', preload: false });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(2));
    expect(dohvatiAktivnuNavigacijuPartijeZaTestove()?.partijaId).toBe('nova');

    resolvePrvi();
    await Promise.resolve();
    // Stari goto ne smije prepisati novu aktivnu navigaciju.
    expect(dohvatiAktivnuNavigacijuPartijeZaTestove()?.partijaId).toBe('nova');
    await vi.waitFor(() =>
      expect(dohvatiAktivnuNavigacijuPartijeZaTestove()?.stanje).toBe('gotovo'),
    );
  });

  it('goto_start/goto_end nose deadlineIso → isti traceId', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => {});
    resetirajDijagnostikuZaTestove({ okruzenje: 'staging', optIn: true });
    const { goto } = mockApi();
    const deadlineIso = '2099-01-01T00:00:03.000Z';

    idiNaPartiju('p-diag', {
      izvor: 'red_countdown_istek',
      preload: false,
      deadlineIso,
    });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));

    const zapisi = dohvatiRingDijagnostike().filter(
      (z) => z.dogadaj === 'goto_start' || z.dogadaj === 'goto_end',
    );
    expect(zapisi).toHaveLength(2);
    expect(zapisi[0]?.deadlineIso).toBe(deadlineIso);
    expect(zapisi[1]?.deadlineIso).toBe(deadlineIso);
    expect(zapisi[0]?.traceId).toBe(zapisi[1]?.traceId);
    expect(zapisi[0]?.traceId).toBe(`p-diag|pocetak|${deadlineIso}`);
  });

  it('replaceState: true proslijedi opciju u goto (#208)', async () => {
    const { goto } = mockApi();
    idiNaPartiju('p-replace', { izvor: 'red_stanje', preload: false, replaceState: true });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));
    expect(goto).toHaveBeenCalledWith('/partija/p-replace', { replaceState: true });
  });

  it('bez replaceState ne šalje opcije u goto', async () => {
    const { goto } = mockApi();
    idiNaPartiju('p-push', { izvor: 'bookmark', preload: false });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));
    expect(goto).toHaveBeenCalledWith('/partija/p-push', undefined);
  });

  it('otkaziAktivnuNavigacijuPartije sprječava kasni goto (#208 B)', async () => {
    const { goto } = mockApi();
    idiNaPartiju('p-cancel', { izvor: 'red_stanje', preload: false, replaceState: true });
    otkaziAktivnuNavigacijuPartije();
    await Promise.resolve();
    await Promise.resolve();
    expect(goto).not.toHaveBeenCalled();
    expect(dohvatiAktivnuNavigacijuPartijeZaTestove()).toBeNull();
  });

  it('onGreska(reject) samo za aktualnu sekvencu; supersede ne zove stari callback', async () => {
    let resolvePrvi!: () => void;
    const goto = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolvePrvi = resolve;
          }),
      )
      .mockRejectedValueOnce(new Error('pad'));
    mockApi({ goto });
    const onGreskaStari = vi.fn();
    const onGreskaNovi = vi.fn();

    idiNaPartiju('stara', { izvor: 'a', preload: false, onGreska: onGreskaStari });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));
    idiNaPartiju('nova', { izvor: 'b', preload: false, onGreska: onGreskaNovi });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(2));
    resolvePrvi();
    await Promise.resolve();
    expect(onGreskaStari).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(onGreskaNovi).toHaveBeenCalledWith('reject'));
  });

  it('otkaz bez Promise rejecta javlja onGreska(otkazano)', async () => {
    const { goto } = mockApi();
    const onGreska = vi.fn();
    idiNaPartiju('p-otkaz', { izvor: 'x', preload: false, onGreska });
    otkaziAktivnuNavigacijuPartije();
    expect(onGreska).toHaveBeenCalledWith('otkazano');
    await Promise.resolve();
    await Promise.resolve();
    expect(goto).not.toHaveBeenCalled();
  });

  it('SvelteKit navigation aborted → onGreska(otkazano), nije gotovo', async () => {
    const goto = vi.fn(() => Promise.reject(new Error('navigation aborted')));
    mockApi({ goto });
    const onGreska = vi.fn();
    idiNaPartiju('p-abort', { izvor: 't', preload: false, onGreska });
    await vi.waitFor(() => expect(onGreska).toHaveBeenCalledWith('otkazano'));
    expect(dohvatiAktivnuNavigacijuPartijeZaTestove()).toBeNull();
  });

  it('otkaziAktivnuNavigacijuPartijeAko dira samo u_tijeku za taj ID', async () => {
    const { goto } = mockApi();
    const onGreska = vi.fn();
    idiNaPartiju('p-a', { izvor: 't', preload: false, onGreska });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));
    expect(dohvatiAktivnuNavigacijuPartijeZaTestove()?.stanje).toBe('gotovo');
    expect(otkaziAktivnuNavigacijuPartijeAko('p-a')).toBe(false);
    expect(onGreska).not.toHaveBeenCalled();
    expect(dohvatiAktivnuNavigacijuPartijeZaTestove()?.partijaId).toBe('p-a');
  });
});

describe('preload koda rute (wildcard)', () => {
  it('dedupe po kodu rute, ne po ID-u; alias preloadRutePartije dijeli isti preload', async () => {
    const { preloadCode } = mockApi();
    preloadKodaRutePartije();
    preloadRutePartije('id-a');
    preloadRutePartije('id-b');
    preloadKodaRutePartije();
    await vi.waitFor(() => expect(preloadCode).toHaveBeenCalledTimes(1));
    expect(preloadCode).toHaveBeenCalledWith(PUTANJA_KODA_PARTIJE);
    await vi.waitFor(() => expect(dohvatiPreloadStanjuZaTestove()).toBe('ok'));

    // Nakon uspjeha nema ponovnog poziva.
    preloadKodaRutePartije();
    expect(preloadCode).toHaveBeenCalledTimes(1);
  });

  it('nakon neuspjelog preloada omogućuje retry', async () => {
    const preloadCode = vi
      .fn()
      .mockRejectedValueOnce(new Error('mreza'))
      .mockResolvedValueOnce(undefined);
    mockApi({ preloadCode });

    preloadKodaRutePartije();
    await vi.waitFor(() => expect(dohvatiPreloadStanjuZaTestove()).toBe('fail'));
    expect(preloadCode).toHaveBeenCalledTimes(1);

    preloadKodaRutePartije();
    await vi.waitFor(() => expect(dohvatiPreloadStanjuZaTestove()).toBe('ok'));
    expect(preloadCode).toHaveBeenCalledTimes(2);
  });
});

describe('smijePrimijenitiUcitavanjePartije', () => {
  it('blokira zastarjelu generaciju, tuđu rutu i tuđi snapshot', () => {
    expect(smijePrimijenitiUcitavanje(1, 1)).toBe(true);
    expect(
      smijePrimijenitiUcitavanjePartije({
        generacija: 2,
        aktivnaGeneracija: 2,
        ucitavanjePartijaId: 'p1',
        rutaPartijaId: 'p1',
        stanjePartijaId: 'p1',
      }),
    ).toBe(true);
    expect(
      smijePrimijenitiUcitavanjePartije({
        generacija: 1,
        aktivnaGeneracija: 2,
        ucitavanjePartijaId: 'p1',
        rutaPartijaId: 'p1',
      }),
    ).toBe(false);
    expect(
      smijePrimijenitiUcitavanjePartije({
        generacija: 2,
        aktivnaGeneracija: 2,
        ucitavanjePartijaId: 'p-stara',
        rutaPartijaId: 'p-nova',
      }),
    ).toBe(false);
    expect(
      smijePrimijenitiUcitavanjePartije({
        generacija: 2,
        aktivnaGeneracija: 2,
        ucitavanjePartijaId: 'p1',
        rutaPartijaId: 'p1',
        stanjePartijaId: 'p-druga',
      }),
    ).toBe(false);
  });
});
