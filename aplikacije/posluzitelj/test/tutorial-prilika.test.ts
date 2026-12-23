import { describe, expect, it } from 'vitest';
import type { RjecnikSucelje } from 'zajednicko';
import { nadjiTutorialPrilikuPool1 } from '../src/igra/tutorial-prilika.js';

function rjecnikIz(rijeci: Record<string, { grupe: string[]; nastavci?: boolean }>): RjecnikSucelje {
  const mapa = new Map(Object.entries(rijeci));
  return {
    jePostojecaRijec: (rijec) => mapa.has(rijec),
    grupeZa: (rijec) => mapa.get(rijec)?.grupe ?? [],
    postojeRijeciNa: (prefiks) => [...mapa.keys()].some((rijec) => rijec.startsWith(prefiks)),
    imaSlobodnuRijecNa: (prefiks, iskoristene) =>
      [...mapa.entries()].some(([rijec, meta]) =>
        rijec.startsWith(prefiks) && meta.grupe.every((grupa) => !iskoristene.has(grupa)),
      ),
    nasumicnaPocetnaRijec: () => null,
  };
}

describe('tutorial prilika iz Poola 1', () => {
  it('bira igrivu Pool 1 riječ koja ostavlja mrtva slova', () => {
    const rjecnik = rjecnikIz({
      uho: { grupe: ['uho'] },
      hod: { grupe: ['hod'] },
      film: { grupe: ['film'] },
      student: { grupe: ['student'] },
    });
    expect(nadjiTutorialPrilikuPool1({
      prefiks: 'uh',
      kandidati: ['uho'],
      iskoristeneGrupe: new Set(),
      rjecnik,
    })).toBe(null);
    expect(nadjiTutorialPrilikuPool1({
      prefiks: 'fi',
      kandidati: ['film', 'student'],
      iskoristeneGrupe: new Set(),
      rjecnik,
    })).toBe('film');
  });

  it('preskače već potrošenu riječ i završetak na ka', () => {
    const rjecnik = rjecnikIz({
      film: { grupe: ['film'] },
      ruka: { grupe: ['ruka'] },
    });
    expect(nadjiTutorialPrilikuPool1({
      prefiks: 'fi',
      kandidati: ['film'],
      iskoristeneGrupe: new Set(['film']),
      rjecnik,
    })).toBe(null);
    expect(nadjiTutorialPrilikuPool1({
      prefiks: 'ru',
      kandidati: ['ruka'],
      iskoristeneGrupe: new Set(),
      rjecnik,
    })).toBe(null);
  });
});
