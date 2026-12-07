import { describe, expect, it } from 'vitest';
import { procitajPostavkeTreninga } from './trening-postavke.js';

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
});
