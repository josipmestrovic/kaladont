/**
 * PR03: evaluacija ciljeva, timer Izazova, rani stop, CAS idempotencija.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import {
  definicijaIzazova,
  KATALOG_IZAZOVA,
  type KrajPartije,
  type PocetakPartije,
  type PravilnikPartije,
  type RundaOtvorena,
  type StanjePartije,
} from 'zajednicko';
import { izgradiPosluzitelj, type Posluzitelj } from '../src/server.js';
import { baza } from '../src/baza/klijent.js';
import { igraci, obracuniPartija, partije, pokusajiIzazova, potezi, prijave, sudioniciPartije } from '../src/baza/shema.js';
import { stvoriGostSesiju } from '../src/racuni/sesije.js';
import { stvoriKontroliraniSat } from '../src/igra/sat.js';
import {
  azurirajCinjenicePrihvacenomRijeci,
  evaluirajNapredak,
  jePravaPogreskaPoteza,
  odlukaNakonKrajaIgre,
  odlukaNakonOdbijenogPoteza,
  odlukaNakonPrihvaceneRijeci,
  prazneCinjenice,
  rijecZavrsavaNaKa,
} from '../src/izazovi/evaluacija.js';
import { umetniRezerviraniPokusaj, dohvatiPokusajPoId } from '../src/izazovi/pohrana.js';
import { zavrsiPokusajIzazova, ODGODA_REZULTATA_IZAZOVA_MS } from '../src/izazovi/zavrsetak.js';

describe('Izazov PR03 — evaluacija (čista)', () => {
  it('prava pogreška lomi bezPogreske; tehnički kod ne', () => {
    expect(jePravaPogreskaPoteza('RIJEC_NE_POSTOJI')).toBe(true);
    expect(jePravaPogreskaPoteza('STARI_TURN_TOKEN')).toBe(false);

    const stop = odlukaNakonOdbijenogPoteza({
      ciljevi: { bezPogreske: true },
      cinjenice: prazneCinjenice(),
      kod: 'RIJEC_NE_POSTOJI',
    });
    expect(stop.stop).toBe(true);
    if (stop.stop) expect(stop.razlog).toBe('nevaljana_rijec');

    const neStop = odlukaNakonOdbijenogPoteza({
      ciljevi: { bezPogreske: true },
      cinjenice: prazneCinjenice(),
      kod: 'NIJE_TVOJ_POTEZ',
    });
    expect(neStop.stop).toBe(false);
  });

  it('cilj usred igre ne završava; pobjeda + cilj = uspjeh; pobjeda bez cilja = cilj_neispunjen', () => {
    let c = prazneCinjenice();
    c = azurirajCinjenicePrihvacenomRijeci(c, { brojGrafema: 12, frekvencija: 5 });
    const napredak = evaluirajNapredak({ dugeRijeci: 1, rijetkeRijeci: 1 }, c);
    expect(napredak.sviCiljeviIspunjeni).toBe(true);

    const uspjeh = odlukaNakonKrajaIgre({
      ciljevi: { dugeRijeci: 1 },
      cinjenice: c,
      covjekPobijedio: true,
    });
    expect(uspjeh.status).toBe('uspjeh');

    const neuspjeh = odlukaNakonKrajaIgre({
      ciljevi: { dugeRijeci: 3 },
      cinjenice: c,
      covjekPobijedio: true,
    });
    expect(neuspjeh.status).toBe('neuspjeh');
    expect(neuspjeh.razlog).toBe('cilj_neispunjen');
    expect(neuspjeh.gameWon).toBe(true);

    const elim = odlukaNakonKrajaIgre({
      ciljevi: {},
      cinjenice: c,
      covjekPobijedio: false,
    });
    expect(elim.razlog).toBe('eliminiran');
  });

  it('parametrizirano: pravilnici × formati × timer iz kataloga v3', () => {
    const uzorci = [
      definicijaIzazova('IZ-L1-DV-01'),
      definicijaIzazova('IZ-L1-DV-03'),
      definicijaIzazova('IZ-L1-TR-02'),
      definicijaIzazova('IZ-L1-CE-03'),
      definicijaIzazova('IZ-L1-DV-04'),
      definicijaIzazova('IZ-L4-CE-05'),
    ] as const;
    for (const d of uzorci) {
      expect([2, 3, 4]).toContain(d.brojIgraca);
      expect(d.pravila).toBe('klasicni');
      expect([9_000, 11_000, 13_000, 15_000, 30_000]).toContain(d.turnDurationMs);
      const napredak = evaluirajNapredak(d.ciljevi, prazneCinjenice());
      expect(typeof napredak.sviCiljeviIspunjeni).toBe('boolean');
      expect(napredak.bezZavrsavanjaNaKa.required).toBe(Boolean(d.ciljevi.bezZavrsavanjaNaKa));
    }
    const finaleL4 = definicijaIzazova('IZ-L4-CE-05');
    expect(finaleL4.turnDurationMs).toBe(9_000);
    expect(finaleL4.ciljevi.dugeRijeci).toBe(4);
    expect(finaleL4.ciljevi.bezZavrsavanjaNaKa).toBe(true);
  });

  it('prihvaćena riječ na ka forsira zavrsio_na_ka; duga riječ se broji', () => {
    expect(rijecZavrsavaNaKa('banka')).toBe(true);
    expect(rijecZavrsavaNaKa('kava')).toBe(false);

    const stop = odlukaNakonPrihvaceneRijeci({
      ciljevi: { bezZavrsavanjaNaKa: true, dugeRijeci: 1 },
      cinjenice: prazneCinjenice(),
      rijecNormalizirana: 'banka',
      brojGrafema: 5,
      frekvencija: 10,
    });
    expect(stop.stop).toBe(true);
    if (stop.stop) expect(stop.razlog).toBe('zavrsio_na_ka');
    expect(stop.cinjenice.zavrsioNaKa).toBe(true);

    const ok = odlukaNakonPrihvaceneRijeci({
      ciljevi: { bezZavrsavanjaNaKa: true, dugeRijeci: 1 },
      cinjenice: prazneCinjenice(),
      rijecNormalizirana: 'inteligencija',
      brojGrafema: 12,
      frekvencija: 10,
    });
    expect(ok.stop).toBe(false);
    expect(ok.cinjenice.dugeRijeci).toBe(1);
    expect(ok.cinjenice.zavrsioNaKa).toBe(false);
  });

  it('katalog v3: svi izazovi koriste klasicni pravilnik', () => {
    expect(KATALOG_IZAZOVA.every((d) => d.pravila === 'klasicni')).toBe(true);
  });
});

describe('Izazov PR03 — CAS završetak', () => {
  const zaBrisanje: string[] = [];

  afterAll(async () => {
    for (const id of zaBrisanje) {
      await baza.delete(pokusajiIzazova).where(eq(pokusajiIzazova.igracId, id));
      await baza.delete(igraci).where(eq(igraci.id, id));
    }
  });

  it('dvostruki završetak je idempotentan; resultsVisibleAt = terminalAt + 5s', async () => {
    const gost = await stvoriGostSesiju();
    zaBrisanje.push(gost.igracId);
    const pokusaj = await umetniRezerviraniPokusaj({
      igracId: gost.igracId,
      requestId: randomUUID(),
      definicija: definicijaIzazova('IZ-L1-DV-01'),
      accountTypeAtStart: 'gost',
      seed: 'cas',
    });
    await baza.update(pokusajiIzazova).set({ status: 'u_tijeku' }).where(eq(pokusajiIzazova.id, pokusaj.id));

    const terminalAt = new Date('2026-11-20T12:00:00.000Z');
    const prvi = await zavrsiPokusajIzazova({
      attemptId: pokusaj.id,
      status: 'neuspjeh',
      razlog: 'eliminiran',
      metrics: {
        dugeRijeci: 0,
        rijetkeRijeci: 0,
        uspjesniDokazi: 0,
        imaPravuPogresku: false,
        prihvaceneRijeci: 0,
        goalProgress: evaluirajNapredak({}, prazneCinjenice()),
      },
      gameWon: false,
      terminalAt,
    });
    expect(prvi?.redak.status).toBe('neuspjeh');
    expect(prvi?.redak.resultsVisibleAt?.getTime()).toBe(terminalAt.getTime() + ODGODA_REZULTATA_IZAZOVA_MS);
    expect(prvi?.settlement.settlementState).toBe('spremljeno');

    const drugi = await zavrsiPokusajIzazova({
      attemptId: pokusaj.id,
      status: 'uspjeh',
      metrics: {},
      gameWon: true,
      terminalAt: new Date(),
    });
    expect(drugi?.redak.status).toBe('neuspjeh');
    expect(drugi?.redak.id).toBe(prvi?.redak.id);
  });
});

describe('Izazov PR03 — motor start, timer, rani stop', () => {
  let posluzitelj: Posluzitelj;
  let adresa: string;
  const igraciZaBrisanje: string[] = [];
  const sat = stvoriKontroliraniSat(Date.now());

  beforeAll(async () => {
    posluzitelj = await izgradiPosluzitelj({
      socketOgranicenja: { handshakePoIpMinuti: 1_000 },
      postavkeMotora: {
        sat,
        // Globalni override isključen — Izazov mora i dalje imati stolni timer.
        timerOnemogucen: true,
        trajanjePotezaMs: 60_000,
        odgodaPocetkaPartijeMs: 0,
        trajanjeIzboraSustavaMs: 0,
        tolerancijaPrekidaMs: 10_000,
      },
    });
    await posluzitelj.app.listen({ port: 0, host: '127.0.0.1' });
    const podaci = posluzitelj.app.server.address();
    adresa = `http://127.0.0.1:${typeof podaci === 'object' && podaci ? podaci.port : 0}`;
  });

  afterAll(async () => {
    await posluzitelj.zaustavi();
    for (const id of igraciZaBrisanje) {
      const sudjelovanja = await baza
        .select({ partijaId: sudioniciPartije.partijaId })
        .from(sudioniciPartije)
        .where(eq(sudioniciPartije.igracId, id));
      const botIds: string[] = [];
      for (const { partijaId } of sudjelovanja) {
        const sudionici = await baza
          .select({ igracId: sudioniciPartije.igracId })
          .from(sudioniciPartije)
          .where(eq(sudioniciPartije.partijaId, partijaId));
        for (const s of sudionici) {
          if (s.igracId !== id) botIds.push(s.igracId);
        }
        await baza.delete(prijave).where(eq(prijave.partijaId, partijaId));
        await baza.delete(potezi).where(eq(potezi.partijaId, partijaId));
        await baza.delete(obracuniPartija).where(eq(obracuniPartija.partijaId, partijaId));
        await baza.delete(sudioniciPartije).where(eq(sudioniciPartije.partijaId, partijaId));
        await baza.delete(partije).where(eq(partije.id, partijaId));
      }
      await baza.delete(pokusajiIzazova).where(eq(pokusajiIzazova.igracId, id));
      await baza.delete(igraci).where(eq(igraci.id, id));
      for (const botId of botIds) {
        await baza.delete(igraci).where(eq(igraci.id, botId));
      }
    }
  });

  function spoji(token: string): Promise<ClientSocket> {
    return new Promise((resolve, reject) => {
      const socket = ioClient(adresa, { auth: { token }, forceNew: true });
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
    });
  }

  function cekaj<T>(socket: ClientSocket, dogadaj: string, filter: (p: T) => boolean = () => true, timeoutMs = 15_000): Promise<T> {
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

  /** Client Ready (#177): priprema → partija:spreman → odbrojavanje (odgoda 0 u ovom suiteu). */
  async function pokreniIzazov(challengeId: 'IZ-L1-DV-01' | 'IZ-L1-DV-03' | 'IZ-L1-DV-04' | 'IZ-L1-DV-05' | 'IZ-L1-TR-02' = 'IZ-L1-DV-01'): Promise<{
    socket: ClientSocket;
    igracId: string;
    token: string;
    attemptId: string;
    partijaId: string;
    pocetak: PocetakPartije;
    runda: RundaOtvorena;
  }> {
    const gost = await stvoriGostSesiju();
    igraciZaBrisanje.push(gost.igracId);
    const socket = await spoji(gost.token);
    const definicija = definicijaIzazova(challengeId);
    const pokusaj = await umetniRezerviraniPokusaj({
      igracId: gost.igracId,
      requestId: randomUUID(),
      definicija,
      accountTypeAtStart: 'gost',
      seed: 'motor',
    });

    const pripremaPromise = cekaj<PocetakPartije>(
      socket,
      'partija:pocetak',
      (p) => p.fazaPocetka === 'priprema' || p.pocetakIso == null,
    );
    const odbrojavanjePromise = cekaj<PocetakPartije>(
      socket,
      'partija:pocetak',
      (p) => p.pocetakIso != null && (p.fazaPocetka === 'odbrojavanje' || p.fazaPocetka == null),
    );
    const rundaPromise = cekaj<RundaOtvorena>(socket, 'partija:runda-otvorena');
    const motor = await posluzitelj.voditeljIzazova!.pokreniPartiju({
      attemptId: pokusaj.id,
      igracId: gost.igracId,
      challengeId,
    });
    expect(motor.ok).toBe(true);
    if (!motor.ok) throw new Error(motor.razlog);
    const priprema = await pripremaPromise;
    expect(priprema.partijaId).toBe(motor.partijaId);
    // Tek nakon CAS + sesije (pokreniPartiju resolved) spreman smije pokrenuti odbrojavanje.
    socket.emit('partija:spreman', { partijaId: motor.partijaId });
    const pocetak = await odbrojavanjePromise;
    sat.unaprijedi(1);
    const runda = await rundaPromise;
    return {
      socket,
      igracId: gost.igracId,
      token: gost.token,
      attemptId: pokusaj.id,
      partijaId: motor.partijaId,
      pocetak,
      runda,
    };
  }

  it('zapisuje partiju u bazu i dopušta POST /prijave', async () => {
    const { socket, token, partijaId, igracId } = await pokreniIzazov('IZ-L1-DV-01');
    try {
      // Početak je fire-and-forget — kratko pričekaj redak.
      let redakPartije: { id: string; status: string } | undefined;
      for (let i = 0; i < 40 && !redakPartije; i += 1) {
        const [red] = await baza.select({ id: partije.id, status: partije.status })
          .from(partije).where(eq(partije.id, partijaId)).limit(1);
        if (red) redakPartije = red;
        else await new Promise((r) => setTimeout(r, 50));
      }
      expect(redakPartije?.id).toBe(partijaId);
      expect(redakPartije?.status).toBe('u_tijeku');

      const [sudionik] = await baza.select({ igracId: sudioniciPartije.igracId })
        .from(sudioniciPartije)
        .where(eq(sudioniciPartije.partijaId, partijaId))
        .limit(1);
      expect(sudionik?.igracId).toBe(igracId);

      const odgovor = await posluzitelj.app.inject({
        url: '/api/prijave',
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ partijaId, tip: 'za_dodavanje', rijec: 'testnaprijava' }),
      });
      expect(odgovor.statusCode).toBe(200);
      const [prijava] = await baza.select().from(prijave).where(eq(prijave.partijaId, partijaId)).limit(1);
      expect(prijava?.tip).toBe('za_dodavanje');
      expect(prijava?.rijec).toBe('testnaprijava');
    } finally {
      await baza.delete(prijave).where(eq(prijave.partijaId, partijaId));
      await baza.delete(potezi).where(eq(potezi.partijaId, partijaId));
      await baza.delete(obracuniPartija).where(eq(obracuniPartija.partijaId, partijaId));
      await baza.delete(sudioniciPartije).where(eq(sudioniciPartije.partijaId, partijaId));
      await baza.delete(partije).where(eq(partije.id, partijaId));
      socket.disconnect();
    }
  });

  it('start: kontekst izazov, timer 30s unatoč timerOnemogucen, status u_tijeku', async () => {
    const { socket, attemptId, pocetak, runda, igracId } = await pokreniIzazov('IZ-L1-DV-01');
    try {
      expect(pocetak.kontekst).toBe('izazov');
      expect(pocetak.izazov?.humanTurnDurationMs).toBe(30_000);
      expect(pocetak.izazov?.botTurnDurationMs).toBe(0);
      // #157: ljudski igrač uvijek započinje; živi rok 30 s.
      expect(runda.naPotezuId).toBe(igracId);
      expect(pocetak.trajanjePotezaSek).toBe(30);
      expect(runda.istekPotezaIso).toBeTruthy();
      const rokMs = new Date(runda.istekPotezaIso).getTime() - sat.sada();
      expect(rokMs).toBeGreaterThanOrEqual(29_000);
      expect(rokMs).toBeLessThanOrEqual(30_000);

      const redak = await dohvatiPokusajPoId(attemptId);
      expect(redak?.status).toBe('u_tijeku');
      expect(redak?.partijaId).toBe(pocetak.partijaId);

      const stanjePromise = cekaj<StanjePartije>(socket, 'partija:stanje');
      socket.emit('partija:stanje');
      const stanje = await stanjePromise;
      expect(stanje.goalProgress).toBeTruthy();
      expect(stanje.trajanjePotezaSek).toBe(stanje.naPotezuId === igracId ? 30 : 0);
      expect(stanje.izazov?.challengeId).toBe('IZ-L1-DV-01');
    } finally {
      socket.disconnect();
    }
  });

  it('brzi: ljudski rok 15s u meta; bot rok 0s', async () => {
    const { socket, pocetak, runda, igracId } = await pokreniIzazov('IZ-L1-TR-02');
    try {
      expect(pocetak.izazov?.humanTurnDurationMs).toBe(15_000);
      expect(pocetak.izazov?.botTurnDurationMs).toBe(0);
      if (runda.naPotezuId === igracId) {
        expect(runda.trajanjePotezaSek).toBe(15);
        const rokMs = new Date(runda.istekPotezaIso).getTime() - sat.sada();
        expect(rokMs).toBeGreaterThanOrEqual(14_900);
        expect(rokMs).toBeLessThanOrEqual(15_000);
      } else {
        expect(runda.trajanjePotezaSek).toBe(0);
        expect(runda.istekPotezaIso).toBeNull();
      }
    } finally {
      socket.disconnect();
    }
  });

  it('fake clock: ljudski rok ≈ 15 s; deadline eliminira čovjeka na potezu', async () => {
    const { socket, igracId, runda } = await pokreniIzazov('IZ-L1-TR-02');
    try {
      if (runda.naPotezuId !== igracId) {
        // Bot na potezu — rok 0, prazan istek (bez ljudskog deadline testa).
        expect(runda.trajanjePotezaSek).toBe(0);
        expect(runda.istekPotezaIso).toBeNull();
        return;
      }

      expect(runda.istekPotezaIso).toBeTruthy();
      const preostalo = new Date(runda.istekPotezaIso).getTime() - sat.sada();
      expect(preostalo).toBeGreaterThanOrEqual(14_900);
      expect(preostalo).toBeLessThanOrEqual(15_000);

      const elimPromise = cekaj<{ igracId: string; razlog: string }>(
        socket,
        'partija:eliminacija',
        (e) => e.igracId === igracId,
        20_000,
      );
      sat.unaprijedi(preostalo - 1);
      await new Promise((r) => setImmediate(r));
      const stanjePrije = await new Promise<StanjePartije>((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('stanje')), 3_000);
        socket.once('partija:stanje', (p: StanjePartije) => {
          clearTimeout(t);
          resolve(p);
        });
        socket.emit('partija:stanje');
      });
      expect(stanjePrije.zavrsena).toBe(false);

      sat.unaprijedi(2);
      const elim = await elimPromise;
      expect(elim.razlog).toBe('istek');
    } finally {
      socket.disconnect();
    }
  });

  it('finale: botova riječ na ka ne forsira zavrsio_na_ka (samo čovjek)', async () => {
    const { socket, igracId, partijaId, pocetak } = await pokreniIzazov('IZ-L1-DV-05');
    try {
      expect(definicijaIzazova('IZ-L1-DV-05').ciljevi.bezZavrsavanjaNaKa).toBe(true);
      const bot = pocetak.sjedala.find((s) => s.jeBot);
      expect(bot).toBeTruthy();
      const voditelj = posluzitelj.voditeljIzazova!;
      const botStop = voditelj.naPrihvacenPotez({
        partijaId,
        igracId: bot!.igracId,
        rijecNormalizirana: 'banka',
        brojGrafema: 5,
        frekvencija: 10,
        uspjesanDokaz: false,
      });
      expect(botStop.zaustavi).toBe(false);

      const covjekStop = voditelj.naPrihvacenPotez({
        partijaId,
        igracId,
        rijecNormalizirana: 'banka',
        brojGrafema: 5,
        frekvencija: 10,
        uspjesanDokaz: false,
      });
      expect(covjekStop.zaustavi).toBe(true);
      if (covjekStop.zaustavi) expect(covjekStop.razlog).toBe('zavrsio_na_ka');
    } finally {
      socket.disconnect();
    }
  });

  it('bez-pogreške: prava pogreška odmah terminalira pokušaj', async () => {
    // Slot 04 = bez_pogreske (v3; ranije je bio 03).
    const { socket, igracId, attemptId, runda } = await pokreniIzazov('IZ-L1-DV-04');
    try {
      if (runda.naPotezuId !== igracId) {
        // Raspored bez našeg poteza — potvrdi da je igra živa; evaluator je pokriven unit testom.
        expect((await dohvatiPokusajPoId(attemptId))?.status).toBe('u_tijeku');
        return;
      }

      const krajPromise = cekaj<KrajPartije>(socket, 'partija:kraj', () => true, 20_000);
      socket.emit('potez:rijec', { rijec: 'xxxxxxnepostoji', turnToken: runda.turnToken });
      await krajPromise;

      let redak = await dohvatiPokusajPoId(attemptId);
      for (let i = 0; i < 40 && (redak?.status === 'u_tijeku' || redak?.status === 'rezerviran'); i += 1) {
        await new Promise((r) => setTimeout(r, 50));
        redak = await dohvatiPokusajPoId(attemptId);
      }
      expect(redak?.status).toBe('neuspjeh');
      expect(redak?.reason).toBe('nevaljana_rijec');
    } finally {
      socket.disconnect();
    }
  });

  it('rani stop: čovjek napušta → kraj igre bez bot-vs-bot; CAS odustao', async () => {
    const { socket, igracId, attemptId } = await pokreniIzazov('IZ-L1-DV-01');
    try {
      const krajPromise = cekaj<KrajPartije>(socket, 'partija:kraj', () => true, 20_000);
      socket.emit('partija:izadji');
      const kraj = await krajPromise;
      expect(kraj.kontekst).toBe('izazov');
      expect(kraj.plasmani.find((p) => p.plasman === 1)?.igracId).not.toBe(igracId);

      let redak = await dohvatiPokusajPoId(attemptId);
      for (let i = 0; i < 40 && redak?.status === 'u_tijeku'; i += 1) {
        await new Promise((r) => setTimeout(r, 50));
        redak = await dohvatiPokusajPoId(attemptId);
      }
      expect(redak?.status).toBe('neuspjeh');
      expect(redak?.reason).toBe('odustao');
      expect(redak?.gameWon).toBe(false);
    } finally {
      socket.disconnect();
    }
  });

  it('rani stop: ne-znam na potezu → eliminiran', async () => {
    const { socket, igracId, attemptId, runda } = await pokreniIzazov('IZ-L1-DV-01');
    try {
      if (runda.naPotezuId !== igracId) {
        expect((await dohvatiPokusajPoId(attemptId))?.status).toBe('u_tijeku');
        return;
      }
      const krajPromise = cekaj<KrajPartije>(socket, 'partija:kraj', () => true, 20_000);
      socket.emit('potez:ne-znam', { turnToken: runda.turnToken });
      await krajPromise;

      let redak = await dohvatiPokusajPoId(attemptId);
      for (let i = 0; i < 40 && redak?.status === 'u_tijeku'; i += 1) {
        await new Promise((r) => setTimeout(r, 50));
        redak = await dohvatiPokusajPoId(attemptId);
      }
      expect(redak?.status).toBe('neuspjeh');
      expect(redak?.reason).toBe('eliminiran');
    } finally {
      socket.disconnect();
    }
  });

  it('Client Ready: uspješan start izazova kroz pripremu', async () => {
    const { socket, pocetak, attemptId } = await pokreniIzazov('IZ-L1-DV-01');
    try {
      expect(pocetak.fazaPocetka).toBe('odbrojavanje');
      expect(pocetak.pocetakIso).toBeTruthy();
      expect((await dohvatiPokusajPoId(attemptId))?.status).toBe('u_tijeku');
    } finally {
      socket.disconnect();
    }
  });

  it('Client Ready: timeout → tehnicki_prekinuto; novi pokušaj radi', async () => {
    const gost = await stvoriGostSesiju();
    igraciZaBrisanje.push(gost.igracId);
    const socket = await spoji(gost.token);
    try {
      const definicija = definicijaIzazova('IZ-L1-DV-01');
      const pokusaj = await umetniRezerviraniPokusaj({
        igracId: gost.igracId,
        requestId: randomUUID(),
        definicija,
        accountTypeAtStart: 'gost',
        seed: 'timeout-ready',
      });
      const pripremaP = cekaj<PocetakPartije>(socket, 'partija:pocetak', (p) => p.fazaPocetka === 'priprema');
      const ponistenaP = cekaj<{ partijaId: string }>(socket, 'partija:ponistena');
      const motor = await posluzitelj.voditeljIzazova!.pokreniPartiju({
        attemptId: pokusaj.id,
        igracId: gost.igracId,
        challengeId: 'IZ-L1-DV-01',
      });
      expect(motor.ok).toBe(true);
      if (!motor.ok) throw new Error(motor.razlog);
      await pripremaP;
      sat.unaprijedi(5_000);
      await ponistenaP;

      let redak = await dohvatiPokusajPoId(pokusaj.id);
      for (let i = 0; i < 40 && redak?.status === 'u_tijeku'; i += 1) {
        await new Promise((r) => setTimeout(r, 50));
        redak = await dohvatiPokusajPoId(pokusaj.id);
      }
      expect(redak?.status).toBe('tehnicki_prekinuto');

      const pokusaj2 = await umetniRezerviraniPokusaj({
        igracId: gost.igracId,
        requestId: randomUUID(),
        definicija,
        accountTypeAtStart: 'gost',
        seed: 'timeout-retry',
      });
      const { socket: s2, attemptId } = await (async () => {
        // Reuse helper path with already-connected semantics via fresh start.
        const priprema2 = cekaj<PocetakPartije>(socket, 'partija:pocetak', (p) => p.fazaPocetka === 'priprema');
        const odb2 = cekaj<PocetakPartije>(socket, 'partija:pocetak', (p) => p.pocetakIso != null);
        const runda2 = cekaj<RundaOtvorena>(socket, 'partija:runda-otvorena');
        const m2 = await posluzitelj.voditeljIzazova!.pokreniPartiju({
          attemptId: pokusaj2.id,
          igracId: gost.igracId,
          challengeId: 'IZ-L1-DV-01',
        });
        expect(m2.ok).toBe(true);
        if (!m2.ok) throw new Error(m2.razlog);
        await priprema2;
        socket.emit('partija:spreman', { partijaId: m2.partijaId });
        await odb2;
        sat.unaprijedi(1);
        await runda2;
        return { socket, attemptId: pokusaj2.id };
      })();
      expect((await dohvatiPokusajPoId(attemptId))?.status).toBe('u_tijeku');
      void s2;
    } finally {
      socket.disconnect();
    }
  });

  it('Client Ready: napuštanje tijekom pripreme → tehnicki_prekinuto', async () => {
    const gost = await stvoriGostSesiju();
    igraciZaBrisanje.push(gost.igracId);
    const socket = await spoji(gost.token);
    try {
      const definicija = definicijaIzazova('IZ-L1-DV-01');
      const pokusaj = await umetniRezerviraniPokusaj({
        igracId: gost.igracId,
        requestId: randomUUID(),
        definicija,
        accountTypeAtStart: 'gost',
        seed: 'leave-prep',
      });
      const pripremaP = cekaj<PocetakPartije>(socket, 'partija:pocetak', (p) => p.fazaPocetka === 'priprema');
      const ponistenaP = cekaj<{ partijaId: string }>(socket, 'partija:ponistena');
      const motor = await posluzitelj.voditeljIzazova!.pokreniPartiju({
        attemptId: pokusaj.id,
        igracId: gost.igracId,
        challengeId: 'IZ-L1-DV-01',
      });
      expect(motor.ok).toBe(true);
      await pripremaP;
      socket.emit('partija:izadji');
      await ponistenaP;
      let redak = await dohvatiPokusajPoId(pokusaj.id);
      for (let i = 0; i < 40 && redak?.status === 'u_tijeku'; i += 1) {
        await new Promise((r) => setTimeout(r, 50));
        redak = await dohvatiPokusajPoId(pokusaj.id);
      }
      expect(redak?.status).toBe('tehnicki_prekinuto');
    } finally {
      socket.disconnect();
    }
  });

  it('Client Ready: rani spreman prije unlocka + retry nakon CAS-a', async () => {
    const gost = await stvoriGostSesiju();
    igraciZaBrisanje.push(gost.igracId);
    const socket = await spoji(gost.token);
    try {
      const definicija = definicijaIzazova('IZ-L1-DV-01');
      const pokusaj = await umetniRezerviraniPokusaj({
        igracId: gost.igracId,
        requestId: randomUUID(),
        definicija,
        accountTypeAtStart: 'gost',
        seed: 'slow-cas',
      });
      const pripremaP = cekaj<PocetakPartije>(socket, 'partija:pocetak', (p) => p.fazaPocetka === 'priprema');
      const odbrojavanjeP = cekaj<PocetakPartije>(socket, 'partija:pocetak', (p) => p.pocetakIso != null);
      const rundaP = cekaj<RundaOtvorena>(socket, 'partija:runda-otvorena');

      const motorP = posluzitelj.voditeljIzazova!.pokreniPartiju({
        attemptId: pokusaj.id,
        igracId: gost.igracId,
        challengeId: 'IZ-L1-DV-01',
      });
      const priprema = await pripremaP;
      // Rani emit u utrci s CAS-om — može biti odbačen ako unlock još nije gotov.
      socket.emit('partija:spreman', { partijaId: priprema.partijaId });
      const motor = await motorP;
      expect(motor.ok).toBe(true);
      if (!motor.ok) throw new Error(motor.razlog);
      // Idempotentni retry nakon što je sesija registrirana.
      socket.emit('partija:spreman', { partijaId: motor.partijaId });
      const odb = await odbrojavanjeP;
      expect(odb.pocetakIso).toBeTruthy();
      sat.unaprijedi(1);
      await rundaP;
    } finally {
      socket.disconnect();
    }
  });
});

