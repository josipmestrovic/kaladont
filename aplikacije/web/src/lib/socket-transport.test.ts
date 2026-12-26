import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type SocketOpcije = {
  autoConnect?: boolean;
  transports?: string[];
  tryAllTransports?: boolean;
  timeout?: number;
  rememberUpgrade?: boolean;
};

type Handler = (...args: unknown[]) => void;

const ioMock = vi.fn();

vi.mock('socket.io-client', () => ({
  io: (...args: unknown[]) => ioMock(...args),
}));

vi.mock('./stanje-veze.svelte.js', () => {
  const stanjeVeze: {
    stanje: string;
    kod: string | null;
    poruka: string | null;
    brojPokusaja: number;
    zadnjaPromjenaMs: number;
    partijaNedostupna: boolean;
    obavijestIstekaSesije: boolean;
    spremnostPartije: string;
  } = {
    stanje: 'nepoznato',
    kod: null,
    poruka: null,
    brojPokusaja: 0,
    zadnjaPromjenaMs: 0,
    partijaNedostupna: false,
    obavijestIstekaSesije: false,
    spremnostPartije: 'spremna',
  };
  return {
    stanjeVeze,
    postaviStanjeVeze: (
      stanje: string,
      kod: string | null = null,
      poruka: string | null = null,
    ) => {
      stanjeVeze.stanje = stanje;
      stanjeVeze.kod = kod;
      stanjeVeze.poruka = poruka;
    },
    dohvatiStanjeVeze: () => stanjeVeze,
    oznaciPartijuDostupnom: () => {},
  };
});

function stvoriLazniSocket(opcije: SocketOpcije) {
  const socketSlusatelji = new Map<string, Handler[]>();
  const managerSlusatelji = new Map<string, Handler[]>();

  const dodaj = (mapa: Map<string, Handler[]>, dogadaj: string, handler: Handler) => {
    const popis = mapa.get(dogadaj) ?? [];
    popis.push(handler);
    mapa.set(dogadaj, popis);
  };

  const ukloni = (mapa: Map<string, Handler[]>, dogadaj: string, handler?: Handler) => {
    if (!handler) {
      mapa.delete(dogadaj);
      return;
    }
    mapa.set(
      dogadaj,
      (mapa.get(dogadaj) ?? []).filter((stavka) => stavka !== handler),
    );
  };

  const emitiraj = (mapa: Map<string, Handler[]>, dogadaj: string, ...args: unknown[]) => {
    for (const handler of [...(mapa.get(dogadaj) ?? [])]) handler(...args);
  };

  const manager = {
    opts: opcije,
    on: (dogadaj: string, handler: Handler) => {
      dodaj(managerSlusatelji, dogadaj, handler);
      return manager;
    },
    reconnection: vi.fn(),
  };

  const socket = {
    connected: false,
    io: manager,
    auth: undefined as unknown,
    sendBuffer: [] as unknown[],
    receiveBuffer: [] as unknown[],
    connect: vi.fn(),
    disconnect: vi.fn(),
    on: (dogadaj: string, handler: Handler) => {
      dodaj(socketSlusatelji, dogadaj, handler);
      return socket;
    },
    once: (dogadaj: string, handler: Handler) => {
      const omot: Handler = (...args) => {
        ukloni(socketSlusatelji, dogadaj, omot);
        handler(...args);
      };
      dodaj(socketSlusatelji, dogadaj, omot);
      return socket;
    },
    off: (dogadaj: string, handler?: Handler) => {
      ukloni(socketSlusatelji, dogadaj, handler);
      return socket;
    },
    emitirajConnectError: (greska: Error & { data?: { kod?: string } }) => {
      emitiraj(socketSlusatelji, 'connect_error', greska);
    },
  };

  return socket;
}

describe('Socket.IO transport (#185)', () => {
  let pohrana: Map<string, string>;

  beforeEach(() => {
    vi.resetModules();
    ioMock.mockReset();
    pohrana = new Map([['kaladont_sesijski_token', 'sesija.test']]);
    vi.stubGlobal('localStorage', {
      getItem: (kljuc: string) => pohrana.get(kljuc) ?? null,
      setItem: (kljuc: string, vrijednost: string) => {
        pohrana.set(kljuc, vrijednost);
      },
      removeItem: (kljuc: string) => {
        pohrana.delete(kljuc);
      },
    });
    ioMock.mockImplementation((_adresa: unknown, opcije: SocketOpcije) => stvoriLazniSocket(opcije));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function ucitajSocketModul() {
    return import('./socket.js');
  }

  function zadnjeOpcije(): SocketOpcije {
    const poziv = ioMock.mock.calls.at(-1);
    expect(poziv).toBeDefined();
    return poziv![1] as SocketOpcije;
  }

  it('dohvatiSocket() šalje WebSocket-first transports i tryAllTransports', async () => {
    const { dohvatiSocket } = await ucitajSocketModul();
    dohvatiSocket();

    expect(ioMock).toHaveBeenCalledTimes(1);
    expect(zadnjeOpcije().transports).toEqual(['websocket', 'polling']);
    expect(zadnjeOpcije().tryAllTransports).toBe(true);
  });

  it('zadržava autoConnect false, singleton i zadani timeout', async () => {
    const { dohvatiSocket } = await ucitajSocketModul();
    const prvi = dohvatiSocket();
    const drugi = dohvatiSocket();

    expect(drugi).toBe(prvi);
    expect(ioMock).toHaveBeenCalledTimes(1);
    expect(zadnjeOpcije().autoConnect).toBe(false);
    expect(zadnjeOpcije().timeout).toBeUndefined();
    expect(zadnjeOpcije().rememberUpgrade).toBeUndefined();
  });

  it.each(['SESIJA_ISTEKLA', 'NEVALJAN_TOKEN', 'DRUGA_KARTICA'] as const)(
    'aplikacijski connect_error %s ne mijenja transports niti pokreće fallback',
    async (kod) => {
      const { dohvatiSocket } = await ucitajSocketModul();
      const socket = dohvatiSocket() as unknown as ReturnType<typeof stvoriLazniSocket>;
      const opcijePrije = zadnjeOpcije();
      const transportsPrije = [...(opcijePrije.transports ?? [])];

      socket.emitirajConnectError(
        Object.assign(new Error(`auth:${kod}`), { data: { kod } }),
      );

      expect(ioMock).toHaveBeenCalledTimes(1);
      expect(zadnjeOpcije().transports).toEqual(['websocket', 'polling']);
      expect(zadnjeOpcije().transports).toEqual(transportsPrije);
      expect(zadnjeOpcije().tryAllTransports).toBe(true);
      expect(socket.io.opts.transports).toEqual(['websocket', 'polling']);
      expect(socket.io.opts.tryAllTransports).toBe(true);
    },
  );
});
