import { describe, expect, it, vi } from 'vitest';
import {
  pripremiSocketAutorizaciju,
  smijeOporavitiSocketSesiju,
} from './socket-auth.js';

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

  it('ne spaja socket dok inicijalni gost token nije dostupan', async () => {
    let otkaziToken!: (token: string) => void;
    const token = new Promise<string>((resolve) => {
      otkaziToken = resolve;
    });
    const spoji = vi.fn();
    const priprema = pripremiSocketAutorizaciju({
      osigurajToken: () => token,
      dohvatiTrenutniToken: () => 'gost.spreman',
      spoji,
      jeJosAktivno: () => true,
      stvoriGeneraciju: () => 'generacija',
    });

    await Promise.resolve();
    expect(spoji).not.toHaveBeenCalled();
    otkaziToken('gost.spreman');
    await expect(priprema).resolves.toEqual({
      token: 'gost.spreman',
      authGeneracija: 'generacija',
    });
    expect(spoji).toHaveBeenCalledTimes(1);
    expect(spoji).toHaveBeenCalledWith({
      token: 'gost.spreman',
      authGeneracija: 'generacija',
    });
  });

  it('zastarjela inicijalizacija ne spaja socket s tokenom koji je zamijenjen', async () => {
    const spoji = vi.fn();
    const auth = await pripremiSocketAutorizaciju({
      osigurajToken: async () => 'gost.stari',
      dohvatiTrenutniToken: () => 'sesija.nova',
      spoji,
      jeJosAktivno: () => true,
    });

    expect(auth).toBeNull();
    expect(spoji).not.toHaveBeenCalled();
  });

  it('prekida rezultat ako se revizija promijeni tijekom handshakea', async () => {
    let aktivno = true;
    const auth = await pripremiSocketAutorizaciju({
      osigurajToken: async () => 'gost.aktivan',
      dohvatiTrenutniToken: () => 'gost.aktivan',
      spoji: async () => {
        aktivno = false;
      },
      jeJosAktivno: () => aktivno,
      stvoriGeneraciju: () => 'generacija',
    });

    expect(auth).toBeNull();
  });
});
