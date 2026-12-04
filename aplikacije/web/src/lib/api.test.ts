import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiGreska, api, apiSAuthTokenom } from './api.js';

const KLJUC_SESIJSKI_TOKEN = 'kaladont_sesijski_token';

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: (kljuc: string) =>
      kljuc === KLJUC_SESIJSKI_TOKEN ? 'sesija.izvorni-token' : null,
    setItem: vi.fn(),
    removeItem: vi.fn(),
  });
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: false,
    status: 401,
    json: async () => ({ ok: false, greska: 'Potrebna je prijava.' }),
  })));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api auth kontekst', () => {
  it('veže ApiGresku uz stvarno poslani token bez serijaliziranja tokena', async () => {
    let pogreska: ApiGreska | null = null;
    try {
      await api('/profil');
    } catch (greska) {
      if (!(greska instanceof ApiGreska)) throw greska;
      pogreska = greska;
    }

    expect(pogreska).toBeInstanceOf(ApiGreska);
    expect(pogreska?.dohvatiAuthTokenZaZahtjev()).toBe('sesija.izvorni-token');
    expect(Object.keys(pogreska ?? {})).not.toContain('authTokenZaZahtjev');
    expect(JSON.stringify(pogreska)).not.toContain('sesija.izvorni-token');
  });

  it('uspješan API odgovor nosi token zahtjeva za auth korelaciju', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, nadimak: 'Gost' }),
    })));

    await expect(apiSAuthTokenom('/profil')).resolves.toEqual({
      tijelo: { ok: true, nadimak: 'Gost' },
      authToken: 'sesija.izvorni-token',
    });
  });
});