describe('Izazov PR03 — parametrizirani start (uzorak pravilnika/formata)', () => {
  let posluzitelj: Posluzitelj;
  const igraciZaBrisanje: string[] = [];

  beforeAll(async () => {
    posluzitelj = await izgradiPosluzitelj({
      socketOgranicenja: { handshakePoIpMinuti: 1_000 },
      postavkeMotora: {
        timerOnemogucen: true,
        odgodaPocetkaPartijeMs: 0,
        trajanjeIzboraSustavaMs: 0,
      },
    });
    await posluzitelj.app.listen({ port: 0, host: '127.0.0.1' });
  });

  afterAll(async () => {
    await posluzitelj.zaustavi();
    for (const id of igraciZaBrisanje) {
      const sudjelovanja = await baza
        .select({ partijaId: sudioniciPartije.partijaId })
        .from(sudioniciPartije)
        .where(eq(sudioniciPartije.igracId, id));
      const botIds: string[] = [];
      for (const { partijaId } of sudjelovanja) {
        const sudionici = await baza
          .select({ igracId: sudioniciPartije.igracId })
          .from(sudioniciPartije)
          .where(eq(sudioniciPartije.partijaId, partijaId));
        for (const s of sudionici) {
          if (s.igracId !== id) botIds.push(s.igracId);
        }
        await baza.delete(prijave).where(eq(prijave.partijaId, partijaId));
        await baza.delete(potezi).where(eq(potezi.partijaId, partijaId));
        await baza.delete(obracuniPartija).where(eq(obracuniPartija.partijaId, partijaId));
        await baza.delete(sudioniciPartije).where(eq(sudioniciPartije.partijaId, partijaId));
        await baza.delete(partije).where(eq(partije.id, partijaId));
      }
      await baza.delete(pokusajiIzazova).where(eq(pokusajiIzazova.igracId, id));
      await baza.delete(igraci).where(eq(igraci.id, id));
      for (const botId of botIds) {
        await baza.delete(igraci).where(eq(igraci.id, botId));
      }
    }
  });

  const uzorak: { id: 'IZ-L1-DV-01' | 'IZ-L1-TR-01' | 'IZ-L1-CE-01' | 'IZ-L1-TR-04' | 'IZ-L1-TR-02' | 'IZ-L1-DV-03' | 'IZ-L1-DV-05'; pravila: PravilnikPartije; broj: 2 | 3 | 4; sek: number }[] = [
    { id: 'IZ-L1-DV-01', pravila: 'klasicni', broj: 2, sek: 30 },
    { id: 'IZ-L1-TR-01', pravila: 'klasicni', broj: 3, sek: 30 },
    { id: 'IZ-L1-CE-01', pravila: 'klasicni', broj: 4, sek: 30 },
    { id: 'IZ-L1-TR-04', pravila: 'klasicni', broj: 3, sek: 30 },
    { id: 'IZ-L1-TR-02', pravila: 'klasicni', broj: 3, sek: 15 },
    { id: 'IZ-L1-DV-03', pravila: 'klasicni', broj: 2, sek: 30 },
    { id: 'IZ-L1-DV-05', pravila: 'klasicni', broj: 2, sek: 15 },
  ];

  it.each(uzorak)('$id: $pravila / $broj igrača / $sek s', async ({ id, pravila, broj, sek }) => {
    const gost = await stvoriGostSesiju();
    igraciZaBrisanje.push(gost.igracId);
    const adresaPodaci = posluzitelj.app.server.address();
    const adresa = `http://127.0.0.1:${typeof adresaPodaci === 'object' && adresaPodaci ? adresaPodaci.port : 0}`;
    const socket = await new Promise<ClientSocket>((resolve, reject) => {
      const s = ioClient(adresa, { auth: { token: gost.token }, forceNew: true });
      s.once('connect', () => resolve(s));
      s.once('connect_error', reject);
    });
    try {
      const definicija = definicijaIzazova(id);
      expect(definicija.pravila).toBe(pravila);
      expect(definicija.brojIgraca).toBe(broj);
      expect(definicija.turnDurationMs).toBe(sek * 1000);

      const pokusaj = await umetniRezerviraniPokusaj({
        igracId: gost.igracId,
        requestId: randomUUID(),
        definicija,
        accountTypeAtStart: 'gost',
        seed: id,
      });
      const pocetakPromise = new Promise<PocetakPartije>((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('pocetak')), 10_000);
        socket.once('partija:pocetak', (p: PocetakPartije) => {
          clearTimeout(t);
          resolve(p);
        });
      });
      const motor = await posluzitelj.voditeljIzazova!.pokreniPartiju({
        attemptId: pokusaj.id,
        igracId: gost.igracId,
        challengeId: id,
      });
      expect(motor.ok).toBe(true);
      const pocetak = await pocetakPromise;
      expect(pocetak.pravila).toBe(pravila);
      expect(pocetak.sjedala).toHaveLength(broj);
      expect(pocetak.izazov?.humanTurnDurationMs).toBe(sek * 1000);
      expect(pocetak.izazov?.botTurnDurationMs).toBe(0);
      // Živi trajanjePotezaSek = rok aktivnog sjedala (čovjek sek ili bot 0).
      expect([sek, 0]).toContain(pocetak.trajanjePotezaSek);
      expect(pocetak.sjedala.filter((s) => s.jeBot)).toHaveLength(broj - 1);
    } finally {
      socket.disconnect();
    }
  });
});
