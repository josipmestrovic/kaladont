import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiGreska,
  api,
  apiSAuthTokenom,
  apiSKolacicima,
  apiSOdgovoromSPostojecimTokenom,
} from './api.js';

const KLJUC_SESIJSKI_TOKEN = 'kaladont_sesijski_token';

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: (kljuc: string) => (kljuc === KLJUC_SESIJSKI_TOKEN ? 'sesija.izvorni-token' : null),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: false,
      status: 401,
      json: async () => ({ ok: false, greska: 'Potrebna je prijava.' }),
    })),
  );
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
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, nadimak: 'Gost' }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiSAuthTokenom('/profil')).resolves.toEqual({
      tijelo: { ok: true, nadimak: 'Gost' },
      authToken: 'sesija.izvorni-token',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ credentials: 'include' }),
    );
  });

  it('cookie-only zahtjev ne dodaje bearer niti stvara identitet', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true, aktivan: false }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });

    await expect(apiSKolacicima('/racuni/registracija/status')).resolves.toEqual({
      ok: true,
      aktivan: false,
    });
    const poziv = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const zaglavlja = poziv[1].headers as Record<string, string>;
    expect(zaglavlja).not.toHaveProperty('authorization');
  });

  it('POST bez tijela ne šalje JSON Content-Type', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    await api('/racuni/odjava', { method: 'POST' });
    const poziv = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    const zaglavlja = poziv[1].headers as Record<string, string>;
    expect(zaglavlja).not.toHaveProperty('content-type');
  });

  it('obavezni postojeći token ne stvara zamjenski gost', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });

    await expect(
      apiSOdgovoromSPostojecimTokenom('/racuni/registracija/dovrsi', {
        method: 'POST',
      }),
    ).rejects.toMatchObject({ kod: 'IDENTITET_NEODGOVARA' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uspješni obavezni zahtjev vraća token izvornog identiteta', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ ok: true, tip: 'prijavljen' }),
      })),
    );

    await expect(
      apiSOdgovoromSPostojecimTokenom('/racuni/auth/handoff', {
        method: 'POST',
      }),
    ).resolves.toMatchObject({
      authToken: 'sesija.izvorni-token',
      tijelo: { ok: true, tip: 'prijavljen' },
    });
  });
});
