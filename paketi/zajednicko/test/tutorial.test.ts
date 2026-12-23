import { describe, expect, it } from 'vitest';
import {
  cuvaUlazniRasporedSjedala,
  jeKontekstBezTimeraPoteza,
  jeTutorialKorak,
  koristiClientReady,
  odgodaPrikazaRezultataMs,
  TUTORIAL_KORACI,
  TUTORIAL_POCETNA_RIJEC,
} from '../src/index.js';

describe('tutorial konstante i kontekst', () => {
  it('drži početnu riječ suh i popis koraka lijevka', () => {
    expect(TUTORIAL_POCETNA_RIJEC).toBe('suh');
    expect(TUTORIAL_KORACI).toEqual([
      'avatar',
      'unos',
      'bot1',
      'bot2',
      'samostalno',
      'ispadanje',
      'zavrsetak',
    ]);
    expect(jeTutorialKorak('avatar')).toBe(true);
    expect(jeTutorialKorak('preskoci')).toBe(false);
  });

  it('tutorial dijeli timer, Client Ready i raspored s treningom', () => {
    expect(jeKontekstBezTimeraPoteza('tutorial')).toBe(true);
    expect(jeKontekstBezTimeraPoteza('trening')).toBe(true);
    expect(jeKontekstBezTimeraPoteza('javna')).toBe(false);
    expect(koristiClientReady('tutorial')).toBe(true);
    expect(koristiClientReady('izazov')).toBe(true);
    expect(cuvaUlazniRasporedSjedala('tutorial')).toBe(true);
    expect(cuvaUlazniRasporedSjedala('javna')).toBe(false);
    expect(odgodaPrikazaRezultataMs('tutorial')).toBe(odgodaPrikazaRezultataMs('trening'));
  });
});
