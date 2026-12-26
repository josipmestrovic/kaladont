import { beforeEach, describe, expect, it, vi } from 'vitest';

const stanje = vi.hoisted(() => ({
  registriran: true,
  api: vi.fn(),
  invalidirajProfil: vi.fn(),
  osigurajProfil: vi.fn<(opcije?: unknown) => Promise<void>>().mockResolvedValue(undefined),
  invalidirajNaslovnica: vi.fn(),
  osigurajNaslovnica: vi.fn<(opcije?: unknown) => Promise<void>>().mockResolvedValue(undefined),
}));

vi.mock('./identitet.js', () => ({
  dohvatiAuthToken: () => 'sesija.test',
  jeRegistriranKorisnik: () => stanje.registriran,
  spremiSesijskiToken: vi.fn(),
  zapocniAuthPrijelaz: () => () => {},
}));

vi.mock('./api.js', () => ({
  api: (...args: unknown[]) => stanje.api(...args),
}));

vi.mock('./socket.js', () => ({
  osvjeziSocketIdentitet: vi.fn(),
}));

vi.mock('./stanje-profila.svelte.js', () => ({
  invalidirajProfil: () => stanje.invalidirajProfil(),
  osigurajProfil: (opcije?: unknown) => stanje.osigurajProfil(opcije),
}));

vi.mock('./stanje-naslovnica.svelte.js', () => ({
  invalidirajNaslovnicaSazetak: () => stanje.invalidirajNaslovnica(),
  osigurajNaslovnicaSazetak: (opcije?: unknown) => stanje.osigurajNaslovnica(opcije),
}));

import { osigurajMigracijuGostIzazovaDana } from './auth-sesija.js';

describe('migracija gostujućeg Izazova dana', () => {
  beforeEach(() => {
    stanje.registriran = true;
    stanje.api.mockReset();
    stanje.invalidirajProfil.mockReset();
    stanje.osigurajProfil.mockReset().mockResolvedValue(undefined);
    stanje.invalidirajNaslovnica.mockReset();
    stanje.osigurajNaslovnica.mockReset().mockResolvedValue(undefined);
  });

  it('nakon isplate 200 XP osvježava profil i sažetak naslovnice', async () => {
    stanje.api.mockResolvedValue({
      ok: true,
      xpStvarnoDodijeljeno: 200,
      vecMigrirano: false,
    });

    await expect(osigurajMigracijuGostIzazovaDana()).resolves.toBe(true);

    expect(stanje.invalidirajProfil).toHaveBeenCalledTimes(1);
    expect(stanje.osigurajProfil).toHaveBeenCalledWith({ forsaj: true });
    expect(stanje.invalidirajNaslovnica).toHaveBeenCalledTimes(1);
    expect(stanje.osigurajNaslovnica).toHaveBeenCalledWith({ forsaj: true });
  });

  it('ne dira prikaz kad migracija nije dodijelila XP', async () => {
    stanje.api.mockResolvedValue({
      ok: true,
      xpStvarnoDodijeljeno: 0,
      vecMigrirano: true,
    });

    await expect(osigurajMigracijuGostIzazovaDana()).resolves.toBe(true);

    expect(stanje.invalidirajProfil).not.toHaveBeenCalled();
    expect(stanje.osigurajProfil).not.toHaveBeenCalled();
    expect(stanje.invalidirajNaslovnica).not.toHaveBeenCalled();
    expect(stanje.osigurajNaslovnica).not.toHaveBeenCalled();
  });
});
