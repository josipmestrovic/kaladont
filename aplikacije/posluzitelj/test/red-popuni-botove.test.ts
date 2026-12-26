import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { randomUUID } from 'node:crypto';
import { inArray } from 'drizzle-orm';
import type { PocetakPartije, PotvrdaPopuneBotovima, StanjeReda } from 'zajednicko';
import { PORUKE } from 'zajednicko';
import { izgradiPosluzitelj, type Posluzitelj } from '../src/server.js';
import { baza } from '../src/baza/klijent.js';
import { botovi, igraci } from '../src/baza/shema.js';
import { ucitajIdentiteteBotova } from '../src/bot/fond.js';

let posluzitelj: Posluzitelj;
let adresa: string;
const testniBotovi = Array.from({ length: 3 }, () => randomUUID());
const postavkeTestMotora = {
  timerOnemogucen: true,
  trajanjePotezaMs: 2_000,
  odgodaPocetkaPartijeMs: 0,
  tolerancijaPrekidaMs: 200,
  odgodaObradePrekidaMs: 0,
} as const;

beforeAll(async () => {
  await baza.insert(igraci).values(testniBotovi.map((id) => ({
    id, vrsta: 'registriran' as const, upravljac: 'bot' as const,
    nadimak: `Bot${id.slice(0, 6)}`, emailPotvrdjen: true,
  })));
  await baza.insert(botovi).values(testniBotovi.map((igracId) => ({ igracId, kljucSeeda: `test-${igracId}` })));
  posluzitelj = await izgradiPosluzitelj({
    socketOgranicenja: { handshakePoIpMinuti: 1_000 },
    postavkeMotora: postavkeTestMotora,
    popunaBotovima: { troboj: true, pragoviMs: { tri_igraca: [10_000, 20_000] } },
  });
  posluzitelj.fondBotova.postaviIdentitete((await ucitajIdentiteteBotova()).filter((bot) => testniBotovi.includes(bot.igracId)));
  await posluzitelj.app.listen({ port: 0, host: '127.0.0.1' });
  const podaci = posluzitelj.app.server.address();
  adresa = `http://127.0.0.1:${typeof podaci === 'object' && podaci ? podaci.port : 0}`;
});

async function cekajOslobodjenFond(timeoutMs = 20_000): Promise<void> {
  if (!posluzitelj) return;
  await expect.poll(() => posluzitelj.fondBotova.stanje().uPartiji, { timeout: timeoutMs }).toBe(0);
  await expect.poll(() => posluzitelj.fondBotova.stanje().slobodni, { timeout: timeoutMs })
    .toBe(posluzitelj.fondBotova.stanje().ukupno);
}

afterEach(async () => {
  await cekajOslobodjenFond();
});

afterAll(async () => {
  await posluzitelj?.zaustavi();
  await baza.delete(botovi).where(inArray(botovi.igracId, testniBotovi));
});

const stoloviUTijeku = new WeakSet<ClientSocket>();

