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

  it('nakon istekle sesije osvježi gosta i ponovi Google start', async () => {
    const pohrana = new Map<string, string>([['kaladont_gost_token', 'gost.stari']]);
    vi.stubGlobal('localStorage', {
      getItem: (kljuc: string) => pohrana.get(kljuc) ?? null,
      setItem: (kljuc: string, vrijednost: string) => pohrana.set(kljuc, vrijednost),
      removeItem: (kljuc: string) => pohrana.delete(kljuc),
    });
    let profilPoziv = 0;
    let googlePoziv = 0;
    const autorizacije: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (ulaz: string, init?: RequestInit) => {
      const url = String(ulaz);
      if (url.endsWith('/api/profil')) {
        profilPoziv += 1;
        if (profilPoziv === 1) {
          return { ok: true, status: 200, json: async () => ({ ok: true }) };
        }
        return { ok: false, status: 401, json: async () => ({ ok: false }) };
      }
      if (url.endsWith('/api/racuni/gost-sesija')) {
        return { ok: true, status: 200, json: async () => ({ ok: true, token: 'gost.novi' }) };
      }
      if (url.endsWith('/api/racuni/google/pocetak')) {
        googlePoziv += 1;
        autorizacije.push(new Headers(init?.headers).get('authorization') ?? '');
        if (googlePoziv === 1) {
          return {
            ok: false,
            status: 409,
            json: async () => ({
              ok: false,
              kod: 'SESIJA_ISTEKLA',
              greska: 'Sesija više nije valjana. Osvježi stranicu i pokušaj ponovno.',
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            ok: true,
            preusmjeriNa: 'https://accounts.google.com/o/oauth2/v2/auth?state=x',
          }),
        };
      }
      throw new Error(url);
    }));

    await expect(zapocniGoogleAutentikaciju({
      namjera: 'registracija',
      povratniPut: '/',
    })).resolves.toBe('https://accounts.google.com/o/oauth2/v2/auth?state=x');
    expect(autorizacije).toEqual(['Bearer gost.stari', 'Bearer gost.novi']);
    expect(pohrana.get('kaladont_gost_token')).toBe('gost.novi');
  });
});
