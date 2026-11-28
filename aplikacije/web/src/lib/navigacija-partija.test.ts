import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  idiNaPartiju,
  postaviNavigacijaOvisnostiZaTestove,
  preloadRutePartije,
  resetirajNavigacijuPartijeZaTestove,
  smijePrimijenitiUcitavanje,
} from './navigacija-partija.js';
import { resetirajDijagnostikuZaTestove } from './dijagnostika-odbrojavanja.js';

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

describe('idiNaPartiju', () => {
  it('dvostruki poziv istog ID-a → jedan goto', async () => {
    const { goto } = mockApi();
    idiNaPartiju('p1', { izvor: 'test' });
    idiNaPartiju('p1', { izvor: 'test' });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));
    expect(goto).toHaveBeenCalledWith('/partija/p1');
  });

  it('reject goto → reset; drugi poziv opet zove goto', async () => {
    const goto = vi
      .fn()
      .mockRejectedValueOnce(new Error('navigacija odbijena'))
      .mockResolvedValueOnce(undefined);
    mockApi({ goto });

    idiNaPartiju('p2', { izvor: 'test', preload: false });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));

    idiNaPartiju('p2', { izvor: 'test_retry', preload: false });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(2));
  });
});

describe('preloadRutePartije', () => {
  it('dedupe in-flight poziva i gutlja grešku', async () => {
    let resolvePreload!: () => void;
    const preloadCode = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolvePreload = resolve;
        }),
    );
    mockApi({ preloadCode });

    preloadRutePartije('p3');
    preloadRutePartije('p3');
    await vi.waitFor(() => expect(preloadCode).toHaveBeenCalledTimes(1));
    expect(preloadCode).toHaveBeenCalledWith('/partija/p3');

    resolvePreload();
    await Promise.resolve();

    const failing = vi.fn(() => Promise.reject(new Error('ruta_fail')));
    mockApi({ preloadCode: failing });
    expect(() => preloadRutePartije('p4')).not.toThrow();
    await vi.waitFor(() => expect(failing).toHaveBeenCalledTimes(1));
  });
});

describe('smijePrimijenitiUcitavanje', () => {
  it('primijeni samo dok generacija još vrijedi', () => {
    expect(smijePrimijenitiUcitavanje(3, 3)).toBe(true);
    expect(smijePrimijenitiUcitavanje(2, 3)).toBe(false);
  });
});
