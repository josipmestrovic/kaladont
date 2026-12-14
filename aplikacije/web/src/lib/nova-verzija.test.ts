import { describe, expect, it } from 'vitest';
import { hrefPuneVerzije } from './nova-verzija.js';

const trenutno = 'https://kaladont.hr/red?mod=tri_igraca&pravila=klasicni';

describe('hrefPuneVerzije', () => {
  it('puni reload ide na novu adresu kad je verzija svježa', () => {
    expect(hrefPuneVerzije({
      novaVerzija: true,
      willUnload: false,
      odrediste: 'https://kaladont.hr/',
      trenutno,
    })).toBe('https://kaladont.hr/');
  });

  it('isti dokument i odlazak iz stranice ostavlja klijentsku navigaciju', () => {
    expect(hrefPuneVerzije({
      novaVerzija: true,
      willUnload: false,
      odrediste: `${trenutno}#vrh`,
      trenutno,
    })).toBeNull();
    expect(hrefPuneVerzije({
      novaVerzija: true,
      willUnload: true,
      odrediste: 'https://kaladont.hr/',
      trenutno,
    })).toBeNull();
    expect(hrefPuneVerzije({
      novaVerzija: false,
      willUnload: false,
      odrediste: 'https://kaladont.hr/',
      trenutno,
    })).toBeNull();
  });
});
