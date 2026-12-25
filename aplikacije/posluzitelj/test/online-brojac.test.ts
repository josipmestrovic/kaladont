import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { randomUUID } from 'node:crypto';
import type { StanjeOnlineLjudi, StanjeReda } from 'zajednicko';
import { izgradiPosluzitelj, type Posluzitelj } from '../src/server.js';

let posluzitelj: Posluzitelj;
let adresa: string;

beforeAll(async () => {
  posluzitelj = await izgradiPosluzitelj({
    socketOgranicenja: { handshakePoIpMinuti: 1_000 },
    popunaBotovima: { troboj: false },
  });
  await posluzitelj.app.listen({ port: 0, host: '127.0.0.1' });
  const podaci = posluzitelj.app.server.address();
  adresa = `http://127.0.0.1:${typeof podaci === 'object' && podaci ? podaci.port : 0}`;
});

afterAll(async () => {
  await posluzitelj?.zaustavi();
});

function spoji(token = `gost.${randomUUID().replaceAll('-', '')}`): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(adresa, { auth: { token }, forceNew: true, reconnection: false });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

function udji(socket: ClientSocket): Promise<StanjeReda> {
  return new Promise((resolve) => {
    socket.emit('red:udji', { mod: 'tri_igraca', pravila: 'klasicni' }, resolve);
  });
}

function cekajOnline(socket: ClientSocket, ocekivano: number, timeoutMs = 3_000): Promise<number> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('online:stanje', slusac);
      reject(new Error(`Nema online:stanje=${ocekivano}`));
    }, timeoutMs);
    const slusac = (payload: StanjeOnlineLjudi) => {
      if (payload.onlineLjudi !== ocekivano) return;
      clearTimeout(timer);
      socket.off('online:stanje', slusac);
      resolve(payload.onlineLjudi);
    };
    socket.on('online:stanje', slusac);
  });
}

describe('online brojač', () => {
  it('broji jedinstvene ljude i ne uključuje botove iz fonda', async () => {
    const prvi = await spoji();
    try {
      const stanje = await udji(prvi);
      expect(stanje.onlineLjudi).toBe(1);
      const drugiOnline = cekajOnline(prvi, 2);
      const drugi = await spoji();
      expect(await drugiOnline).toBe(2);
      const nakonUlaska = await udji(drugi);
      expect(nakonUlaska.onlineLjudi).toBe(2);
      const nakonIzlaska = cekajOnline(prvi, 1);
      drugi.disconnect();
      expect(await nakonIzlaska).toBe(1);
    } finally {
      prvi.emit('red:izadji');
      prvi.disconnect();
    }
  });

  it('RS-18: zamjena veze istog igracId ostavlja broj 1 bez dvostrukog brojanja', async () => {
    const token = `gost.${randomUUID().replaceAll('-', '')}`;
    const prva = await spoji(token);
    const vidjeni: number[] = [];
    prva.on('online:stanje', (payload: StanjeOnlineLjudi) => {
      vidjeni.push(payload.onlineLjudi);
    });
    prva.on('red:stanje', (stanje: StanjeReda) => {
      if (typeof stanje.onlineLjudi === 'number') vidjeni.push(stanje.onlineLjudi);
    });
    try {
      const pocetno = await udji(prva);
      expect(pocetno.onlineLjudi).toBe(1);
      const odjavaStare = new Promise<void>((resolve) => prva.once('disconnect', () => resolve()));
      const zamjenska = await spoji(token);
      zamjenska.on('online:stanje', (payload: StanjeOnlineLjudi) => {
        vidjeni.push(payload.onlineLjudi);
      });
      await odjavaStare;
      const nakonZamjene = await udji(zamjenska);
      expect(nakonZamjene.onlineLjudi).toBe(1);
      expect(vidjeni.every((broj) => broj === 1)).toBe(true);
      expect(vidjeni).not.toContain(2);
      zamjenska.emit('red:izadji');
      zamjenska.disconnect();
    } finally {
      prva.disconnect();
    }
  });
});
