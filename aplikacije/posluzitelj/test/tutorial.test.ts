import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { randomUUID } from 'node:crypto';
import type { PocetakPartije, RundaOtvorena } from 'zajednicko';
import { izgradiPosluzitelj, type Posluzitelj } from '../src/server.js';
import { stvoriGostSesiju } from '../src/racuni/sesije.js';

let posluzitelj: Posluzitelj;
let adresa: string;

beforeAll(async () => {
  posluzitelj = await izgradiPosluzitelj({
    socketOgranicenja: { handshakePoIpMinuti: 1_000 },
    postavkeMotora: { timerOnemogucen: false, trajanjePotezaMs: 30_000 },
  });
  await posluzitelj.app.listen({ port: 0, host: '127.0.0.1' });
  const podaci = posluzitelj.app.server.address();
  adresa = `http://127.0.0.1:${typeof podaci === 'object' && podaci ? podaci.port : 0}`;
});

afterAll(async () => {
  await posluzitelj.zaustavi();
});

function spoji(token: string): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(adresa, { auth: { token }, forceNew: true });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

function cekaj<T>(socket: ClientSocket, dogadaj: string, timeoutMs = 10_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Nema događaja ${dogadaj}`)), timeoutMs);
    socket.once(dogadaj, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

describe('tutorial partija', () => {
  it('pokreće troboj bez timera, s početnom suh i čovjekom na prvom sjedalu', async () => {
    const sesija = await stvoriGostSesiju(`gost.${randomUUID().replaceAll('-', '')}`);
    const socket = await spoji(sesija.token);
    try {
      const pocetakPromise = cekaj<PocetakPartije>(socket, 'partija:pocetak');
      const potvrda = await new Promise<{ pokrenut: boolean; partijaId?: string }>((resolve) => {
        socket.emit('tutorial:zapocni', resolve);
      });
      expect(potvrda.pokrenut).toBe(true);
      const pocetak = await pocetakPromise;
      expect(pocetak.kontekst).toBe('tutorial');
      expect(pocetak.sjedala).toHaveLength(3);
      expect(pocetak.sjedala[0]?.igracId).toBe(pocetak.mojIgracId);
      expect(pocetak.trajanjePotezaSek).toBe(0);
      const rundaPromise = cekaj<RundaOtvorena>(socket, 'partija:runda-otvorena');
      socket.emit('partija:spreman', { partijaId: pocetak.partijaId });
      const runda = await rundaPromise;
      expect(runda.rijec).toBe('suh');
      expect(runda.trazenaSlova).toBe('uh');
      expect(runda.naPotezuId).toBe(pocetak.mojIgracId);
      expect(runda.istekPotezaIso).toBeNull();
    } finally {
      socket.emit('partija:izadji');
      socket.disconnect();
    }
  });
});
