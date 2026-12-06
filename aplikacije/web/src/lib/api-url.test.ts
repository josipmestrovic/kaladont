import { afterEach, describe, expect, it, vi } from 'vitest';

describe('apiUrl', () => {
  afterEach(() => {
    vi.resetModules();
    vi.doUnmock('./konfiguracija.js');
  });

  it('zadani DEV (prazna adresa) gradi relativni /api put kroz Vite proxy', async () => {
    vi.doMock('./konfiguracija.js', () => ({ ADRESA_POSLUZITELJA: '' }));
    const { apiUrl } = await import('./api-url.js');
    expect(apiUrl('/racuni/google/pocetak')).toBe('/api/racuni/google/pocetak');
    expect(apiUrl('/profil')).toBe('/api/profil');
  });

  it('eksplicitna adresa ostaje apsolutna bez /api/api', async () => {
    vi.doMock('./konfiguracija.js', () => ({
      ADRESA_POSLUZITELJA: 'http://localhost:3000/',
    }));
    const { apiUrl } = await import('./api-url.js');
    expect(apiUrl('/racuni/google/pocetak')).toBe(
      'http://localhost:3000/api/racuni/google/pocetak',
    );
  });

  it('odbija putanje koje već imaju /api prefiks', async () => {
    vi.doMock('./konfiguracija.js', () => ({ ADRESA_POSLUZITELJA: '' }));
    const { apiUrl } = await import('./api-url.js');
    expect(() => apiUrl('/api/profil')).toThrow(/već ima \/api/);
  });
});