function spoji(): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(adresa, { auth: { token: `gost.${randomUUID().replaceAll('-', '')}` }, forceNew: true });
    socket.on('partija:pocetak', () => {
      stoloviUTijeku.add(socket);
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

function cekajZavrsetakStola(socket: ClientSocket, timeoutMs = 10_000): Promise<'kraj' | 'ponistena' | 'istek'> {
  return new Promise((resolve) => {
    let gotovo = false;
    const zavrsi = (ishod: 'kraj' | 'ponistena' | 'istek') => {
      if (gotovo) return;
      gotovo = true;
      clearTimeout(timer);
      socket.off('partija:kraj', naKraj);
      socket.off('partija:ponistena', naPonistena);
      resolve(ishod);
    };
    const naKraj = () => zavrsi('kraj');
    const naPonistena = () => zavrsi('ponistena');
    const timer = setTimeout(() => zavrsi('istek'), timeoutMs);
    socket.on('partija:kraj', naKraj);
    socket.on('partija:ponistena', naPonistena);
  });
}

/** Izlazak mora stići na poslužitelj prije disconnecta; inače timer isključen i stol s botovima ostaje visjeti. */
async function napustiStolAkoTreba(socket: ClientSocket): Promise<void> {
  if (!socket.connected) return;
  if (!stoloviUTijeku.has(socket)) {
    socket.emit('red:izadji');
    return;
  }
  const zavrsetak = cekajZavrsetakStola(socket);
  socket.emit('partija:izadji');
  await zavrsetak;
  stoloviUTijeku.delete(socket);
}

function udji(socket: ClientSocket): Promise<StanjeReda> {
  return new Promise((resolve) => {
    socket.emit('red:udji', { mod: 'tri_igraca', pravila: 'klasicni' }, resolve);
  });
}

function popuni(socket: ClientSocket): Promise<Parameters<PotvrdaPopuneBotovima>[0]> {
  return new Promise((resolve) => {
    socket.emit('red:popuni-botove', {}, resolve);
  });
}

describe('red:popuni-botove', () => {
  it('jedan čovjek može odmah popuniti Troboj botovima', async () => {
    const socket = await spoji();
    try {
      const stanje = await udji(socket);
      expect(stanje.brojLjudiURedu).toBe(1);
      expect(stanje.smijePopunitiBotovima).toBe(true);
      expect(stanje.sljedeciBotUlazIso).toBeTruthy();
      const pocetakPromise = new Promise<PocetakPartije>((resolve) => socket.once('partija:pocetak', resolve));
      const ishod = await popuni(socket);
      expect(ishod).toEqual({ ok: true });
      const pocetak = await pocetakPromise;
      expect(pocetak.sjedala.filter((sjedalo) => sjedalo.jeBot)).toHaveLength(2);
    } finally {
      await napustiStolAkoTreba(socket);
      socket.disconnect();
    }
  });

  it('dva čovjeka dobivaju strogi blok i stol se ne pokreće', async () => {
    const prvi = await spoji();
    const drugi = await spoji();
    try {
      await udji(prvi);
      const stanjeDrugog = await udji(drugi);
      expect(stanjeDrugog.brojLjudiURedu).toBe(2);
      expect(stanjeDrugog.smijePopunitiBotovima).toBe(false);
      const ishodPrvog = await popuni(prvi);
      const ishodDrugog = await popuni(drugi);
      expect(ishodPrvog).toMatchObject({ ok: false, kod: 'POPUNA_SAMO_UZ_JEDNOG', poruka: PORUKE.popunaSamoUzJednog });
      expect(ishodDrugog).toMatchObject({ ok: false, kod: 'POPUNA_SAMO_UZ_JEDNOG' });
      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(prvi.connected).toBe(true);
    } finally {
      prvi.emit('red:izadji');
      drugi.emit('red:izadji');
      prvi.disconnect();
      drugi.disconnect();
    }
  });

  it('race: ulazak drugog čovjeka i popuna ne smiju pokrenuti stol s dva čovjeka prisilno', async () => {
    const prvi = await spoji();
    const drugi = await spoji();
    try {
      await udji(prvi);
      const popunaPromise = popuni(prvi);
      const ulazakPromise = udji(drugi);
      const [ishod, stanjeDrugog] = await Promise.all([popunaPromise, ulazakPromise]);
      if (ishod.ok) {
        expect(stanjeDrugog.brojLjudiURedu === 1 || stanjeDrugog.brojLjudiURedu === 2).toBe(true);
      } else {
        expect(ishod.kod).toBe('POPUNA_SAMO_UZ_JEDNOG');
        expect(stanjeDrugog.brojLjudiURedu).toBe(2);
      }
    } finally {
      await napustiStolAkoTreba(prvi);
      await napustiStolAkoTreba(drugi);
      prvi.disconnect();
      drugi.disconnect();
    }
  });

  it('dvostruki klik pokreće najviše jedan stol', async () => {
    const socket = await spoji();
    const ishodi: Array<Parameters<PotvrdaPopuneBotovima>[0]> = [];
    let pocetaka = 0;
    socket.on('partija:pocetak', () => {
      pocetaka += 1;
    });
    try {
      await cekajOslobodjenFond();
      let zadnje = await udji(socket);
      await expect.poll(async () => {
        if (zadnje.smijePopunitiBotovima) return true;
        zadnje = await new Promise<StanjeReda>((resolve) => {
          socket.emit('red:stanje', { mod: 'tri_igraca', pravila: 'klasicni' });
          socket.once('red:stanje', resolve);
        });
        return zadnje.smijePopunitiBotovima === true;
      }, { timeout: 5_000 }).toBe(true);
      socket.emit('red:popuni-botove', {}, (ishod: Parameters<PotvrdaPopuneBotovima>[0]) => {
        ishodi.push(ishod);
      });
      socket.emit('red:popuni-botove', {}, (ishod: Parameters<PotvrdaPopuneBotovima>[0]) => {
        ishodi.push(ishod);
      });
      await expect.poll(() => pocetaka, { timeout: 8_000 }).toBe(1);
      expect(ishodi.filter((ishod) => ishod.ok).length).toBeLessThanOrEqual(1);
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(pocetaka).toBe(1);
    } finally {
      await napustiStolAkoTreba(socket);
      socket.disconnect();
    }
  });

  it('igrač izvan reda dobiva NISI_U_REDU', async () => {
    const socket = await spoji();
    try {
      const ishod = await popuni(socket);
      expect(ishod).toMatchObject({ ok: false, kod: 'NISI_U_REDU', poruka: PORUKE.nisiURedu });
    } finally {
      socket.disconnect();
    }
  });
});
