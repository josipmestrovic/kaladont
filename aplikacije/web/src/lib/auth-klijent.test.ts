import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  dohvatiAuthKonfiguraciju,
  jeDopustenaGoogleAutorizacijskaAdresa,
  siguranPovratniPut,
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
});
