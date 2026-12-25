import { describe, expect, it } from 'vitest';
import {
  cuvaUlazniRasporedSjedala,
  jeKontekstBezTimeraPoteza,
  jeTutorialKorak,
  koristiClientReady,
  odgodaPrikazaRezultataMs,
  TUTORIAL_KORACI,
  TUTORIAL_POCETNA_RIJEC,
  TUTORIAL_PRVI_POTEZ_PRIJEDLOZI,
  PORUKE,
} from '../src/index.js';

describe('tutorial konstante i kontekst', () => {
  it('drži početnu riječ suh i popis koraka lijevka', () => {
    expect(TUTORIAL_POCETNA_RIJEC).toBe('suh');
    expect(TUTORIAL_KORACI).toEqual([
      'avatar',
      'unos',
      'predaja',
      'cestitka',
      'prilika',
      'ispadanje',
      'zavrsetak',
    ]);
    expect(jeTutorialKorak('avatar')).toBe(true);
    expect(jeTutorialKorak('predaja')).toBe(true);
    expect(jeTutorialKorak('preskoci')).toBe(false);
    expect(TUTORIAL_PRVI_POTEZ_PRIJEDLOZI.every((rijec) => rijec.startsWith('uh'))).toBe(true);
    expect(PORUKE.tutorialAvatar).toBe('Ovo si ti. Uvijek sjediš prvi s lijeve strane.');
    expect(PORUKE.tutorialPrilika('ranč', 'megabajt')).toBe(
      'Igrač prije tebe je rekao ranč. Pošto je tutorial, pomoći ćemo ti — ako napišeš megabajt, izbacit ćeš ga!',
    );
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
