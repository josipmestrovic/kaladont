import { describe, expect, it } from 'vitest';
import { nacinPuneVerzije, smijePunoUcitati } from './nova-verzija.js';

const trenutno = 'https://kaladont.hr/red?mod=tri_igraca&pravila=klasicni';

describe('nacinPuneVerzije', () => {
  it('link ide na novu adresu, a popstate traži reload', () => {
    expect(nacinPuneVerzije({
      novaVerzija: true,
      willUnload: false,
      tip: 'link',
      odrediste: 'https://kaladont.hr/',
      trenutno,
    })).toBe('href');
    expect(nacinPuneVerzije({
      novaVerzija: true,
      willUnload: false,
      tip: 'popstate',
      odrediste: 'https://kaladont.hr/',
      trenutno,
    })).toBe('reload');
  });

  it('isti dokument i odlazak iz stranice ostavlja klijentsku navigaciju', () => {
    expect(nacinPuneVerzije({
      novaVerzija: true,
      willUnload: false,
      tip: 'link',
      odrediste: `${trenutno}#vrh`,
      trenutno,
    })).toBeNull();
    expect(nacinPuneVerzije({
      novaVerzija: true,
      willUnload: true,
      tip: 'leave',
      odrediste: 'https://kaladont.hr/',
      trenutno,
    })).toBeNull();
    expect(nacinPuneVerzije({
      novaVerzija: false,
      willUnload: false,
      tip: 'goto',
      odrediste: 'https://kaladont.hr/',
      trenutno,
    })).toBeNull();
  });
});

describe('smijePunoUcitati', () => {
  it('ne učitava ako je izlazak otkazan ili povratak ide na naslovnicu', () => {
    expect(smijePunoUcitati({ nacin: 'href', otkazano: true, povratakNaNaslovnicu: false })).toBe(false);
    expect(smijePunoUcitati({ nacin: 'reload', otkazano: false, povratakNaNaslovnicu: true })).toBe(false);
    expect(smijePunoUcitati({ nacin: 'href', otkazano: false, povratakNaNaslovnicu: false })).toBe(true);
    expect(smijePunoUcitati({ nacin: 'reload', otkazano: false, povratakNaNaslovnicu: false })).toBe(true);
  });
});
