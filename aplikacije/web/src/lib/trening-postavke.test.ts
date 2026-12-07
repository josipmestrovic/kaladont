import { describe, expect, it } from 'vitest';
import {
  KLJUC_POSTAVKI_TRENINGA,
  pokusajSpremitiPostavkeTreninga,
  procitajPostavkeTreninga,
  ucitajPostavkeTreninga,
} from './trening-postavke.js';

describe('procitajPostavkeTreninga', () => {
  it('prima zadnji valjani odabir', () => {
    expect(procitajPostavkeTreninga('{"profil":"majstor","brojBotova":2}')).toEqual({
      profil: 'majstor',
      brojBotova: 2,
    });
  });

  it('odbija krivi JSON i staru vrijednost', () => {
    expect(procitajPostavkeTreninga('{')).toBeNull();
    expect(procitajPostavkeTreninga('{"profil":"bog","brojBotova":9}')).toBeNull();
    expect(procitajPostavkeTreninga(null)).toBeNull();
  });

  it('sprema na Pokreni i čita isti odabir', () => {
    const mem = new Map<string, string>();
    const pohrana = {
      getItem: (kljuc: string) => mem.get(kljuc) ?? null,
      setItem: (kljuc: string, vrijednost: string) => {
        mem.set(kljuc, vrijednost);
      },
    };
    pokusajSpremitiPostavkeTreninga(pohrana, { profil: 'majstor', brojBotova: 3 });
    expect(mem.get(KLJUC_POSTAVKI_TRENINGA)).toBe('{"profil":"majstor","brojBotova":3}');
    expect(ucitajPostavkeTreninga(pohrana)).toEqual({ profil: 'majstor', brojBotova: 3 });
    expect(ucitajPostavkeTreninga({ getItem: () => '{' })).toBeNull();
    expect(() => pokusajSpremitiPostavkeTreninga({
      setItem: () => {
        throw new Error('quota');
      },
    }, { profil: 'iskusni', brojBotova: 1 })).not.toThrow();
  });
});
