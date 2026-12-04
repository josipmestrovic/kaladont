import { describe, expect, it } from 'vitest';
import {
  dostupniDokaziRacuna,
  tijeloDokazaRacuna,
} from './postavke-racuna.js';

describe('dokazi za postavke računa', () => {
  it('lokalni račun traži lozinku i ne izmišlja Google proof', () => {
    const racun = {
      imaLozinku: true,
      googlePovezan: false,
      nedavnaGoogleProvjera: false,
    };
    expect(dostupniDokaziRacuna(racun)).toEqual({
      lozinka: true,
      google: false,
    });
    expect(tijeloDokazaRacuna(racun)).toBeNull();
    expect(tijeloDokazaRacuna(racun, 'trenutna')).toEqual({
      lozinka: 'trenutna',
    });
  });

  it('Google-only račun dopušta dokaz samo dok je reauth svjež', () => {
    const racun = {
      imaLozinku: false,
      googlePovezan: true,
      nedavnaGoogleProvjera: true,
    };
    expect(tijeloDokazaRacuna(racun)).toEqual({});
    expect(tijeloDokazaRacuna({
      ...racun,
      nedavnaGoogleProvjera: false,
    })).toBeNull();
  });

  it('povezani račun ima oba dokumentirana dokaza bez izlaganja tajni', () => {
    const racun = {
      imaLozinku: true,
      googlePovezan: true,
      nedavnaGoogleProvjera: true,
    };
    expect(dostupniDokaziRacuna(racun)).toEqual({
      lozinka: true,
      google: true,
    });
    expect(tijeloDokazaRacuna(racun)).toEqual({});
  });
});
