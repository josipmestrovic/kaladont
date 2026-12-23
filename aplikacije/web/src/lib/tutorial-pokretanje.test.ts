import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  postaviNavigacijaOvisnostiZaTestove,
  resetirajNavigacijuPartijeZaTestove,
} from './navigacija-partija.js';
import { zapocniTutorialPartiju, type TutorialSocket } from './tutorial-pokretanje.js';

afterEach(() => {
  resetirajNavigacijuPartijeZaTestove();
  postaviNavigacijaOvisnostiZaTestove(null);
  vi.restoreAllMocks();
});

function mockSocket(connected = true) {
  const connectHandleri = new Set<() => void>();
  let potvrdaStarta: ((ishod: unknown) => void) | null = null;
  let potvrdaStanja: ((odgovor: { snimka: unknown }) => void) | null = null;
  const emisije: string[] = [];
  const socket: TutorialSocket = {
    connected,
    emit: ((dogadaj: string, potvrda?: unknown) => {
      emisije.push(dogadaj);
      if (dogadaj === 'tutorial:zapocni') potvrdaStarta = potvrda as (ishod: unknown) => void;
      if (dogadaj === 'partija:stanje') {
        potvrdaStanja = potvrda as (odgovor: { snimka: unknown }) => void;
      }
    }) as TutorialSocket['emit'],
    once: (_dogadaj, handler) => {
      connectHandleri.add(handler);
    },
    off: (_dogadaj, handler) => {
      connectHandleri.delete(handler);
    },
  };
  return {
    socket,
    emisije,
    potvrdiStart: (ishod: unknown) => potvrdaStarta?.(ishod),
    potvrdiStanje: (snimka: unknown) => potvrdaStanja?.({ snimka }),
    spoji: () => {
      socket.connected = true;
      for (const handler of [...connectHandleri]) handler();
    },
  };
}

describe('zapocniTutorialPartiju', () => {
  it('nakon ACK-a navigira na tutorial partiju', async () => {
    const goto = vi.fn(() => Promise.resolve());
    postaviNavigacijaOvisnostiZaTestove({
      goto,
      preloadCode: vi.fn(() => Promise.resolve()),
    });
    const mock = mockSocket();
    zapocniTutorialPartiju(mock.socket, vi.fn());
    mock.potvrdiStart({ pokrenut: true, partijaId: 'p-tut' });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/partija/p-tut', undefined));
  });

  it('otkaz prije ACK-a ne navigira i napušta kasno stvorenu partiju', async () => {
    const goto = vi.fn(() => Promise.resolve());
    postaviNavigacijaOvisnostiZaTestove({
      goto,
      preloadCode: vi.fn(() => Promise.resolve()),
    });
    const mock = mockSocket();
    const otkazi = zapocniTutorialPartiju(mock.socket, vi.fn());
    otkazi();
    mock.potvrdiStart({ pokrenut: true, partijaId: 'p-kasno' });
    await Promise.resolve();
    expect(goto).not.toHaveBeenCalled();
    expect(mock.emisije).toContain('partija:izadji');
  });

  it('otkaz tijekom navigacije prekida goto i napušta pripremu', async () => {
    const goto = vi.fn(() => new Promise<void>(() => {}));
    postaviNavigacijaOvisnostiZaTestove({
      goto,
      preloadCode: vi.fn(() => Promise.resolve()),
    });
    const mock = mockSocket();
    const otkazi = zapocniTutorialPartiju(mock.socket, vi.fn());
    mock.potvrdiStart({ pokrenut: true, partijaId: 'p-nav' });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));
    otkazi();
    expect(mock.emisije).toContain('partija:izadji');
  });

  it('uspješan odlazak na partiju ne napušta tutorial', async () => {
    const goto = vi.fn(() => Promise.resolve());
    postaviNavigacijaOvisnostiZaTestove({
      goto,
      preloadCode: vi.fn(() => Promise.resolve()),
    });
    const mock = mockSocket();
    const otkazi = zapocniTutorialPartiju(mock.socket, vi.fn());
    mock.potvrdiStart({ pokrenut: true, partijaId: 'p-ok' });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));
    otkazi({ zadrziNavigaciju: true });
    expect(mock.emisije).not.toContain('partija:izadji');
  });

  it('VEC_U_PARTIJI nastavlja postojeću tutorial partiju', async () => {
    const goto = vi.fn(() => Promise.resolve());
    postaviNavigacijaOvisnostiZaTestove({
      goto,
      preloadCode: vi.fn(() => Promise.resolve()),
    });
    const mock = mockSocket();
    zapocniTutorialPartiju(mock.socket, vi.fn());
    mock.potvrdiStart({ pokrenut: false, kod: 'VEC_U_PARTIJI', poruka: 'Već si u igri.' });
    mock.potvrdiStanje({ partijaId: 'p-stara', kontekst: 'tutorial', zavrsena: false });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith('/partija/p-stara', undefined));
  });
});
