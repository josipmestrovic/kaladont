/**
 * Client Ready — Trening (#177 Commit 5).
 * Kontrolirani sat: priprema → spreman → 3000 ms odbrojavanje; timeout; idempotencija.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { randomUUID } from 'node:crypto';
import { ODGODA_POCETKA_PARTIJE_MS, type PocetakPartije, type RundaOtvorena } from 'zajednicko';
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
    },
  });
  await posluzitelj.app.listen({ port: 0, host: '127.0.0.1' });
  const podaci = posluzitelj.app.server.address();
  adresa = `http://127.0.0.1:${typeof podaci === 'object' && podaci ? podaci.port : 0}`;
});

afterAll(async () => {
  await posluzitelj.zaustavi();
});

function spoji(): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(adresa, {
      auth: { token: `gost.${randomUUID().replaceAll('-', '')}` },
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

describe('Client Ready Trening (#177 Commit 5)', () => {
  it('priprema bez roka; spreman → odbrojavanje 3000 ms; runda tek nakon isteka', async () => {
    const socket = await spoji();
    try {
      const pripremaP = cekaj<PocetakPartije>(socket, 'partija:pocetak', (p) => p.fazaPocetka === 'priprema');
      const potvrda = await new Promise<{ pokrenut: boolean }>((resolve) => {
        socket.emit('trening:zapocni', resolve);
      });
      expect(potvrda.pokrenut).toBe(true);
      const priprema = await pripremaP;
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
      const pripremaP = cekaj<PocetakPartije>(socket, 'partija:pocetak', (p) => p.fazaPocetka === 'priprema');
      const ponistenaP = cekaj<{ partijaId: string; poruka: string }>(socket, 'partija:ponistena');
      expect(
        (await new Promise<{ pokrenut: boolean }>((resolve) => socket.emit('trening:zapocni', resolve))).pokrenut,
      ).toBe(true);
      const priprema = await pripremaP;
      sat.unaprijedi(5_000);
      const ponistena = await ponistenaP;
      expect(ponistena.partijaId).toBe(priprema.partijaId);

      // Zakašnjeli spreman stare partije — tiho no-op (nema drugog odbrojavanja).
      socket.emit('partija:spreman', { partijaId: priprema.partijaId });
    } finally {
      socket.disconnect();
    }
  });
});
