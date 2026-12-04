import { describe, expect, it, vi } from 'vitest';
import {
  pricekajSocketSpajanje,
  pripremiSocketAutorizaciju,
  smijeOporavitiSocketSesiju,
  SocketSpajanjeOtkazanoError,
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

  it('otkaz prije connecta razrješava čekanje i čisti privremene listenere', async () => {
    const slusatelji = new Map<string, Set<(...arg: never[]) => void>>();
    const socket = {
      connected: false,
      connect: vi.fn(),
      disconnect: vi.fn(),
      registrirajSlusatelje: vi.fn((dogadaji) => {
        const parovi = [
          ['connect', dogadaji.priSpajanju],
          ['connect_error', dogadaji.priGresci],
          ['disconnect', dogadaji.priPrekidu],
        ] as const;
        for (const [dogadaj, slusatelj] of parovi) {
          const skup = slusatelji.get(dogadaj) ?? new Set();
          skup.add(slusatelj);
          slusatelji.set(dogadaj, skup);
        }
        return () => {
          for (const [dogadaj, slusatelj] of parovi) {
            slusatelji.get(dogadaj)?.delete(slusatelj);
          }
        };
      }),
    };
    const kontroler = new AbortController();
    const cekanje = pricekajSocketSpajanje(socket, kontroler.signal);

    for (const dogadaj of ['connect', 'connect_error', 'disconnect']) {
      expect(slusatelji.get(dogadaj)?.size).toBe(1);
    }
    kontroler.abort();

    await expect(cekanje).rejects.toBeInstanceOf(SocketSpajanjeOtkazanoError);
    expect(socket.disconnect).toHaveBeenCalledTimes(1);
    for (const dogadaj of ['connect', 'connect_error', 'disconnect']) {
      expect(slusatelji.get(dogadaj)?.size).toBe(0);
    }
  });

  it('otkaz tijekom čekanja na auth token ne blokira noviji pokušaj', async () => {
    let otpustiStariToken: (token: string) => void = () => {};
    const kontroler = new AbortController();
    const stari = pripremiSocketAutorizaciju({
      osigurajToken: () =>
        new Promise<string>((resolve) => {
          otpustiStariToken = resolve;
        }),
      dohvatiTrenutniToken: () => 'sesija.nova',
      spoji: vi.fn(),
      jeJosAktivno: () => false,
      signal: kontroler.signal,
    });
    kontroler.abort();
    await expect(stari).rejects.toBeInstanceOf(SocketSpajanjeOtkazanoError);

    const spoji = vi.fn();
    await expect(
      pripremiSocketAutorizaciju({
        osigurajToken: async () => 'sesija.nova',
        dohvatiTrenutniToken: () => 'sesija.nova',
        spoji,
        jeJosAktivno: () => true,
      }),
    ).resolves.toMatchObject({ token: 'sesija.nova' });
    expect(spoji).toHaveBeenCalledTimes(1);

    otpustiStariToken('sesija.stara');
    await Promise.resolve();
  });
});
