import { describe, expect, it } from 'vitest';
import { akcijaPuneVerzije, jeNavigacijaOtkazana, nacinPuneVerzije, umotajOtkazNavigacije } from './nova-verzija.js';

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

describe('akcijaPuneVerzije', () => {
  it('otkazan izlazak ne učitava, a povratak na naslovnicu ide punim hrefom', () => {
    expect(akcijaPuneVerzije({
      nacin: 'href',
      otkazano: true,
      povratakNaNaslovnicu: false,
      href: 'https://kaladont.hr/red',
    })).toBeNull();
    expect(akcijaPuneVerzije({
      nacin: 'reload',
      otkazano: false,
      povratakNaNaslovnicu: true,
      href: 'https://kaladont.hr/red',
    })).toEqual({ vrsta: 'href', href: 'https://kaladont.hr/', zamijeni: true });
    expect(akcijaPuneVerzije({
      nacin: 'href',
      otkazano: false,
      povratakNaNaslovnicu: false,
      href: 'https://kaladont.hr/red',
    })).toEqual({ vrsta: 'href', href: 'https://kaladont.hr/red', zamijeni: false });
    expect(akcijaPuneVerzije({
      nacin: 'reload',
      otkazano: false,
      povratakNaNaslovnicu: false,
      href: 'https://kaladont.hr/red',
    })).toEqual({ vrsta: 'reload' });
  });
});

describe('umotajOtkazNavigacije', () => {
  it('pamti otkaz odmah, prije microtaska', () => {
    const nav = { cancel: () => undefined };
    umotajOtkazNavigacije(nav);
    expect(jeNavigacijaOtkazana()).toBe(false);
    nav.cancel();
    expect(jeNavigacijaOtkazana()).toBe(true);
  });
});
