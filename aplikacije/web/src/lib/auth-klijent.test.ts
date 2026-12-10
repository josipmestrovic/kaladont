import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  dohvatiAuthKonfiguraciju,
  jeDopustenaGoogleAutorizacijskaAdresa,
  jeKljucRevizijeRegistracije,
  potvrdiEmailRegistracije,
  siguranPovratniPut,
  zapocniEmailRegistraciju,
  zapocniGoogleAutentikaciju,
} from './auth-klijent.js';

describe('auth klijent', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('zadržava samo dopušteni lokalni povratni put', () => {
    expect(siguranPovratniPut('/postavke?tab=pristup')).toBe('/postavke?tab=pristup');
    expect(siguranPovratniPut('https://zli.example/')).toBe('/');
    expect(siguranPovratniPut(null)).toBe('/');
  });

  it('dopušta Google i isključivo loopback OIDC origin u razvoju', () => {
    expect(
      jeDopustenaGoogleAutorizacijskaAdresa('https://accounts.google.com/o/oauth2/v2/auth?state=x'),
    ).toBe(true);
    expect(jeDopustenaGoogleAutorizacijskaAdresa('http://127.0.0.1:4100/authorize?state=x')).toBe(
      true,
    );
    expect(
      jeDopustenaGoogleAutorizacijskaAdresa('https://accounts.google.com.evil.example/authorize'),
    ).toBe(false);
    expect(
      jeDopustenaGoogleAutorizacijskaAdresa('https://accounts.google.com:8443/authorize'),
    ).toBe(false);
  });

  it('odbija nepotpun capability odgovor umjesto tihog legacy fallbacka', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          ok: true,
          emailOnboardingOmogucen: true,
        }),
      })),
    );

    await expect(dohvatiAuthKonfiguraciju()).rejects.toThrow('Načini prijave nisu dostupni.');
  });

  it('objavljuje reviziju novog pending toka u localStorage', async () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', {
      getItem: (kljuc: string) =>
        kljuc === 'kaladont_gost_token' ? 'gost.test' : null,
      setItem,
    });
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        registracijaId: 'registracija-test',
        istice: '2026-06-01T12:00:00.000Z',
        uvjetiVerzija: '2026-01',
      }),
    })));

    const odgovor = await zapocniEmailRegistraciju({
      email: 'test@example.com',
      potvrdaDob16: true,
      prihvacamUvjete: true,
    });
    expect(odgovor.registracijaId).toBe('registracija-test');
    expect(setItem).toHaveBeenCalledWith(
      expect.any(String),
      expect.stringContaining('registracija-test:'),
    );
    const kljuc = setItem.mock.calls[0]?.[0] as string | null;
    expect(jeKljucRevizijeRegistracije(kljuc)).toBe(true);
  });

  it('objavljuje novu reviziju za potvrdu i Google tok', async () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', {
      getItem: (kljuc: string) =>
        kljuc === 'kaladont_gost_token' ? 'gost.test' : null,
      setItem,
    });
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          emailPotvrdjen: true,
          istice: '2026-06-01T12:00:00.000Z',
          novoPotvrden: true,
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          ok: true,
          preusmjeriNa: 'https://accounts.google.com/o/oauth2/v2/auth?state=test',
        }),
      }));

    await potvrdiEmailRegistracije('pending.test');
    await zapocniGoogleAutentikaciju({
      namjera: 'registracija',
      povratniPut: '/dovrsi-registraciju',
    });
    const vrijednosti = setItem.mock.calls.map((poziv) => poziv[1]);
    expect(vrijednosti).toHaveLength(2);
    expect(vrijednosti[0]).not.toBe(vrijednosti[1]);
  });
});
