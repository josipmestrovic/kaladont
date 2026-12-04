import { describe, expect, it } from 'vitest';
import { smijeOporavitiSocketSesiju } from './socket-auth.js';

const staraVeza = {
  tokenVeze: 'gost.stari',
  authGeneracijaVeze: 'generacija-stara',
  trenutniToken: 'gost.stari',
  authGeneracijaDogadjaja: 'generacija-stara',
  authPrijelazAktivan: false,
};

describe('Socket.IO oporavak identiteta', () => {
  it('HTTP-first: novi sesijski token sprečava oporavak starog socket događaja', () => {
    expect(smijeOporavitiSocketSesiju({
      ...staraVeza,
      trenutniToken: 'sesija.nova',
    })).toBe(false);
  });

  it('Socket-first: aktivni HTTP auth prijelaz odgađa i odbija stari događaj', () => {
    expect(smijeOporavitiSocketSesiju({
      ...staraVeza,
      authPrijelazAktivan: true,
    })).toBe(false);
  });

  it('druga kartica: zajednički localStorage s novim tokenom štiti zapis', () => {
    expect(smijeOporavitiSocketSesiju({
      ...staraVeza,
      trenutniToken: 'sesija.iz-druge-kartice',
    })).toBe(false);
  });

  it('zakašnjeli događaj stare generacije ne pokreće oporavak nove veze', () => {
    expect(smijeOporavitiSocketSesiju({
      ...staraVeza,
      authGeneracijaVeze: 'generacija-nova',
      trenutniToken: 'sesija.nova',
      authGeneracijaDogadjaja: 'generacija-stara',
    })).toBe(false);
  });

  it('stvarna istekla trenutna veza i dalje smije prijeći na gosta', () => {
    expect(smijeOporavitiSocketSesiju(staraVeza)).toBe(true);
  });
});
