import { describe, expect, it } from 'vitest';
import { stranicaKolekcije, type StavkaKolekcije } from '../src/profil/paginacija-kolekcije.js';

const slova: StavkaKolekcije[] = [
  { kljuc: 'imenica:dar', rijec: 'dar' },
  { kljuc: 'imenica:ćar', rijec: 'ćar' },
  { kljuc: 'imenica:car', rijec: 'car' },
  { kljuc: 'imenica:čar', rijec: 'čar' },
];

const lukovi: StavkaKolekcije[] = [
  { kljuc: 'imenica:luk', rijec: 'luk' },
  { kljuc: 'glagol:luk', rijec: 'luk' },
];

describe('stranica kolekcije', () => {
  it('nakon č ne preskače ć ni d', () => {
    const prva = stranicaKolekcije(slova, 2, null);
    expect(prva.rijeci).toEqual(['car', 'čar']);
    expect(prva.imaJos).toBe(true);
    expect(prva.sljedeciCursor).toEqual({ rijec: 'čar', kljuc: 'imenica:čar' });

    const druga = stranicaKolekcije(slova, 2, prva.sljedeciCursor);
    expect(druga.rijeci).toEqual(['ćar', 'dar']);
    expect(druga.imaJos).toBe(false);
  });

  it('istu osnovnu riječ s dva ključa ne guta na granici stranice', () => {
    const prva = stranicaKolekcije(lukovi, 1, null);
    expect(prva.rijeci).toEqual(['luk']);
    expect(prva.sljedeciCursor).toEqual({ rijec: 'luk', kljuc: 'glagol:luk' });

    const druga = stranicaKolekcije(lukovi, 1, prva.sljedeciCursor);
    expect(druga.rijeci).toEqual(['luk']);
    expect(druga.imaJos).toBe(false);
    expect(druga.sljedeciCursor).toBeNull();
  });
});
