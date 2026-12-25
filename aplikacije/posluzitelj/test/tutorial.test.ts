import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import { randomUUID } from 'node:crypto';
import type { Eliminacija, PocetakPartije, RundaOtvorena, StanjePartije } from 'zajednicko';
import { TUTORIAL_PRVI_POTEZ_PRIJEDLOZI } from 'zajednicko';
import { inArray } from 'drizzle-orm';
import { izgradiPosluzitelj, type Posluzitelj } from '../src/server.js';
import { stvoriGostSesiju } from '../src/racuni/sesije.js';
import { baza } from '../src/baza/klijent.js';
import { rijeci } from '../src/baza/shema.js';

let posluzitelj: Posluzitelj;
let adresa: string;

/** Admin čišćenje nstandardnih riječi deaktivira CI mrtve nastavke (*aax) jer sadrže x. */
const MRTVE_RIJECI = ['baax', 'kaax', 'raax', 'paax', 'laax', 'maax', 'saax'] as const;

beforeAll(async () => {
  await baza.update(rijeci).set({ aktivna: true }).where(inArray(rijeci.rijec, [...MRTVE_RIJECI]));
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

  it('ne dopušta predaju prije prve riječi, a nakon nje predaja prolazi', async () => {
    const uBazi = await baza
      .select({ rijec: rijeci.rijec })
      .from(rijeci)
      .where(inArray(rijeci.rijec, [...TUTORIAL_PRVI_POTEZ_PRIJEDLOZI]));
    expect(uBazi.map((redak) => redak.rijec).sort()).toEqual([...TUTORIAL_PRVI_POTEZ_PRIJEDLOZI].sort());

    const sesija = await stvoriGostSesiju(`gost.${randomUUID().replaceAll('-', '')}`);
    const socket = await spoji(sesija.token);
    let stanje: StanjePartije | null = null;
    socket.on('partija:stanje', (poruka: StanjePartije) => { stanje = poruka; });
    try {
      const pocetakPromise = cekaj<PocetakPartije>(socket, 'partija:pocetak');
      const potvrda = await new Promise<{ pokrenut: boolean }>((resolve) => {
        socket.emit('tutorial:zapocni', resolve);
      });
      expect(potvrda.pokrenut).toBe(true);
      const pocetak = await pocetakPromise;
      const rundaPromise = cekaj<RundaOtvorena>(socket, 'partija:runda-otvorena');
      socket.emit('partija:spreman', { partijaId: pocetak.partijaId });
      await rundaPromise;
      socket.emit('tutorial:nastavi', {});
      const pauzaRok = Date.now() + 5_000;
      while (Date.now() < pauzaRok && (stanje?.tutorialPauza || !stanje?.turnToken)) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      expect(stanje?.tutorialPauza).toBeFalsy();
      const odbijena = await new Promise<{ ishod?: string; kod?: string }>((resolve) => {
        socket.timeout(4000).emit(
          'potez:ne-znam',
          { turnToken: stanje?.turnToken, partijaId: pocetak.partijaId, requestId: randomUUID() },
          (_greska: unknown, odgovor: { ishod?: string; kod?: string }) => resolve(odgovor ?? {}),
        );
      });
      expect(odbijena.ishod).toBe('odbijen');
      expect(odbijena.kod).toBe('TUTORIAL_PRVI_POTEZ');
      expect(stanje?.naPotezuId).toBe(pocetak.mojIgracId);

      const prihvacena = await new Promise<{ ishod?: string }>((resolve) => {
        socket.timeout(4000).emit(
          'potez:rijec',
          { rijec: 'uho', turnToken: stanje?.turnToken, partijaId: pocetak.partijaId, requestId: randomUUID() },
          (_greska: unknown, odgovor: { ishod?: string }) => resolve(odgovor ?? {}),
        );
      });
      expect(prihvacena.ishod).toBe('prihvacen');
      const cestitkaRok = Date.now() + 5_000;
      while (Date.now() < cestitkaRok && stanje?.tutorialPauza !== 'cestitka') {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      expect(stanje?.tutorialPauza).toBe('cestitka');
      socket.emit('tutorial:nastavi', {});
      const drugiRok = Date.now() + 20_000;
      while (
        Date.now() < drugiRok
        && (stanje?.tutorialPauza || stanje?.naPotezuId !== pocetak.mojIgracId || !stanje?.turnToken)
      ) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      expect(stanje?.naPotezuId).toBe(pocetak.mojIgracId);
      const predaja = await new Promise<{ ishod?: string }>((resolve) => {
        socket.timeout(4000).emit(
          'potez:ne-znam',
          { turnToken: stanje?.turnToken, partijaId: pocetak.partijaId, requestId: randomUUID() },
          (_greska: unknown, odgovor: { ishod?: string }) => resolve(odgovor ?? {}),
        );
      });
      expect(predaja.ishod).toBe('prihvacen');
    } finally {
      socket.emit('partija:izadji');
      socket.disconnect();
    }
  }, 40_000);

  it('drži ispadanje do Razumijem i ne mijenja zadnju riječ dok traje pauza', async () => {
    const zive = ['uho', 'uha', 'hoda', 'hobi', 'haba', 'hala', 'dama', 'dana', 'nada', 'nala', 'bila', 'bilo', 'lova', 'loda', 'vaza', 'vala', 'zala', 'zada', 'baba', 'bala', 'baka', 'kapa', 'kara', 'raka', 'rasa', 'pala', 'papa', 'lala', 'lama', 'laka', 'mama', 'masa', 'sala', 'sapa'];
    const mrtve = [...MRTVE_RIJECI];
    const sesija = await stvoriGostSesiju(`gost.${randomUUID().replaceAll('-', '')}`);
    const socket = await spoji(sesija.token);
    let stanje: StanjePartije | null = null;
    let eliminacija: Eliminacija | null = null;
    socket.on('partija:stanje', (poruka: StanjePartije) => { stanje = poruka; });
    socket.on('partija:eliminacija', (poruka: Eliminacija) => { eliminacija = poruka; });
    try {
      const pocetakPromise = cekaj<PocetakPartije>(socket, 'partija:pocetak');
      const potvrda = await new Promise<{ pokrenut: boolean }>((resolve) => {
        socket.emit('tutorial:zapocni', resolve);
      });
      expect(potvrda.pokrenut).toBe(true);
      const pocetak = await pocetakPromise;
      const rundaPromise = cekaj<RundaOtvorena>(socket, 'partija:runda-otvorena');
      socket.emit('partija:spreman', { partijaId: pocetak.partijaId });
      await rundaPromise;

      const odigrane = new Set<string>(['suh']);
      const rok = Date.now() + 80_000;
      let mrtvaRijec: string | null = null;
      while (Date.now() < rok && !mrtvaRijec) {
        await new Promise((resolve) => setTimeout(resolve, 150));
        if (!stanje) continue;
        if (stanje.tutorialPauza === 'uvod' || stanje.tutorialPauza === 'cestitka' || stanje.tutorialPauza === 'prilika') {
          socket.emit('tutorial:nastavi', {});
          continue;
        }
        if (stanje.tutorialPauza) continue;
        if (stanje.naPotezuId !== pocetak.mojIgracId || !stanje.trazenaSlova || !stanje.turnToken) continue;
        const prefiks = stanje.trazenaSlova;
        const mrtva = mrtve.find((rijec) => rijec.startsWith(prefiks) && !odigrane.has(rijec));
        const ziva = zive.find((rijec) => rijec.startsWith(prefiks) && !odigrane.has(rijec));
        const rijec = stanje.tutorialPrilikaRijec ?? (stanje.brojIskoristenih >= 4 && mrtva ? mrtva : ziva);
        if (!rijec) continue;
        const ack = await new Promise<{ ishod?: string }>((resolve) => {
          socket.timeout(4000).emit(
            'potez:rijec',
            { rijec, turnToken: stanje?.turnToken, partijaId: pocetak.partijaId, requestId: randomUUID() },
            (_greska: unknown, odgovor: { ishod?: string }) => resolve(odgovor ?? {}),
          );
        });
        if (ack.ishod !== 'prihvacen') continue;
        odigrane.add(rijec);
        if (mrtve.includes(rijec)) mrtvaRijec = rijec;
      }
      expect(mrtvaRijec).toBeTruthy();

      const pauzaRok = Date.now() + 5_000;
      while (Date.now() < pauzaRok && stanje?.tutorialPauza !== 'ispadanje' && stanje?.tutorialPauza !== 'cestitka') {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      if (stanje?.tutorialPauza === 'cestitka') {
        socket.emit('tutorial:nastavi', {});
        const ispadanjeRok = Date.now() + 5_000;
        while (Date.now() < ispadanjeRok && stanje?.tutorialPauza !== 'ispadanje') {
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
      }
      expect(stanje?.tutorialPauza).toBe('ispadanje');
      expect(stanje?.zadnjaRijec).toBe(mrtvaRijec);
      expect(eliminacija).toBeNull();
      expect(stanje?.eliminacije ?? []).toHaveLength(0);
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(eliminacija).toBeNull();
      expect(stanje?.zadnjaRijec).toBe(mrtvaRijec);

      socket.emit('tutorial:nastavi', {});
      const elimRok = Date.now() + 5_000;
      while (Date.now() < elimRok && !eliminacija) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      expect(eliminacija).toBeTruthy();
      expect(eliminacija?.rijecUzrok).toBe(mrtvaRijec);
    } finally {
      socket.emit('partija:izadji');
      socket.disconnect();
    }
  }, 90_000);
});
