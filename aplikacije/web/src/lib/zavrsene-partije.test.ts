import { afterEach, describe, expect, it } from 'vitest';
import {
  jePartijaPoznatoZavrsena,
  odlukaPrikazaRutePartije,
  oznaciPartijuZavrsenom,
  resetirajZavrsenePartijeZaTestove,
} from './zavrsene-partije.js';

describe('odlukaPrikazaRutePartije (#192)', () => {
  it('zadržava rezultate kad je kraj još u storeu', () => {
    expect(
      odlukaPrikazaRutePartije({
        rutaPartijaId: 'p1',
        stanjePartijaId: 'p1',
        krajPartijaId: 'p1',
        prikaziRezultate: true,
        poznatoZavrsena: true,
      }),
    ).toBe('rezultati');
  });

  it('zadržava završni tijek (odbrojavanje) prije otkrivanja rezultata', () => {
    expect(
      odlukaPrikazaRutePartije({
        rutaPartijaId: 'p1',
        stanjePartijaId: 'p1',
        krajPartijaId: 'p1',
        prikaziRezultate: false,
        poznatoZavrsena: true,
      }),
    ).toBe('zavrsni_tijek');
  });

  it('nakon napuštanja rezultata pokazuje informativno stanje', () => {
    expect(
      odlukaPrikazaRutePartije({
        rutaPartijaId: 'p1',
        stanjePartijaId: null,
        krajPartijaId: null,
        prikaziRezultate: false,
        poznatoZavrsena: true,
      }),
    ).toBe('zavrsena_info');
  });

  it('ne tvrdi završetak samo zbog praznog stanja', () => {
    expect(
      odlukaPrikazaRutePartije({
        rutaPartijaId: 'p1',
        stanjePartijaId: null,
        krajPartijaId: null,
        prikaziRezultate: false,
        poznatoZavrsena: false,
      }),
    ).toBe('nepoznato');
  });

  it('aktivna partija ima prednost nad nepoznatim', () => {
    expect(
      odlukaPrikazaRutePartije({
        rutaPartijaId: 'p1',
        stanjePartijaId: 'p1',
        krajPartijaId: null,
        prikaziRezultate: false,
        poznatoZavrsena: false,
      }),
    ).toBe('aktivna');
  });
});

describe('oznaciPartijuZavrsenom', () => {
  afterEach(() => {
    resetirajZavrsenePartijeZaTestove();
  });

  it('bilježi potvrđeni kraj za Back / ponovni ulazak', () => {
    expect(jePartijaPoznatoZavrsena('abc')).toBe(false);
    oznaciPartijuZavrsenom('abc');
    expect(jePartijaPoznatoZavrsena('abc')).toBe(true);
  });
});
