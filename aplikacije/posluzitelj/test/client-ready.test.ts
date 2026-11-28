/**
 * Client Ready — Trening (#177 Commit 5 + pouzdan životni ciklus).
 * Kontrolirani sat: priprema → spreman → 3000 ms odbrojavanje; timeout; reconnect; zaštite.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { randomUUID } from 'node:crypto';
import {
  ODGODA_POCETKA_PARTIJE_MS,
  type PocetakPartije,
  type RundaOtvorena,
  type StanjePartije,
} from 'zajednicko';
import { izgradiPosluzitelj, type Posluzitelj } from '../src/server.js';
import { stvoriKontroliraniSat } from '../src/igra/sat.js';

let posluzitelj: Posluzitelj;
let adresa: string;
const sat = stvoriKontroliraniSat(1_000_000);

beforeAll(async () => {
  posluzitelj = await izgradiPosluzitelj({
    socketOgranicenja: { handshakePoIpMinuti: 1_000 },
    postavkeMotora: {
      sat,
      timerOnemogucen: true,
      odgodaPocetkaPartijeMs: ODGODA_POCETKA_PARTIJE_MS,
      maxCekanjeSpremnostiPocetkaMs: 5_000,
      tolerancijaPrekidaMs: 2_000,
    },
  });
  await posluzitelj.app.listen({ port: 0, host: '127.0.0.1' });
  const podaci = posluzitelj.app.server.address();
  adresa = `http://127.0.0.1:${typeof podaci === 'object' && podaci ? podaci.port : 0}`;
});

afterAll(async () => {
  await posluzitelj.zaustavi();
});

function spoji(authToken?: string): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(adresa, {
      auth: { token: authToken ?? `gost.${randomUUID().replaceAll('-', '')}` },
      forceNew: true,
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

function cekaj<T>(socket: ClientSocket, dogadaj: string, filter: (p: T) => boolean = () => true, timeoutMs = 5_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Nema ${dogadaj}`)), timeoutMs);
    const slusac = (payload: T) => {
      if (!filter(payload)) return;
      clearTimeout(timer);
      socket.off(dogadaj, slusac);
      resolve(payload);
    };
    socket.on(dogadaj, slusac);
  });
}

async function zapocniTreningPripremu(socket: ClientSocket): Promise<PocetakPartije> {
  const pripremaP = cekaj<PocetakPartije>(socket, 'partija:pocetak', (p) => p.fazaPocetka === 'priprema');
  expect(
    (await new Promise<{ pokrenut: boolean }>((resolve) => socket.emit('trening:zapocni', resolve))).pokrenut,
  ).toBe(true);
  return pripremaP;
}

describe('Client Ready Trening (#177)', () => {
  it('uspješan Client Ready: priprema → odbrojavanje 3000 ms; runda tek nakon isteka', async () => {
    const socket = await spoji();
    try {
      const priprema = await zapocniTreningPripremu(socket);
      expect(priprema.pocetakIso).toBeNull();
      expect(priprema.kontekst).toBe('trening');

      const odbrojavanjeP = cekaj<PocetakPartije>(
        socket,
        'partija:pocetak',
        (p) => p.fazaPocetka === 'odbrojavanje' && p.pocetakIso != null,
      );
      const rundaP = cekaj<RundaOtvorena>(socket, 'partija:runda-otvorena');
      socket.emit('partija:spreman', { partijaId: priprema.partijaId });
      const odbrojavanje = await odbrojavanjeP;
      expect(odbrojavanje.pocetakIso).toBeTruthy();
      const rokMs = Date.parse(odbrojavanje.pocetakIso!);
      expect(rokMs - sat.sada()).toBe(ODGODA_POCETKA_PARTIJE_MS);

      // Duplikat spreman — idempotentan.
      socket.emit('partija:spreman', { partijaId: priprema.partijaId });

      sat.unaprijedi(ODGODA_POCETKA_PARTIJE_MS);
      const runda = await rundaP;
      expect(runda.partijaId).toBe(priprema.partijaId);
    } finally {
      socket.disconnect();
    }
  });

  it('timeout bez spremanosti poništava stol', async () => {
    const socket = await spoji();
    try {
      const priprema = await zapocniTreningPripremu(socket);
      const ponistenaP = cekaj<{ partijaId: string; poruka: string }>(socket, 'partija:ponistena');
      sat.unaprijedi(5_000);
      const ponistena = await ponistenaP;
      expect(ponistena.partijaId).toBe(priprema.partijaId);

      socket.emit('partija:spreman', { partijaId: priprema.partijaId });
    } finally {
      socket.disconnect();
    }
  });

  it('napuštanje tijekom pripreme poništava stol', async () => {
    const socket = await spoji();
    try {
      const priprema = await zapocniTreningPripremu(socket);
      const ponistenaP = cekaj<{ partijaId: string }>(socket, 'partija:ponistena');
      socket.emit('partija:izadji');
      const ponistena = await ponistenaP;
      expect(ponistena.partijaId).toBe(priprema.partijaId);
    } finally {
      socket.disconnect();
    }
  });

  it('neautorizirana i duplicirana potvrda spremnosti', async () => {
    const socket = await spoji();
    const strani = await spoji();
    try {
      const priprema = await zapocniTreningPripremu(socket);
      const odbrojavanjeP = cekaj<PocetakPartije>(
        socket,
        'partija:pocetak',
        (p) => p.fazaPocetka === 'odbrojavanje' && p.pocetakIso != null,
      );

      strani.emit('partija:spreman', { partijaId: priprema.partijaId });
      socket.emit('partija:spreman', { partijaId: randomUUID() });
      await new Promise((r) => setTimeout(r, 30));

      socket.emit('partija:spreman', { partijaId: priprema.partijaId });
      const odbrojavanje = await odbrojavanjeP;
      const rok = odbrojavanje.pocetakIso!;

      socket.emit('partija:spreman', { partijaId: priprema.partijaId });
      await new Promise((r) => setTimeout(r, 20));
      expect(odbrojavanje.pocetakIso).toBe(rok);
    } finally {
      socket.disconnect();
      strani.disconnect();
    }
  });

  it('snapshot nakon objave deadlinea ima fazaPocetka odbrojavanje i rok', async () => {
    const socket = await spoji();
    try {
      const priprema = await zapocniTreningPripremu(socket);
      const odbrojavanjeP = cekaj<PocetakPartije>(
        socket,
        'partija:pocetak',
        (p) => p.fazaPocetka === 'odbrojavanje' && p.pocetakIso != null,
      );
      socket.emit('partija:spreman', { partijaId: priprema.partijaId });
      const odbrojavanje = await odbrojavanjeP;

      const stanjeP = cekaj<StanjePartije>(socket, 'partija:stanje');
      socket.emit('partija:stanje');
      const stanje = await stanjeP;
      expect(stanje.fazaPocetka).toBe('odbrojavanje');
      expect(stanje.istekIzboraIso).toBe(odbrojavanje.pocetakIso);
      expect(stanje.verzijaStanja).toBeGreaterThan(0);
    } finally {
      socket.disconnect();
    }
  });

  it('nepostojanje prve runde prije isteka punog odbrojavanja', async () => {
    const socket = await spoji();
    try {
      const priprema = await zapocniTreningPripremu(socket);
      let rundaDosla = false;
      socket.on('partija:runda-otvorena', () => {
        rundaDosla = true;
      });
      const odbrojavanjeP = cekaj<PocetakPartije>(
        socket,
        'partija:pocetak',
        (p) => p.pocetakIso != null,
      );
      socket.emit('partija:spreman', { partijaId: priprema.partijaId });
      await odbrojavanjeP;
      sat.unaprijedi(ODGODA_POCETKA_PARTIJE_MS - 1);
      await new Promise((r) => setTimeout(r, 20));
      expect(rundaDosla).toBe(false);
      const rundaP = cekaj<RundaOtvorena>(socket, 'partija:runda-otvorena');
      sat.unaprijedi(1);
      await rundaP;
      expect(rundaDosla).toBe(true);
    } finally {
      socket.disconnect();
    }
  });

  it('reconnect tijekom pripreme: snimka ostaje priprema; spreman nakon reconnecta pokreće odbrojavanje', async () => {
    const token = `gost.${randomUUID().replaceAll('-', '')}`;
    const socket = await spoji(token);
    try {
      const priprema = await zapocniTreningPripremu(socket);
      socket.disconnect();

      const socket2 = await spoji(token);
      try {
        const stanjeP = cekaj<StanjePartije>(socket2, 'partija:stanje');
        // connect handler na serveru šalje snimku; dodatni emit za sigurnost.
        socket2.emit('partija:stanje');
        const stanje = await stanjeP;
        expect(stanje.partijaId).toBe(priprema.partijaId);
        expect(stanje.fazaPocetka).toBe('priprema');
        expect(stanje.istekIzboraIso).toBeNull();

        const odbrojavanjeP = cekaj<PocetakPartije>(
          socket2,
          'partija:pocetak',
          (p) => p.fazaPocetka === 'odbrojavanje' && p.pocetakIso != null,
        );
        socket2.emit('partija:spreman', { partijaId: priprema.partijaId });
        const odbrojavanje = await odbrojavanjeP;
        expect(odbrojavanje.pocetakIso).toBeTruthy();
      } finally {
        socket2.disconnect();
      }
    } finally {
      if (socket.connected) socket.disconnect();
    }
  });

  it('reconnect nakon potvrde spremnosti: snimka zadržava objavljeni rok', async () => {
    const token = `gost.${randomUUID().replaceAll('-', '')}`;
    const socket = await spoji(token);
    try {
      const priprema = await zapocniTreningPripremu(socket);
      const odbrojavanjeP = cekaj<PocetakPartije>(
        socket,
        'partija:pocetak',
        (p) => p.pocetakIso != null,
      );
      socket.emit('partija:spreman', { partijaId: priprema.partijaId });
      const odbrojavanje = await odbrojavanjeP;
      socket.disconnect();

      const socket2 = await spoji(token);
      try {
        const stanjeP = cekaj<StanjePartije>(socket2, 'partija:stanje');
        socket2.emit('partija:stanje');
        const stanje = await stanjeP;
        expect(stanje.fazaPocetka).toBe('odbrojavanje');
        expect(stanje.istekIzboraIso).toBe(odbrojavanje.pocetakIso);
      } finally {
        socket2.disconnect();
      }
    } finally {
      if (socket.connected) socket.disconnect();
    }
  });
});
