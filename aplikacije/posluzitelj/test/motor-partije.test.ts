import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client';
import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { createHash } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import {
  zadnjaDva,
  type Eliminacija,
  type KrajPartije,
  type PocetakPartije,
  type PravilnikPartije,
  type RundaOtvorena,
  type StanjePartije,
} from 'zajednicko';
import { izgradiPosluzitelj } from '../src/server.js';
import { baza } from '../src/baza/klijent.js';
import { partije, rijeci, sesije, sudioniciPartije, ucinakPosebneRijeci } from '../src/baza/shema.js';
import { stvoriKontroliraniSat, type Sat } from '../src/igra/sat.js';

let app: FastifyInstance;
let adresa: string;
let zaustavi: () => Promise<void>;
let zapocniJavnuPartiju: Awaited<ReturnType<typeof izgradiPosluzitelj>>['zapocniJavnuPartiju'];

beforeAll(async () => {
  ({ app, zaustavi, zapocniJavnuPartiju } = await izgradiPosluzitelj({
    postavkeMotora: { tolerancijaPrekidaMs: 50 },
    socketOgranicenja: { handshakePoIpMinuti: 1_000 },
  }));
  await app.listen({ port: 0, host: '127.0.0.1' });
  const podaci = app.server.address();
  const port = typeof podaci === 'object' && podaci ? podaci.port : 0;
  adresa = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await zaustavi();
});

interface Igrac {
  token: string;
  igracId: string;
  authToken: string;
  socket: ClientSocket;
}

async function javniIgracId(token: string): Promise<string> {
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const [sesija] = await baza.select({ igracId: sesije.igracId }).from(sesije).where(eq(sesije.tokenHash, tokenHash));
  if (!sesija) throw new Error('Guest sesija nije pronađena');
  return sesija.igracId;
}

function spojiIgraca(token = `gost.${randomUUID().replaceAll('-', '')}`, ciljnaAdresa = adresa): Promise<Igrac> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(ciljnaAdresa, { auth: { token }, forceNew: true });
    socket.on('connect', async () => {
      const igracId = await javniIgracId(token);
      resolve({ token: igracId, igracId, authToken: token, socket });
    });
    socket.on('connect_error', reject);
  });
}

function spojiIgracaIPricekajStanje(
  token: string,
  ciljnaAdresa = adresa,
): Promise<{ igrac: Igrac; stanje: StanjePartije }> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(ciljnaAdresa, { auth: { token }, forceNew: true, autoConnect: false });
    let spojeno = false;
    let stanje: StanjePartije | null = null;
    const dovrsi = () => {
      if (spojeno && stanje) void javniIgracId(token).then((igracId) => resolve({ igrac: { token: igracId, igracId, authToken: token, socket }, stanje }));
    };
    socket.once('connect', () => {
      spojeno = true;
      dovrsi();
    });
    socket.once('partija:stanje', (novoStanje) => {
      stanje = novoStanje;
      dovrsi();
    });
    socket.once('connect_error', reject);
    socket.connect();
  });
}

function spojiIgracaIPricekajStanjeIKraj(
  token: string,
  ciljnaAdresa = adresa,
): Promise<{ igrac: Igrac; stanje: StanjePartije; kraj: KrajPartije }> {
  return new Promise((resolve, reject) => {
    const socket = ioClient(ciljnaAdresa, { auth: { token }, forceNew: true, autoConnect: false });
    let stanje: StanjePartije | null = null;
    let kraj: KrajPartije | null = null;
    const dovrsi = () => {
      if (stanje && kraj) void javniIgracId(token).then((igracId) => resolve({ igrac: { token: igracId, igracId, authToken: token, socket }, stanje, kraj }));
    };
    socket.once('partija:stanje', (poruka) => {
      stanje = poruka;
      dovrsi();
    });
    socket.once('partija:kraj', (poruka) => {
      kraj = poruka;
      dovrsi();
    });
    socket.once('connect_error', reject);
    socket.connect();
  });
}

function odgodi(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Čeka stvarni DB status `zavrsena`, ne kratki zidni rok.
 * Završni upis prvo čeka in-flight početni upis (do 2000 ms), zatim transakciju;
 * uz toleranciju prekida i mogući retry prvi pokušaj upisa 2000 ms na CI-u
 * povremeno istekne iako partija uredno završi. Tvrdnja pobjednika ostaje ista.
 */
async function cekajZavrsenuPartiju(partijaId: string, timeoutMs = 10_000): Promise<void> {
  const istek = Date.now() + timeoutMs;
  let zadnjiStatus: string | undefined;
  while (Date.now() < istek) {
    const [partija] = await baza
      .select({ status: partije.status })
      .from(partije)
      .where(eq(partije.id, partijaId));
    zadnjiStatus = partija?.status;
    if (zadnjiStatus === 'zavrsena') return;
    await odgodi(20);
  }
  throw new Error(
    `Partija ${partijaId} nije završena unutar ${timeoutMs} ms (status: ${zadnjiStatus ?? 'nema retka'}).`,
  );
}

async function pokreniPartiju(
  ciljnaAdresa = adresa,
): Promise<{ igraci: Igrac[]; pocetak: PocetakPartije; runda: RundaOtvorena }> {
  const igraci = await Promise.all(Array.from({ length: 3 }, () => spojiIgraca(`gost.${randomUUID().replaceAll('-', '')}`, ciljnaAdresa)));
  const pocetakPromise = new Promise<PocetakPartije>((resolve) => igraci[0]!.socket.once('partija:pocetak', resolve));
  const rundaPromise = cekajRunduOtvorenu(igraci[0]!.socket);
  for (const igrac of igraci) igrac.socket.emit('red:udji', { mod: 'tri_igraca', pravila: 'klasicni' });
  const [pocetak, runda] = await Promise.all([pocetakPromise, rundaPromise]);
  return { igraci, pocetak, runda };
}

function odspojiIgrace(igraci: readonly Igrac[]): void {
  for (const igrac of igraci) {
    if (igrac.socket.connected) igrac.socket.disconnect();
  }
}

function cekajJedanOd<T extends string>(
  socket: ClientSocket,
  eventi: T[],
): Promise<{ event: T; payload: unknown }> {
  return new Promise((resolve) => {
    const funkcije = eventi.map((event) => {
      const fn = (payload: unknown) => {
        for (const [drugiEvent, drugaFn] of parovi) socket.off(drugiEvent, drugaFn);
        resolve({ event, payload });
      };
      return [event, fn] as const;
    });
    const parovi = funkcije;
    for (const [event, fn] of funkcije) socket.on(event, fn);
  });
}

/** Ceka da sustav otkrije rijec za otvaranje runde (1. runda, nakon eliminacije ili kaladont-efekta). */
function cekajRunduOtvorenu(socket: ClientSocket): Promise<RundaOtvorena> {
  return new Promise((resolve) => socket.on('partija:runda-otvorena', resolve));
}

/** Čeka prvu rundu strogo veću od `trenutnaRunda` (izbjegava stale listener / pogrešnu rundu). */
function cekajSljedecuRundu(socket: ClientSocket, trenutnaRunda: number): Promise<RundaOtvorena> {
  return new Promise((resolve) => {
    function handler(runda: RundaOtvorena) {
      if (runda.runda <= trenutnaRunda) return;
      socket.off('partija:runda-otvorena', handler);
      resolve(runda);
    }
    socket.on('partija:runda-otvorena', handler);
  });
}

/**
 * Ceka potez:prihvacen ciji je autor bas `igracId` - potrebno jer je 'potez:prihvacen' broadcast
 * svima u sobi, pa bi listener na necijem tudjem socketu mogao uhvatiti "jos u letu" broadcast
 * prethodnog poteza umjesto sljedeceg (svaki igrac je istovremeno i mover i promatrac).
 */
function cekajPrihvacenOdIgraca(
  socket: ClientSocket,
  igracId: string,
): Promise<{
  igracId: string;
  rijec: string;
  trazenaSlova: string;
  sljedeciId: string;
  turnToken: string;
  predajePotez?: boolean;
}> {
  return new Promise((resolve) => {
    function handler(p: {
      igracId: string;
      rijec: string;
      trazenaSlova: string;
      sljedeciId: string;
      turnToken: string;
      predajePotez?: boolean;
    }) {
      if (p.igracId !== igracId) return;
      socket.off('potez:prihvacen', handler);
      resolve(p);
    }
    socket.on('potez:prihvacen', handler);
  });
}

/** Prvi matching event s bilo kojeg socketa; skida listenere čim stigne. */
function cekajEventNaBiloKojem<T>(
  socketi: readonly ClientSocket[],
  ime: string,
  predikat: (payload: T) => boolean = () => true,
  timeoutMs = 8_000,
  kontekst = '',
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ocisti();
      reject(new Error(`Timeout ${timeoutMs}ms čekajući ${ime} na ${socketi.length} socketa${kontekst ? ` (${kontekst})` : ''}`));
    }, timeoutMs);
    const parovi: Array<readonly [ClientSocket, (payload: T) => void]> = socketi.map((socket) => {
      const handler = (payload: T) => {
        if (!predikat(payload)) return;
        clearTimeout(timer);
        ocisti();
        resolve(payload);
      };
      socket.on(ime, handler);
      return [socket, handler] as const;
    });
    function ocisti() {
      for (const [socket, handler] of parovi) socket.off(ime, handler);
    }
  });
}

/** Kandidat s grupama - potrebno jer potez troši SVE grupe oblika (RS-28/RS-29, ADR-013). */
interface KandidatRijec {
  rijec: string;
  grupe: string[];
}

async function kandidatiNaPrefiks(prefiks: string, limit: number): Promise<KandidatRijec[]> {
  return baza
    .select({ rijec: rijeci.rijec, grupe: rijeci.grupe })
    .from(rijeci)
    .where(and(eq(rijeci.aktivna, true), eq(rijeci.prvaDva, prefiks)))
    .limit(limit);
}

async function grupeRijeci(rijec: string): Promise<string[]> {
  const [redak] = await baza
    .select({ grupe: rijeci.grupe })
    .from(rijeci)
    .where(eq(rijeci.rijec, rijec))
    .limit(1);
  return redak?.grupe ?? [];
}

function jeIgriva(kandidat: KandidatRijec, potrosene: ReadonlySet<string>): boolean {
  return kandidat.grupe.every((grupa) => !potrosene.has(grupa));
}

function uzGrupe(potrosene: ReadonlySet<string>, grupe: readonly string[]): Set<string> {
  const novo = new Set(potrosene);
  for (const grupa of grupe) novo.add(grupa);
  return novo;
}

/** Postoji li igriva rijec (nijedna grupa potrosena) koja nastavlja na zadnja dva grafema kandidata. */
async function imaZivNastavak(kandidat: KandidatRijec, potrosene: ReadonlySet<string>): Promise<boolean> {
  const nakon = uzGrupe(potrosene, kandidat.grupe);
  const nastavci = await kandidatiNaPrefiks(zadnjaDva(kandidat.rijec), 50);
  return nastavci.some((n) => n.rijec !== kandidat.rijec && jeIgriva(n, nakon));
}

/** Igriva rijec koja pocinje na zadane grafeme i sama ima daljnji nastavak (server bi je inace odmah eliminirao). */
async function pronadjiRijecNaPrefiks(prefiks: string, potrosene: ReadonlySet<string>): Promise<string> {
  const rezultati = await kandidatiNaPrefiks(prefiks, 100);
  // Preskoči CI mrtve nastavke (*aax): imaju odgovor 0, pa bi sljedeći potez bio mrtva_slova.
  for (const kandidat of rezultati) {
    if (jeIgriva(kandidat, potrosene) && (await imaZivNastavak(kandidat, potrosene))) return kandidat.rijec;
  }
  throw new Error(`Nema "zive" rijeci za prefiks ${prefiks}`);
}

/** Igriva riječ bez živog nastavka — igranje eliminira sljedećeg (mrtva slova). */
async function pronadjiRijecBezNastavka(prefiks: string, potrosene: ReadonlySet<string>): Promise<string> {
  const rezultati = await kandidatiNaPrefiks(prefiks, 300);
  for (const kandidat of rezultati) {
    if (jeIgriva(kandidat, potrosene) && !(await imaZivNastavak(kandidat, potrosene))) return kandidat.rijec;
  }
  throw new Error(`Nema riječi bez nastavka za prefiks ${prefiks}`);
}

/** Prvi aktivni igrač u krugu sjedala nakon `odId` (isti model kao sljedeciAktivni na serveru). */
function sljedeciUKrugu(
  sjedala: readonly { igracId: string }[],
  odId: string,
  aktivni: ReadonlySet<string>,
): string {
  const poredak = sjedala.map((sjedalo) => sjedalo.igracId);
  const pocetni = poredak.indexOf(odId);
  if (pocetni < 0) throw new Error(`Igrač ${odId} nije u sjedalima`);
  for (let pomak = 1; pomak <= poredak.length; pomak += 1) {
    const kandidat = poredak[(pocetni + pomak) % poredak.length]!;
    if (aktivni.has(kandidat)) return kandidat;
  }
  throw new Error(`Nema sljedećeg aktivnog nakon ${odId}`);
}

/**
 * Trazi lanac stvarnih rijeci (svaka sa zivim nastavkom, inace bi server sam eliminirao sljedeceg
 * igraca umjesto da normalno prihvati potez) koji pocinje na `prefiks` i zavrsava rijecju na "ka" -
 * potrebno jer sustav (ne test) bira pocetnu rijec runde pa se unaprijed ne zna trazeni dvograf.
 * BFS po dvografima (ne po rijecima), uz pracenje potrosenih grupa duz puta (ADR-013).
 */
async function pronadjiLanacDoKa(
  prefiks: string,
  pocetnePotrosene: ReadonlySet<string>,
): Promise<string[] | null> {
  interface Cvor {
    prefiks: string;
    put: string[];
    potrosene: Set<string>;
  }
  let razina: Cvor[] = [{ prefiks, put: [], potrosene: new Set(pocetnePotrosene) }];
  const posjeceniPrefiksi = new Set([prefiks]);

  for (let dubina = 0; dubina < 6 && razina.length > 0; dubina += 1) {
    const sljedecaRazina: Cvor[] = [];
    for (const cvor of razina) {
      // ciljano: rijeci na trazeni prefiks koje ZAVRSAVAJU na "ka" (dovoljno raznolik uzorak iz baze)
      const kaKandidati = await baza
        .select({ rijec: rijeci.rijec, grupe: rijeci.grupe })
        .from(rijeci)
        .where(and(eq(rijeci.aktivna, true), eq(rijeci.prvaDva, cvor.prefiks), eq(rijeci.zadnjaDva, 'ka')))
        .limit(50);
      for (const kandidat of kaKandidati) {
        if (jeIgriva(kandidat, cvor.potrosene) && (await imaZivNastavak(kandidat, cvor.potrosene))) {
          return [...cvor.put, kandidat.rijec];
        }
      }

      const rezultati = await kandidatiNaPrefiks(cvor.prefiks, 300);
      const kandidati = rezultati.filter(
        (k) => jeIgriva(k, cvor.potrosene) && !cvor.put.includes(k.rijec),
      );

      for (const kandidat of kandidati.slice(0, 15)) {
        const noviPrefiks = zadnjaDva(kandidat.rijec);
        if (posjeceniPrefiksi.has(noviPrefiks)) continue;
        if (!(await imaZivNastavak(kandidat, cvor.potrosene))) continue;
        posjeceniPrefiksi.add(noviPrefiks);
        sljedecaRazina.push({
          prefiks: noviPrefiks,
          put: [...cvor.put, kandidat.rijec],
          potrosene: uzGrupe(cvor.potrosene, kandidat.grupe),
        });
      }
    }
    razina = sljedecaRazina;
  }
  return null;
}

describe('motor partije - kraj do kraja koristeći samo "ne znam"', () => {
  it('vraća trenutačno stanje partije za resinkronizaciju', async () => {
    const igraci = await Promise.all([spojiIgraca(), spojiIgraca(), spojiIgraca()]);
    const pocetakPromise = new Promise<PocetakPartije>((resolve) => {
      igraci[0]!.socket.on('partija:pocetak', resolve);
    });
    const rundaPromise = cekajRunduOtvorenu(igraci[0]!.socket);

    for (const igrac of igraci) igrac.socket.emit('red:udji', { mod: 'tri_igraca', pravila: 'klasicni' });
    const pocetak = await pocetakPromise;
    const runda = await rundaPromise;

    const stanjePromise = new Promise<StanjePartije>((resolve) => {
      igraci[1]!.socket.once('partija:stanje', resolve);
    });
    igraci[1]!.socket.emit('partija:stanje');
    const stanje = await stanjePromise;

    expect(stanje.partijaId).toBe(pocetak.partijaId);
    expect(stanje.mojIgracId).toBe(igraci[1]!.igracId);
    expect(stanje.sjedala).toHaveLength(3);
    expect(stanje.naPotezuId).toBe(runda.naPotezuId);
    expect(stanje.trazenaSlova).toBe(runda.trazenaSlova);
    expect(stanje.sustavBiraRijec).toBe(false);
    expect(stanje.brojIskoristenih).toBeGreaterThan(0);
    expect(stanje.zadnjaRijec).toBe(runda.rijec);
    expect(stanje.zadnjaRijecIgracId).toBeNull();
    expect(stanje.zadnjaRijecVrsta).toBe('sustav_rijec');

    for (const igrac of igraci) igrac.socket.disconnect();
  });

  it('partija završava s 3 plasmana i bodovima koji poštuju bodovanje-i-rangovi.md', async () => {
    const igraci = await Promise.all([spojiIgraca(), spojiIgraca(), spojiIgraca()]);

    const pocetakPromise = new Promise<PocetakPartije>((resolve) => {
      igraci[0]!.socket.on('partija:pocetak', resolve);
    });
    const prvaRundaPromise = cekajRunduOtvorenu(igraci[0]!.socket);
    for (const igrac of igraci) igrac.socket.emit('red:udji', { mod: 'tri_igraca', pravila: 'klasicni' });
    const pocetak = await pocetakPromise;
    const prvaRunda = await prvaRundaPromise;

    let naPotezuId = prvaRunda.naPotezuId;
    let krajPoruka: KrajPartije | null = null;
    let igracKrajaId: string | null = null;

    for (let i = 0; i < 15 && !krajPoruka; i += 1) {
      const igrac = igraci.find((ig) => ig.igracId === naPotezuId)!;
      const cekanje = cekajJedanOd(igrac.socket, ['partija:runda-otvorena', 'partija:kraj']);
      igrac.socket.emit('potez:ne-znam');
      const { event, payload } = await cekanje;
      if (event === 'partija:kraj') {
        krajPoruka = payload as KrajPartije;
        igracKrajaId = igrac.igracId;
      } else {
        naPotezuId = (payload as RundaOtvorena).naPotezuId;
      }
    }

    expect(krajPoruka).not.toBeNull();
    expect(krajPoruka!.partijaId).toBe(pocetak.partijaId);
    const plasmani = krajPoruka!.plasmani;
    expect(plasmani).toHaveLength(3);
    expect(new Set(plasmani.map((p) => p.plasman))).toEqual(new Set([1, 2, 3]));
    for (const p of plasmani) {
      expect(p.bodovi).toBeGreaterThanOrEqual(0);
      expect(p.bodovi).toBeLessThanOrEqual(7);
      // spojiIgraca koristi gost.* tokene — javni profil samo za registrirane/admine
      expect(p.javniProfil).toBe(false);
    }
    expect(krajPoruka!.mojeIskustvo).not.toBeNull();
    expect(krajPoruka!.mojeIskustvo!.osvojenoIskustvo).toBeGreaterThanOrEqual(0);
    const [spremljeniRezultat] = await baza
      .select({ iskustvo: sudioniciPartije.iskustvo })
      .from(sudioniciPartije)
      .where(and(eq(sudioniciPartije.partijaId, pocetak.partijaId), eq(sudioniciPartije.igracId, igracKrajaId!)));
    expect(spremljeniRezultat?.iskustvo).toBe(krajPoruka!.mojeIskustvo!.osvojenoIskustvo);

    const spremljeniSudionici = await baza
      .select({ igracId: sudioniciPartije.igracId, plasman: sudioniciPartije.plasman, nacinIspadanja: sudioniciPartije.nacinIspadanja, iskustvo: sudioniciPartije.iskustvo })
      .from(sudioniciPartije)
      .where(eq(sudioniciPartije.partijaId, pocetak.partijaId));
    expect(spremljeniSudionici).toHaveLength(3);
    expect(spremljeniSudionici.filter((sudionik) => sudionik.plasman !== 1).every((sudionik) => sudionik.nacinIspadanja === 'ne_znam')).toBe(true);
    expect(spremljeniSudionici.find((sudionik) => sudionik.plasman === 1)?.nacinIspadanja).toBe('pobjednik');

    const igracKraja = igraci.find((igrac) => igrac.igracId === igracKrajaId)!;
    const profil = await fetch(`${adresa}/api/profil`, { headers: { authorization: `Bearer ${igracKraja.authToken}` } });
    const podaciProfila = (await profil.json()) as { dnk: { osi: unknown[] } };
    expect(profil.status).toBe(200);
    expect(krajPoruka!.mojDnk?.poslije).toEqual(podaciProfila.dnk.osi);

    for (const igrac of igraci) igrac.socket.disconnect();
  });

  it('prihvaća valjan potez stvarnom riječi iz uvezenog rječnika i emitira potez:prihvacen', async () => {
    const igraci = await Promise.all([spojiIgraca(), spojiIgraca(), spojiIgraca()]);

    const pocetakPromise = new Promise<PocetakPartije>((resolve) => {
      igraci[0]!.socket.on('partija:pocetak', resolve);
    });
    const rundaPromise = cekajRunduOtvorenu(igraci[0]!.socket);
    for (const igrac of igraci) igrac.socket.emit('red:udji', { mod: 'tri_igraca', pravila: 'klasicni' });
    await pocetakPromise;
    const runda = await rundaPromise;

    const otvarac = igraci.find((ig) => ig.token === runda.naPotezuId)!;
    const potrosene = new Set(await grupeRijeci(runda.rijec));
    const rijecZaIgru = await pronadjiRijecNaPrefiks(runda.trazenaSlova, potrosene);

    const prihvacenoPromise = new Promise<{ trazenaSlova: string; sljedeciId: string }>((resolve) => {
      otvarac.socket.on('potez:prihvacen', resolve);
    });
    const odbijenoPromise = new Promise((resolve) => otvarac.socket.on('potez:odbijen', resolve));

    otvarac.socket.emit('potez:rijec', { rijec: rijecZaIgru });

    const rezultat = await Promise.race([prihvacenoPromise, odbijenoPromise]);
    expect(rezultat).toHaveProperty('trazenaSlova', zadnjaDva(rijecZaIgru));

    const stanjePromise = new Promise<StanjePartije>((resolve) => {
      igraci[1]!.socket.once('partija:stanje', resolve);
    });
    igraci[1]!.socket.emit('partija:stanje');
    const stanje = await stanjePromise;
    expect(stanje.zadnjaRijec).toBe(rijecZaIgru);
    expect(stanje.zadnjaRijecIgracId).toBe(otvarac.token);
    expect(stanje.zadnjaRijecVrsta).toBe('rijec');
    expect(stanje.zavrsena).toBe(false);

    for (const igrac of igraci) igrac.socket.disconnect();
  });

  it('odbija potez sa starim turn tokenom nakon promjene poteza', async () => {
    const { igraci, runda } = await pokreniPartiju();
    const otvarac = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
    const rijecZaIgru = await pronadjiRijecNaPrefiks(
      runda.trazenaSlova,
      new Set(await grupeRijeci(runda.rijec)),
    );
    const prihvacenoPromise = new Promise<{ sljedeciId: string }>((resolve) => {
      otvarac.socket.on('potez:prihvacen', (poruka: { igracId: string; sljedeciId: string }) => {
        if (poruka.igracId === otvarac.token) resolve(poruka);
      });
    });
    otvarac.socket.emit('potez:rijec', { rijec: rijecZaIgru, turnToken: runda.turnToken });
    const prihvaceno = await prihvacenoPromise;
    const sljedeci = igraci.find((igrac) => igrac.token === prihvaceno.sljedeciId)!;
    const odbijenoPromise = new Promise<{ kod: string }>((resolve) => {
      sljedeci.socket.once('potez:odbijen', resolve);
    });

    sljedeci.socket.emit('potez:rijec', { rijec: rijecZaIgru, turnToken: runda.turnToken });

    await expect(odbijenoPromise).resolves.toMatchObject({ kod: 'STARI_TURN_TOKEN' });
    odspojiIgrace(igraci);
  });

  it('RS-09: prekid na potezu eliminira igrača i daje bod napadaču', async () => {
    const igraci = await Promise.all([spojiIgraca(), spojiIgraca(), spojiIgraca()]);
    try {
      const pocetakPromise = new Promise<PocetakPartije>((resolve) => {
        igraci[0]!.socket.once('partija:pocetak', resolve);
      });
      const rundaPromise = cekajRunduOtvorenu(igraci[0]!.socket);
      for (const igrac of igraci) igrac.socket.emit('red:udji', { mod: 'tri_igraca', pravila: 'klasicni' });
      const pocetak = await pocetakPromise;
      const runda = await rundaPromise;

      const otvarac = igraci.find((ig) => ig.token === runda.naPotezuId)!;
      const rijecZaIgru = await pronadjiRijecNaPrefiks(
        runda.trazenaSlova,
        new Set(await grupeRijeci(runda.rijec)),
      );

      const kontekstPoteza = `otvarac=${otvarac.token} partija=${pocetak.partijaId}`;
      const ishodPoteza = cekajJedanOd(otvarac.socket, ['potez:prihvacen', 'potez:odbijen']);
      otvarac.socket.emit('potez:rijec', { rijec: rijecZaIgru, turnToken: runda.turnToken });
      const ishod = await Promise.race([
        ishodPoteza,
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error(`Timeout 8000ms čekajući potez (${kontekstPoteza})`)), 8_000);
        }),
      ]);
      if (ishod.event === 'potez:odbijen') {
        throw new Error(`Potez odbijen umjesto prihvaćen: ${(ishod.payload as { kod?: string }).kod ?? '?'}`);
      }
      const prihvaceno = ishod.payload as { igracId: string; sljedeciId: string };
      if (prihvaceno.igracId !== otvarac.token) {
        throw new Error(`Očekivan potez od ${otvarac.token}, stigao od ${prihvaceno.igracId}`);
      }

      const sljedeci = igraci.find((ig) => ig.token === prihvaceno.sljedeciId)!;
      const eliminacijaPromise = cekajEventNaBiloKojem<{ igracId: string; razlog: string; bodZa: string | null }>(
        igraci.map((ig) => ig.socket),
        'partija:eliminacija',
        (e) => e.igracId === sljedeci.token,
        8_000,
        `sljedeci=${sljedeci.token} partija=${pocetak.partijaId}`,
      );

      sljedeci.socket.emit('partija:izadji'); // prekid partije dok je na potezu (RS-09)

      const eliminacija = await eliminacijaPromise;
      expect(eliminacija.igracId).toBe(sljedeci.token);
      expect(eliminacija.razlog).toBe('prekid');
      expect(eliminacija.bodZa).toBe(otvarac.token); // napadac = autor zadnje prihvacene rijeci

      const preostali = igraci.filter((igrac) => igrac !== sljedeci);
      const pobjednik = preostali[1]!;
      const gubitnici = preostali.slice(0, 1);
      // Kraj čeka završni DB upis (osiguravanje početka + poteza + XP); CI treba više od 15s.
      // Forsiraj kraj preko izadji (odmah), ne disconnect+tolerancija — manje utrka s upisom.
      const krajPromise = cekajEventNaBiloKojem<KrajPartije>(
        [pobjednik.socket],
        'partija:kraj',
        () => true,
        30_000,
        `partija=${pocetak.partijaId} pobjednik=${pobjednik.token}`,
      );
      for (const gubitnik of gubitnici) gubitnik.socket.emit('partija:izadji');
      await krajPromise;

      const [spremljeniPrekid] = await baza
        .select({ nacinIspadanja: sudioniciPartije.nacinIspadanja, iskustvo: sudioniciPartije.iskustvo })
        .from(sudioniciPartije)
        .where(and(eq(sudioniciPartije.partijaId, pocetak.partijaId), eq(sudioniciPartije.igracId, sljedeci.igracId)));
      expect(spremljeniPrekid?.nacinIspadanja).toBe('prekid');
      expect(spremljeniPrekid?.iskustvo).toBe(0);
    } finally {
      odspojiIgrace(igraci);
    }
  }, 45_000);

  it('RS-10: istek tolerancije izvan poteza je samoeliminacija bez boda, igra se nastavlja', async () => {
    const igraci = await Promise.all([spojiIgraca(), spojiIgraca(), spojiIgraca()]);

    const pocetakPromise = new Promise<PocetakPartije>((resolve) => {
      igraci[0]!.socket.on('partija:pocetak', resolve);
    });
    const rundaPromise = cekajRunduOtvorenu(igraci[0]!.socket);
    for (const igrac of igraci) igrac.socket.emit('red:udji', { mod: 'tri_igraca', pravila: 'klasicni' });
    const pocetak = await pocetakPromise;
    const runda = await rundaPromise;

    const naPotezu = igraci.find((ig) => ig.token === runda.naPotezuId)!;
    const izvanPoteza = igraci.find((ig) => ig.token !== runda.naPotezuId)!;
    const promatrac = igraci.find((ig) => ig !== naPotezu && ig !== izvanPoteza)!;

    const eliminacijaPromise = new Promise<{ igracId: string; razlog: string; bodZa: string | null }>(
      (resolve) => {
        promatrac.socket.on('partija:eliminacija', resolve);
      },
    );

    izvanPoteza.socket.disconnect(); // prekid izvan poteza (RS-10)

    const eliminacija = await eliminacijaPromise;
    expect(eliminacija.igracId).toBe(izvanPoteza.token);
    expect(eliminacija.razlog).toBe('prekid');
    expect(eliminacija.bodZa).toBeNull(); // samoeliminacija - nitko ne dobiva bod

    const preostali = igraci.filter((igrac) => igrac !== izvanPoteza);
    const pobjednik = preostali[1]!;
    const gubitnici = preostali.slice(0, 1);
    const krajPromise = cekajEventNaBiloKojem<KrajPartije>(
      [pobjednik.socket],
      'partija:kraj',
      () => true,
      30_000,
      `RS-10 partija=${pocetak.partijaId}`,
    );
    for (const gubitnik of gubitnici) gubitnik.socket.emit('partija:izadji');
    await krajPromise;

    const [spremljeniPrekid] = await baza
      .select({ nacinIspadanja: sudioniciPartije.nacinIspadanja, iskustvo: sudioniciPartije.iskustvo })
      .from(sudioniciPartije)
      .where(and(eq(sudioniciPartije.partijaId, pocetak.partijaId), eq(sudioniciPartije.igracId, izvanPoteza.igracId)));
    expect(spremljeniPrekid).toEqual({ nacinIspadanja: 'prekid', iskustvo: 0 });

    odspojiIgrace(igraci);
  }, 45_000);

  it('RS-10 koristi stanje u trenutku prekida ako red tijekom tolerancije dođe do igrača', async () => {
    const { igraci, pocetak, runda } = await pokreniPartiju();
    const poredak = pocetak.sjedala.map((sjedalo) => sjedalo.igracId);
    const indeksNaPotezu = poredak.indexOf(runda.naPotezuId);
    const sljedeciId = poredak[(indeksNaPotezu + 1) % poredak.length]!;
    const naPotezu = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
    const sljedeci = igraci.find((igrac) => igrac.token === sljedeciId)!;
    const promatrac = igraci.find((igrac) => igrac !== naPotezu && igrac !== sljedeci)!;
    const rijecZaIgru = await pronadjiRijecNaPrefiks(
      runda.trazenaSlova,
      new Set(await grupeRijeci(runda.rijec)),
    );
    const prihvacenoPromise = cekajPrihvacenOdIgraca(promatrac.socket, naPotezu.token);
    const eliminacijaPromise = new Promise<Eliminacija>((resolve) => {
      promatrac.socket.on('partija:eliminacija', (eliminacija) => {
        if (eliminacija.igracId === sljedeciId) resolve(eliminacija);
      });
    });
    const stanjeNakonPreskakanja = new Promise<StanjePartije>((resolve) => {
      promatrac.socket.once('partija:stanje', resolve);
    });

    sljedeci.socket.disconnect();
    naPotezu.socket.emit('potez:rijec', { rijec: rijecZaIgru });
    const prihvaceno = await prihvacenoPromise;
    expect(prihvaceno.sljedeciId).toBe(sljedeciId);

    const eliminacija = await eliminacijaPromise;
    const stanje = await stanjeNakonPreskakanja;
    expect(eliminacija.razlog).toBe('prekid');
    expect(eliminacija.bodZa).toBeNull();
    expect(stanje.naPotezuId).not.toBe(sljedeciId);
    expect(stanje.trazenaSlova).toBe(prihvaceno.trazenaSlova);

    odspojiIgrace(igraci);
  });

  it('RS-09/RS-12: povratak unutar tolerancije obnavlja stanje bez eliminacije i resetiranja timera', async () => {
    const { igraci, runda } = await pokreniPartiju();
    const odspojeni = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
    const promatrac = igraci.find((igrac) => igrac !== odspojeni)!;
    const eliminacije: Eliminacija[] = [];
    promatrac.socket.on('partija:eliminacija', (eliminacija) => eliminacije.push(eliminacija));

    odspojeni.socket.disconnect();
    await odgodi(5);
    const { igrac: obnovljeni, stanje } = await spojiIgracaIPricekajStanje(odspojeni.authToken);

    expect(stanje.partijaId).toBeDefined();
    expect(stanje.naPotezuId).toBe(runda.naPotezuId);
    expect(stanje.istekPotezaIso).toBe(runda.istekPotezaIso);
    const reakcijaUSobi = new Promise<void>((resolve) => obnovljeni.socket.once('reakcija:nova', () => resolve()));
    promatrac.socket.emit('reakcija:posalji', { poruka: 'pozdrav' });
    await reakcijaUSobi;
    await odgodi(350);
    expect(eliminacije.filter((eliminacija) => eliminacija.igracId === odspojeni.token)).toHaveLength(0);

    odspojiIgrace([...igraci, obnovljeni]);
  });

  it('RS-18: zamjena veze u aktivnoj partiji ne pokreće eliminaciju', async () => {
    const { igraci, runda } = await pokreniPartiju();
    const zamijenjeni = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
    const promatrac = igraci.find((igrac) => igrac !== zamijenjeni)!;
    const eliminacije: Eliminacija[] = [];
    promatrac.socket.on('partija:eliminacija', (eliminacija) => eliminacije.push(eliminacija));

    const { igrac: novaVeza, stanje } = await spojiIgracaIPricekajStanje(zamijenjeni.authToken);

    expect(zamijenjeni.socket.connected).toBe(false);
    expect(stanje.naPotezuId).toBe(runda.naPotezuId);
    await odgodi(350);
    expect(eliminacije.filter((eliminacija) => eliminacija.igracId === zamijenjeni.token)).toHaveLength(0);

    odspojiIgrace([...igraci, novaVeza]);
  });

  it('RS-22: reconnect ne resetira cooldown reakcije', async () => {
    const { igraci } = await pokreniPartiju();
    const posiljatelj = igraci[0]!;
    const promatrac = igraci[1]!;
    const prvaReakcija = new Promise<void>((resolve) => promatrac.socket.once('reakcija:nova', () => resolve()));
    posiljatelj.socket.emit('reakcija:posalji', { poruka: 'pozdrav' });
    await prvaReakcija;

    posiljatelj.socket.disconnect();
    const novaVeza = await spojiIgraca(posiljatelj.authToken);
    let drugaReakcijaStigla = false;
    promatrac.socket.once('reakcija:nova', () => {
      drugaReakcijaStigla = true;
    });
    novaVeza.socket.emit('reakcija:posalji', { poruka: 'sorry' });
    await odgodi(100);

    expect(drugaReakcijaStigla).toBe(false);
    odspojiIgrace([...igraci, novaVeza]);
  });

  it('RS-23: reconnect ne resetira limit pokušaja poteza', async () => {
    const { igraci, runda } = await pokreniPartiju();
    const igracNaPotezu = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
    const prvaGreskaPromise = new Promise<{ kod: string }>((resolve) => {
      igracNaPotezu.socket.once('greska', resolve);
    });
    for (let pokusaj = 0; pokusaj < 4; pokusaj += 1) {
      igracNaPotezu.socket.emit('potez:rijec', { rijec: 'x' });
    }
    expect((await prvaGreskaPromise).kod).toBe('PREBRZO');

    igracNaPotezu.socket.disconnect();
    const novaVeza = await spojiIgraca(igracNaPotezu.authToken);
    const drugaGreskaPromise = new Promise<{ kod: string }>((resolve) => {
      novaVeza.socket.once('greska', resolve);
    });
    novaVeza.socket.emit('potez:rijec', { rijec: 'x' });

    expect((await drugaGreskaPromise).kod).toBe('PREBRZO');
    odspojiIgrace([...igraci, novaVeza]);
  });

  it('RS-11: dobrovoljni izlazak eliminira odmah bez tolerancije', async () => {
    const { igraci, runda } = await pokreniPartiju();
    const igracKojiIzlazi = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
    const promatrac = igraci.find((igrac) => igrac !== igracKojiIzlazi)!;
    const eliminacijaPromise = new Promise<Eliminacija>((resolve) => {
      promatrac.socket.once('partija:eliminacija', resolve);
    });

    igracKojiIzlazi.socket.emit('partija:izadji');
    igracKojiIzlazi.socket.emit('potez:ne-znam');
    const eliminacija = await eliminacijaPromise;

    expect(eliminacija.igracId).toBe(igracKojiIzlazi.token);
    expect(eliminacija.razlog).toBe('prekid');
    odspojiIgrace(igraci);
  });

  it('prijelaz traje 8 sekundi, reconnect ne resetira rok', async () => {
    // Početak blizu stvarnog Date.now(): usaoU u redu i dalje dolazi iz wall clocka.
    const sat = stvoriKontroliraniSat(Date.now());
    const posluzitelj = await izgradiPosluzitelj({
      postavkeMotora: { sat, trajanjeIzboraSustavaMs: 8_000, tolerancijaPrekidaMs: 1_000 },
      socketOgranicenja: { handshakePoIpMinuti: 1_000 },
    });
    let igraci: Igrac[] = [];
    let obnovljeni: Igrac | null = null;
    try {
      await posluzitelj.app.listen({ port: 0, host: '127.0.0.1' });
      const podaci = posluzitelj.app.server.address();
      const cilj = `http://127.0.0.1:${typeof podaci === 'object' && podaci ? podaci.port : 0}`;
      const partija = await pokreniPartiju(cilj);
      igraci = partija.igraci;
      const naPotezu = igraci.find((igrac) => igrac.igracId === partija.runda.naPotezuId)!;
      const ostali = igraci.filter((igrac) => igrac !== naPotezu);
      const promatrac = ostali[0]!;
      const rokovi: string[] = [];
      promatrac.socket.on('partija:sustav-bira-rijec', (poruka: { istekIzboraIso: string }) => rokovi.push(poruka.istekIzboraIso));
      const izborPromise = new Promise<{ istekIzboraIso: string }>((resolve) => promatrac.socket.once('partija:sustav-bira-rijec', resolve));
      let otvorenaU = 0;
      const novaRunda = new Promise<RundaOtvorena>((resolve) => {
        const slusajRundu = (poruka: RundaOtvorena) => {
          if (poruka.runda <= partija.runda.runda) return;
          promatrac.socket.off('partija:runda-otvorena', slusajRundu);
          otvorenaU = sat.sada();
          resolve(poruka);
        };
        promatrac.socket.on('partija:runda-otvorena', slusajRundu);
      });
      const pocetakPrijelaza = sat.sada();
      naPotezu.socket.emit('potez:ne-znam', { turnToken: partija.runda.turnToken });
      const izbor = await izborPromise;
      const rok = Date.parse(izbor.istekIzboraIso);
      expect(rok - pocetakPrijelaza).toBe(8_000);
      expect(otvorenaU).toBe(0);
      // Troboj: izlazak drugog preostalog tijekom prijelaza bi završio partiju — samo reconnect.
      naPotezu.socket.disconnect();
      const povratak = await spojiIgracaIPricekajStanje(naPotezu.authToken, cilj);
      obnovljeni = povratak.igrac;
      expect(povratak.stanje.sustavBiraRijec).toBe(true);
      expect(povratak.stanje.istekIzboraIso).toBe(izbor.istekIzboraIso);
      expect(povratak.stanje.eliminacije.some((eliminacija) => eliminacija.igracId === naPotezu.igracId)).toBe(true);
      sat.unaprijedi(8_000);
      await novaRunda;
      expect(otvorenaU).toBe(rok);
      expect(rokovi.every((vrijednost) => vrijednost === izbor.istekIzboraIso)).toBe(true);
    } finally {
      odspojiIgrace([...igraci, ...(obnovljeni ? [obnovljeni] : [])]);
      await posluzitelj.zaustavi();
    }
  }, 90_000);

  it('eliminirani igrač se nakon reconnecta vraća kao promatrač', async () => {
    const { igraci, runda } = await pokreniPartiju();
    const eliminirani = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
    const promatrac = igraci.find((igrac) => igrac !== eliminirani)!;
    const eliminacijaPromise = new Promise<Eliminacija>((resolve) => {
      promatrac.socket.once('partija:eliminacija', resolve);
    });
    eliminirani.socket.emit('potez:ne-znam');
    await eliminacijaPromise;
    eliminirani.socket.disconnect();

    const { igrac: novaVeza, stanje } = await spojiIgracaIPricekajStanje(eliminirani.authToken);

    expect(stanje.eliminacije.some((eliminacija) => eliminacija.igracId === eliminirani.token)).toBe(true);
    odspojiIgrace([...igraci, novaVeza]);
  });

  it('igrač koji se vrati nakon završetka dobiva stanje i personalizirani rezultat', async () => {
    const { igraci, pocetak, runda } = await pokreniPartiju();
    const buduciPobjednik = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
    const ostali = igraci.filter((igrac) => igrac !== buduciPobjednik);
    buduciPobjednik.socket.disconnect();
    for (const igrac of ostali) igrac.socket.emit('partija:izadji');

    await cekajZavrsenuPartiju(pocetak.partijaId);

    const rezultat = await spojiIgracaIPricekajStanjeIKraj(buduciPobjednik.authToken);

    expect(rezultat.stanje.partijaId).toBe(pocetak.partijaId);
    expect(rezultat.stanje.zavrsena).toBe(true);
    expect(rezultat.kraj.plasmani.find((p) => p.igracId === buduciPobjednik.token)?.plasman).toBe(1);
    expect(Date.parse(rezultat.kraj.prikazRezultataOdIso!) - Date.now()).toBeGreaterThan(3_000);
    expect(Date.parse(rezultat.kraj.prikazRezultataOdIso!) - Date.now()).toBeLessThanOrEqual(5_000);
    rezultat.igrac.socket.disconnect();
    const ponovljeni = await spojiIgracaIPricekajStanjeIKraj(buduciPobjednik.authToken);
    expect(ponovljeni.kraj.prikazRezultataOdIso).toBe(rezultat.kraj.prikazRezultataOdIso);
    odspojiIgrace([...igraci, rezultat.igrac, ponovljeni.igrac]);
  });

  it('reconnect tijekom spremanja: terminalna snimka bez privremenog partija:kraj', async () => {
    const { igraci, pocetak, runda } = await pokreniPartiju();
    const pobjednik = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
    const ostali = igraci.filter((igrac) => igrac !== pobjednik);

    const terminalnaSnimka = new Promise<StanjePartije>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('nema terminalne snimke')), 8_000);
      pobjednik.socket.on('partija:stanje', (stanje: StanjePartije) => {
        if (
          stanje.partijaId === pocetak.partijaId
          && stanje.zavrsena
          && stanje.statusSpremanja === 'spremanje_rezultata'
          && stanje.privremeniPlasmani?.length
          && stanje.prikazRezultataOdIso
        ) {
          clearTimeout(timer);
          resolve(stanje);
        }
      });
    });

    for (const igrac of ostali) igrac.socket.emit('partija:izadji');
    const snimka = await terminalnaSnimka;
    const rok = snimka.prikazRezultataOdIso!;

    pobjednik.socket.disconnect();
    // Prva snimka na reconnect + sync mikrotask: privremeni kraj ne smije doći
    // u istom handleru dok je status još spremanje_rezultata.
    const reconnect = await new Promise<{
      igrac: Igrac;
      stanje: StanjePartije;
      krajPriSnimci: KrajPartije | null;
      spremanjePriSnimci: boolean;
    }>((resolve, reject) => {
      const socket = ioClient(adresa, {
        auth: { token: pobjednik.authToken },
        forceNew: true,
        autoConnect: false,
      });
      let krajPriSnimci: KrajPartije | null = null;
      let spremanjePriSnimci = false;
      const timer = setTimeout(() => reject(new Error('reconnect bez snimke')), 8_000);
      socket.once('connect_error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
      socket.on('partija:kraj', (poruka: KrajPartije) => {
        krajPriSnimci = poruka;
      });
      socket.on('partija:spremanje-rezultata', () => {
        spremanjePriSnimci = true;
      });
      socket.once('partija:stanje', (stanje: StanjePartije) => {
        queueMicrotask(() => {
          clearTimeout(timer);
          void javniIgracId(pobjednik.authToken).then((igracId) => {
            resolve({
              igrac: {
                token: igracId,
                igracId,
                authToken: pobjednik.authToken,
                socket,
              },
              stanje,
              krajPriSnimci,
              spremanjePriSnimci,
            });
          });
        });
      });
      socket.connect();
    });

    expect(reconnect.stanje.zavrsena).toBe(true);
    expect(reconnect.stanje.prikazRezultataOdIso).toBe(rok);
    expect(reconnect.stanje.privremeniPlasmani?.length).toBeGreaterThan(0);
    if (reconnect.stanje.statusSpremanja === 'spremanje_rezultata') {
      expect(reconnect.krajPriSnimci).toBeNull();
      expect(reconnect.spremanjePriSnimci).toBe(false);
    } else {
      expect(reconnect.stanje.statusSpremanja).toBe('rezultati_spremljeni');
      expect(reconnect.krajPriSnimci?.prikazRezultataOdIso).toBe(rok);
    }

    odspojiIgrace([...igraci, reconnect.igrac]);
  });

  it('RS-13: kod istodobnih prekida igrač koji je bio na potezu nema prednost', async () => {
    const { igraci, pocetak, runda } = await pokreniPartiju();
    let rezultat: Awaited<ReturnType<typeof spojiIgracaIPricekajStanjeIKraj>> | null = null;
    try {
      const naPotezu = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
      const izvanPoteza = igraci.filter((igrac) => igrac !== naPotezu);

      for (const igrac of izvanPoteza) igrac.socket.disconnect();
      naPotezu.socket.disconnect();
      await Promise.all(igraci.map((igrac) => (
        igrac.socket.connected
          ? new Promise<void>((resolve) => igrac.socket.once('disconnect', () => resolve()))
          : Promise.resolve()
      )));
      await cekajZavrsenuPartiju(pocetak.partijaId);

      rezultat = await spojiIgracaIPricekajStanjeIKraj(igraci[0]!.authToken);
      const pobjednik = rezultat.kraj.plasmani.find((plasman) => plasman.plasman === 1)!;
      expect(pobjednik.igracId).not.toBe(naPotezu.token);
    } finally {
      odspojiIgrace([...igraci, ...(rezultat ? [rezultat.igrac] : [])]);
    }
  });

  it('kaladont: eliminira igraca koji je omogucio "ka", bod ide igracu koji ga izgovori', async () => {
    const igraci = await Promise.all([spojiIgraca(), spojiIgraca(), spojiIgraca()]);
    try {
      const pocetakPromise = new Promise<PocetakPartije>((resolve) => {
        igraci[0]!.socket.once('partija:pocetak', resolve);
      });
      const rundaPromise = cekajRunduOtvorenu(igraci[0]!.socket);
      // Javni red prihvaća samo Klasični — KA-zna pokrećemo izravno.
      const stavke = igraci.map((igrac, indeks) => ({
        igracId: igrac.igracId,
        vrsta: 'gost' as const,
        nadimak: `Ka-${indeks}`,
        avatarId: 0,
        avatarConfig: null,
        avatarRevision: 0,
        odigrane: 0,
        pobjede: 0,
        bodoviUkupno: 0,
        odigrane3p: 0,
        pobjede3p: 0,
        bodovi3p: 0,
        iskustvoUkupno: 0,
        trenutniNiz3p: 0,
        usaoU: Date.now(),
      }));
      const rezultat = await zapocniJavnuPartiju(stavke, 'tri_igraca', 'ka_zna');
      expect(rezultat).toBe('pokrenuta');
      const pocetak = await pocetakPromise;
      const runda = await rundaPromise;
      // Kratka pauza da upis početka partije stigne prije poteza (CI FK šum).
      await odgodi(150);

      // odigraj stvaran lanac rijeci dok netko ne odigra rijec koja zavrsava na "ka"
      const lanac = await pronadjiLanacDoKa(runda.trazenaSlova, new Set(await grupeRijeci(runda.rijec)));
      expect(lanac).not.toBeNull();

      let otvarac = igraci.find((ig) => ig.token === runda.naPotezuId)!;
      let igracKojiJeOmoguciKa = otvarac.token;
      for (const rijec of lanac!) {
        const prihvacenoPromise = cekajPrihvacenOdIgraca(otvarac.socket, otvarac.token);
        otvarac.socket.emit('potez:rijec', { rijec });
        const prihvaceno = await Promise.race([
          prihvacenoPromise,
          new Promise<never>((_, reject) => {
            setTimeout(() => reject(new Error(`Timeout 8000ms čekajući potez:prihvacen (${rijec})`)), 8_000);
          }),
        ]);
        expect(prihvaceno.predajePotez).toBe(true);
        igracKojiJeOmoguciKa = otvarac.token; // zadnji koji je odigrao rijec je taj koji "omogucuje ka"
        otvarac = igraci.find((ig) => ig.token === prihvaceno.sljedeciId)!;
      }
      // otvarac je sada sljedeci na potezu nakon rijeci koja zavrsava na "ka" - on postaje sayer
      const sayer = otvarac;
      const promatrac = igraci.find((ig) => ig.token !== igracKojiJeOmoguciKa && ig !== sayer)!;

      const zrtva = igraci.find((ig) => ig.token === igracKojiJeOmoguciKa)!;
      const eliminacijaPromise = cekajEventNaBiloKojem<Eliminacija>(
        igraci.map((ig) => ig.socket),
        'partija:eliminacija',
        (e) => e.igracId === igracKojiJeOmoguciKa,
        10_000,
        `kaladont zrtva=${igracKojiJeOmoguciKa}`,
      );
      const obracunZrtvePromise = new Promise<{ partijaId: string; mojeIskustvo: { osvojenoIskustvo: number } }>((resolve) => {
        zrtva.socket.once('iskustvo:obracun', resolve);
      });
      const stanjaPrijeRunde: StanjePartije[] = [];
      const slusateljStanja = (stanje: StanjePartije) => {
        stanjaPrijeRunde.push(stanje);
      };
      sayer.socket.on('partija:stanje', slusateljStanja);
      const novaRundaPromise = cekajRunduOtvorenu(promatrac.socket);
      const kaladontPrihvacen = new Promise<{
        igracId: string;
        iskustvo?: { vrsta: string; iskustvo: number }[];
        istekPotezaIso: string;
        predajePotez?: boolean;
      }>((resolve) => {
        sayer.socket.on('potez:prihvacen', (potez) => {
          if (potez.igracId === sayer.token && potez.rijec === 'kaladont') resolve(potez);
        });
      });

      sayer.socket.emit('potez:rijec', { rijec: 'kaladont' });

      const prihvacen = await Promise.race([
        kaladontPrihvacen,
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('Timeout 8000ms čekajući kaladont potez:prihvacen')), 8_000);
        }),
      ]);
      expect(prihvacen.iskustvo).toContainEqual(expect.objectContaining({ vrsta: 'kaladont', iskustvo: 100 }));
      expect(prihvacen.istekPotezaIso).toBeNull();
      expect(prihvacen.predajePotez).toBe(false);
      const eliminacija = await eliminacijaPromise;
      expect(eliminacija.igracId).toBe(igracKojiJeOmoguciKa); // otvarac je omogucio "ka" - on ispada
      expect(eliminacija.razlog).toBe('kaladont');
      expect(eliminacija.bodZa).toBe(sayer.token); // bod ide onome tko je izgovorio kaladont
      // Rani upis čvrsto potvrđenog kaladont poraza (PR02 — isti put kao ne_znam)
      const istekRaniKaladont = Date.now() + 2_000;
      let raniKaladont: { plasman: number | null; nacinIspadanja: string | null } | undefined;
      while (Date.now() < istekRaniKaladont) {
        const [red] = await baza
          .select({ plasman: sudioniciPartije.plasman, nacinIspadanja: sudioniciPartije.nacinIspadanja })
          .from(sudioniciPartije)
          .where(and(eq(sudioniciPartije.partijaId, pocetak.partijaId), eq(sudioniciPartije.igracId, igracKojiJeOmoguciKa)));
        if (red?.plasman != null) {
          raniKaladont = red;
          break;
        }
        await odgodi(20);
      }
      expect(raniKaladont?.nacinIspadanja).toBe('kaladont');
      expect(raniKaladont?.plasman).toBeGreaterThan(1);
      const obracunZrtve = await obracunZrtvePromise;
      expect(obracunZrtve.partijaId).toBe(pocetak.partijaId);
      expect(obracunZrtve.mojeIskustvo).toEqual(expect.objectContaining({ osvojenoIskustvo: expect.any(Number) }));

      const novaRunda = await novaRundaPromise;
      expect(zadnjaDva(novaRunda.rijec)).not.toBe('ka');
      sayer.socket.off('partija:stanje', slusateljStanja);
      // Nakon eliminacije, a prije nove runde, stanje ne smije izgledati kao aktivan potez.
      for (const snimka of stanjaPrijeRunde) {
        const zrtvaEliminirana = snimka.eliminacije.some((e) => e.igracId === igracKojiJeOmoguciKa);
        if (!zrtvaEliminirana || snimka.runda > runda.runda) continue;
        expect(
          snimka.sustavBiraRijec || !snimka.istekPotezaIso || snimka.zavrsena,
          'partija:stanje ne smije aktivirati potez prije runde nakon kaladonta',
        ).toBe(true);
      }
      expect(novaRunda.naPotezuId).not.toBe(igracKojiJeOmoguciKa);
      expect(novaRunda.naPotezuId).not.toBe(sayer.token);
      const aktivniNakonKaladonta = new Set(
        pocetak.sjedala.map((sjedalo) => sjedalo.igracId).filter((id) => id !== igracKojiJeOmoguciKa),
      );
      expect(novaRunda.naPotezuId).toBe(sljedeciUKrugu(pocetak.sjedala, sayer.token, aktivniNakonKaladonta));

      const stanjePromise = new Promise<StanjePartije>((resolve) => {
        promatrac.socket.once('partija:stanje', resolve);
      });
      promatrac.socket.emit('partija:stanje');
      const stanje = await stanjePromise;
      expect(stanje.eliminacije).toContainEqual(eliminacija);

      const preostali = igraci.filter((igrac) => igrac.token !== igracKojiJeOmoguciKa);
      const pobjednik = preostali[1]!;
      const gubitnici = preostali.slice(0, 1);
      // Lanac do "ka" + završni DB upis lako potroše Vitest 30s; forsiraj kraj preko izadji.
      const krajPromise = cekajEventNaBiloKojem<KrajPartije>(
        [pobjednik.socket],
        'partija:kraj',
        () => true,
        30_000,
        `kaladont partija=${pocetak.partijaId}`,
      );
      for (const gubitnik of gubitnici) gubitnik.socket.emit('partija:izadji');
      await krajPromise;

      const [spremljeniKaladont] = await baza
        .select({ nacinIspadanja: sudioniciPartije.nacinIspadanja })
        .from(sudioniciPartije)
        .where(and(eq(sudioniciPartije.partijaId, pocetak.partijaId), eq(sudioniciPartije.igracId, igracKojiJeOmoguciKa)));
      expect(spremljeniKaladont?.nacinIspadanja).toBe('kaladont');
    } finally {
      odspojiIgrace(igraci);
    }
  }, 60_000);

  it('RS-22: emitira reakciju cijeloj sobi, a drugu unutar dvije sekunde tiho ignorira', async () => {
    const igraci = await Promise.all([spojiIgraca(), spojiIgraca(), spojiIgraca()]);
    const rundaPromise = cekajRunduOtvorenu(igraci[0]!.socket);
    for (const igrac of igraci) igrac.socket.emit('red:udji', { mod: 'tri_igraca', pravila: 'klasicni' });
    await rundaPromise;

    const reakcijePromise = Promise.all(
      igraci.map(
        (igrac) =>
          new Promise<{ igracId: string; poruka: string }>((resolve) => {
            igrac.socket.once('reakcija:nova', resolve);
          }),
      ),
    );
    igraci[0]!.socket.emit('reakcija:posalji', { poruka: 'pozdrav' });

    const reakcije = await reakcijePromise;
    for (const reakcija of reakcije) {
      expect(reakcija).toEqual({ igracId: igraci[0]!.token, poruka: 'pozdrav' });
    }

    let drugaReakcijaStigla = false;
    igraci[1]!.socket.once('reakcija:nova', () => {
      drugaReakcijaStigla = true;
    });
    igraci[0]!.socket.emit('reakcija:posalji', { poruka: 'sorry' });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(drugaReakcijaStigla).toBe(false);

    for (const igrac of igraci) igrac.socket.disconnect();
  });
});

describe('motor partije - utrka timera i tolerancije prekida', () => {
  it('zakašnjeli reconnect obrađuje sve istekle prekide kronološkim redom', async () => {
    const posebniPosluzitelj = await izgradiPosluzitelj({
      postavkeMotora: {
        timerOnemogucen: true,
        tolerancijaPrekidaMs: 100,
        odgodaObradePrekidaMs: 500,
      },
    });
    const igraciZaCiscenje: Igrac[] = [];
    try {
      await posebniPosluzitelj.app.listen({ port: 0, host: '127.0.0.1' });
      const podaci = posebniPosluzitelj.app.server.address();
      const port = typeof podaci === 'object' && podaci ? podaci.port : 0;
      const posebnaAdresa = `http://127.0.0.1:${port}`;
      const { igraci, runda } = await pokreniPartiju(posebnaAdresa);
      igraciZaCiscenje.push(...igraci);
      const naPotezu = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
      const ranijeOdspojeni = igraci.find((igrac) => igrac !== naPotezu)!;
      const promatrac = igraci.find((igrac) => igrac !== naPotezu && igrac !== ranijeOdspojeni)!;
      const redoslijedEliminacija: string[] = [];
      const dvijeEliminacije = new Promise<void>((resolve) => {
        promatrac.socket.on('partija:eliminacija', (eliminacija) => {
          if (eliminacija.igracId !== ranijeOdspojeni.token && eliminacija.igracId !== naPotezu.token) return;
          redoslijedEliminacija.push(eliminacija.igracId);
          if (redoslijedEliminacija.length === 2) resolve();
        });
      });

      ranijeOdspojeni.socket.disconnect();
      await odgodi(50);
      naPotezu.socket.disconnect();
      await odgodi(120);
      const zakasnjeli = await spojiIgraca(naPotezu.authToken, posebnaAdresa);
      igraciZaCiscenje.push(zakasnjeli);
      await dvijeEliminacije;

      expect(redoslijedEliminacija).toEqual([ranijeOdspojeni.token, naPotezu.token]);
    } finally {
      odspojiIgrace(igraciZaCiscenje);
      await posebniPosluzitelj.app.close();
    }
  });

  it('reconnect nakon formalnog roka ne poništava eliminaciju dok batch obrada kasni', async () => {
    const posebniPosluzitelj = await izgradiPosluzitelj({
      postavkeMotora: {
        timerOnemogucen: true,
        tolerancijaPrekidaMs: 100,
        odgodaObradePrekidaMs: 500,
      },
    });
    const igraciZaCiscenje: Igrac[] = [];
    try {
      await posebniPosluzitelj.app.listen({ port: 0, host: '127.0.0.1' });
      const podaci = posebniPosluzitelj.app.server.address();
      const port = typeof podaci === 'object' && podaci ? podaci.port : 0;
      const posebnaAdresa = `http://127.0.0.1:${port}`;
      const { igraci, runda } = await pokreniPartiju(posebnaAdresa);
      igraciZaCiscenje.push(...igraci);
      const odspojeni = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
      const promatrac = igraci.find((igrac) => igrac !== odspojeni)!;
      const eliminacijaPromise = new Promise<Eliminacija>((resolve) => {
        promatrac.socket.on('partija:eliminacija', (eliminacija) => {
          if (eliminacija.igracId === odspojeni.token) resolve(eliminacija);
        });
      });

      odspojeni.socket.disconnect();
      await odgodi(150);
      const zakasnjeli = await spojiIgraca(odspojeni.authToken, posebnaAdresa);
      igraciZaCiscenje.push(zakasnjeli);
      const eliminacija = await eliminacijaPromise;

      expect(eliminacija.razlog).toBe('prekid');
    } finally {
      odspojiIgrace(igraciZaCiscenje);
      await posebniPosluzitelj.app.close();
    }
  });

  it('istek poteza prije tolerancije proizvodi samo jednu eliminaciju s razlogom istek', async () => {
    const sat = stvoriKontroliraniSat(Date.now());
    const posebniPosluzitelj = await izgradiPosluzitelj({
      postavkeMotora: {
        sat,
        timerOnemogucen: false,
        trajanjePotezaMs: 1_000,
        tolerancijaPrekidaMs: 2_000,
      },
    });
    const igraciZaCiscenje: Igrac[] = [];
    try {
      await posebniPosluzitelj.app.listen({ port: 0, host: '127.0.0.1' });
      const podaci = posebniPosluzitelj.app.server.address();
      const port = typeof podaci === 'object' && podaci ? podaci.port : 0;
      const posebnaAdresa = `http://127.0.0.1:${port}`;
      const { igraci, runda } = await pokreniPartiju(posebnaAdresa);
      igraciZaCiscenje.push(...igraci);
      const odspojeni = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
      const promatrac = igraci.find((igrac) => igrac !== odspojeni)!;
      const eliminacije: Eliminacija[] = [];
      const eliminacijaPromise = new Promise<Eliminacija>((resolve) => {
        promatrac.socket.on('partija:eliminacija', (eliminacija) => {
          eliminacije.push(eliminacija);
          if (eliminacija.igracId === odspojeni.token) resolve(eliminacija);
        });
      });

      expect(new Date(runda.istekPotezaIso).getTime() - sat.sada()).toBe(1_000);
      odspojeni.socket.disconnect();
      sat.unaprijedi(1_000);
      const eliminacija = await eliminacijaPromise;
      expect(eliminacija.razlog).toBe('istek');
      sat.unaprijedi(2_050);
      await odgodi(0);
      expect(eliminacije.filter((dogadaj) => dogadaj.igracId === odspojeni.token)).toHaveLength(1);
    } finally {
      odspojiIgrace(igraciZaCiscenje);
      await posebniPosluzitelj.app.close();
    }
  }, 30000);

  it('#307: callback koji okine trenutak prije roka ponovno se zakazuje i eliminira', async () => {
    const stvarni = stvoriKontroliraniSat(Date.now());
    // Sat koji imira Node: zakazani callback okine 1 ms prije roka — ali samo
    // za timer poteza (odmak 1000 ms). Otvaranje runde/odbrojavanje idu na
    // vrijeme, da se pokreniPartiju ne zamrzne na smrznutom satu.
    let prvoOkidanje = true;
    const sat: Sat = {
      sada: () => stvarni.sada(),
      zakazi(fn, odmakMs) {
        if (prvoOkidanje && odmakMs === 1_000) {
          prvoOkidanje = false;
          return stvarni.zakazi(fn, odmakMs - 1);
        }
        return stvarni.zakazi(fn, odmakMs);
      },
      otkazi: (handle) => stvarni.otkazi(handle),
    };
    const posebniPosluzitelj = await izgradiPosluzitelj({
      postavkeMotora: {
        sat,
        timerOnemogucen: false,
        trajanjePotezaMs: 1_000,
        tolerancijaPrekidaMs: 2_000,
        // Bez ovoga otvaranje runde čeka odgodu na satu koji se miče tek kad ga
        // test gurne — test bi čekao zauvijek. Vidi Bugbot nalaz na ovom testu.
        odgodaPocetkaPartijeMs: 0,
      },
    });
    const igraciZaCiscenje: Igrac[] = [];
    try {
      await posebniPosluzitelj.app.listen({ port: 0, host: '127.0.0.1' });
      const podaci = posebniPosluzitelj.app.server.address();
      const port = typeof podaci === 'object' && podaci ? podaci.port : 0;
      const { igraci, runda } = await pokreniPartiju(`http://127.0.0.1:${port}`);
      igraciZaCiscenje.push(...igraci);
      const naPotezu = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
      const promatrac = igraci.find((igrac) => igrac !== naPotezu)!;
      const eliminacijaPromise = new Promise<Eliminacija>((resolve) => {
        promatrac.socket.on('partija:eliminacija', (eliminacija) => {
          if (eliminacija.igracId === naPotezu.token) resolve(eliminacija);
        });
      });

      // Prvo okidanje na 999 ms: rok nije dosegnut; bez ponovnog zakazivanja nema eliminacije.
      stvarni.unaprijedi(999);
      await odgodi(0);
      expect(naPotezu.token).toBeTruthy();

      // Ponovno zakazani odmak (5 ms) okida nakon roka → istek mora proći bez ikakve naredbe igrača.
      stvarni.unaprijedi(5);
      const eliminacija = await eliminacijaPromise;
      expect(eliminacija.razlog).toBe('istek');
    } finally {
      odspojiIgrace(igraciZaCiscenje);
      await posebniPosluzitelj.app.close();
    }
  }, 30000);

  function stvoriSatSPreranimGraceom(tolerancijaMs: number): { stvarni: ReturnType<typeof stvoriKontroliraniSat>; sat: Sat } {
    const stvarni = stvoriKontroliraniSat(Date.now());
    const sat: Sat = {
      sada: () => stvarni.sada(),
      zakazi(fn, odmakMs) {
        // Samo grace timer: Node smije okinuti ~1 ms prije roka. Retry od 5 ms ide na vrijeme.
        if (odmakMs === tolerancijaMs) {
          return stvarni.zakazi(fn, Math.max(0, odmakMs - 1));
        }
        return stvarni.zakazi(fn, odmakMs);
      },
      otkazi: (handle) => stvarni.otkazi(handle),
    };
    return { stvarni, sat };
  }

  it('RS-13: grace timer koji okine 1 ms prije roka i dalje završi partiju bez prednosti igrača na potezu', async () => {
    const tolerancijaMs = 1_000;
    const { stvarni, sat } = stvoriSatSPreranimGraceom(tolerancijaMs);
    const posebniPosluzitelj = await izgradiPosluzitelj({
      postavkeMotora: {
        sat,
        timerOnemogucen: true,
        tolerancijaPrekidaMs: tolerancijaMs,
        odgodaPocetkaPartijeMs: 0,
      },
    });
    const igraciZaCiscenje: Igrac[] = [];
    try {
      await posebniPosluzitelj.app.listen({ port: 0, host: '127.0.0.1' });
      const podaci = posebniPosluzitelj.app.server.address();
      const port = typeof podaci === 'object' && podaci ? podaci.port : 0;
      const posebnaAdresa = `http://127.0.0.1:${port}`;
      const { igraci, pocetak, runda } = await pokreniPartiju(posebnaAdresa);
      igraciZaCiscenje.push(...igraci);
      const naPotezu = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;

      for (const igrac of igraci) igrac.socket.disconnect();
      // Sat je zamrznut: disconnect mora stići na poslužitelj prije pomaka roka.
      await odgodi(80);

      stvarni.unaprijedi(tolerancijaMs - 1);
      await odgodi(20);
      const [prijeRoka] = await baza
        .select({ status: partije.status })
        .from(partije)
        .where(eq(partije.id, pocetak.partijaId));
      expect(prijeRoka?.status).toBe('u_tijeku');

      // Rok + retry od 5 ms: bez ponovnog zakazivanja partija ostaje u_tijeku.
      stvarni.unaprijedi(6);
      await cekajZavrsenuPartiju(pocetak.partijaId, 5_000);

      const rezultat = await spojiIgracaIPricekajStanjeIKraj(igraci[0]!.authToken, posebnaAdresa);
      igraciZaCiscenje.push(rezultat.igrac);
      const pobjednik = rezultat.kraj.plasmani.find((plasman) => plasman.plasman === 1)!;
      expect(pobjednik.igracId).not.toBe(naPotezu.token);
    } finally {
      odspojiIgrace(igraciZaCiscenje);
      await posebniPosluzitelj.app.close();
    }
  }, 30_000);

  it('grace timer koji okine 1 ms prije roka i dalje eliminira odspojenog igrača', async () => {
    const tolerancijaMs = 1_000;
    const { stvarni, sat } = stvoriSatSPreranimGraceom(tolerancijaMs);
    const posebniPosluzitelj = await izgradiPosluzitelj({
      postavkeMotora: {
        sat,
        timerOnemogucen: true,
        tolerancijaPrekidaMs: tolerancijaMs,
        odgodaPocetkaPartijeMs: 0,
      },
    });
    const igraciZaCiscenje: Igrac[] = [];
    try {
      await posebniPosluzitelj.app.listen({ port: 0, host: '127.0.0.1' });
      const podaci = posebniPosluzitelj.app.server.address();
      const port = typeof podaci === 'object' && podaci ? podaci.port : 0;
      const { igraci, runda } = await pokreniPartiju(`http://127.0.0.1:${port}`);
      igraciZaCiscenje.push(...igraci);
      const odspojeni = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
      const promatrac = igraci.find((igrac) => igrac !== odspojeni)!;
      let eliminacija: Eliminacija | null = null;
      promatrac.socket.on('partija:eliminacija', (dogadaj) => {
        if (dogadaj.igracId === odspojeni.token) eliminacija = dogadaj;
      });

      odspojeni.socket.disconnect();
      await odgodi(80);

      stvarni.unaprijedi(tolerancijaMs - 1);
      await odgodi(20);
      expect(eliminacija).toBeNull();

      stvarni.unaprijedi(6);
      const istek = Date.now() + 5_000;
      while (!eliminacija && Date.now() < istek) await odgodi(20);
      expect(eliminacija).not.toBeNull();
      expect(eliminacija!.razlog).toBe('prekid');
    } finally {
      odspojiIgrace(igraciZaCiscenje);
      await posebniPosluzitelj.app.close();
    }
  }, 30_000);
});

describe('motor partije - otvarač runde nakon eliminacije', () => {
  it('nakon ne znam otvara rundu sljedeći u krugu nakon eliminiranog', async () => {
    const { igraci, pocetak, runda } = await pokreniPartiju();
    try {
      const autor = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
      const potrosene = new Set(await grupeRijeci(runda.rijec));
      const rijec = await pronadjiRijecNaPrefiks(runda.trazenaSlova, potrosene);
      const prihvacenoPromise = cekajPrihvacenOdIgraca(autor.socket, autor.token);
      autor.socket.emit('potez:rijec', { rijec, turnToken: runda.turnToken });
      const prihvaceno = await prihvacenoPromise;

      const eliminirani = igraci.find((igrac) => igrac.token === prihvaceno.sljedeciId)!;
      const promatrac = igraci.find((igrac) => igrac !== eliminirani)!;
      const eliminacijaPromise = new Promise<Eliminacija>((resolve) => {
        promatrac.socket.on('partija:eliminacija', (eliminacija) => {
          if (eliminacija.igracId === eliminirani.token) resolve(eliminacija);
        });
      });
      const novaRundaPromise = cekajSljedecuRundu(promatrac.socket, runda.runda);
      eliminirani.socket.emit('potez:ne-znam', { turnToken: prihvaceno.turnToken });

      const eliminacija = await eliminacijaPromise;
      expect(eliminacija.razlog).toBe('ne_znam');
      expect(eliminacija.bodZa).toBe(autor.token);
      // Rani upis potvrđenog poraza (PR02 unificirani put)
      const istekRani = Date.now() + 2_000;
      let raniRed: { plasman: number | null; nacinIspadanja: string | null } | undefined;
      while (Date.now() < istekRani) {
        const [red] = await baza
          .select({ plasman: sudioniciPartije.plasman, nacinIspadanja: sudioniciPartije.nacinIspadanja })
          .from(sudioniciPartije)
          .where(and(eq(sudioniciPartije.partijaId, pocetak.partijaId), eq(sudioniciPartije.igracId, eliminirani.token)));
        if (red?.plasman != null) {
          raniRed = red;
          break;
        }
        await odgodi(20);
      }
      expect(raniRed?.nacinIspadanja).toBe('ne_znam');
      expect(raniRed?.plasman).toBeGreaterThan(1);

      const novaRunda = await novaRundaPromise;
      expect(zadnjaDva(novaRunda.rijec)).not.toBe('ka');
      const aktivni = new Set(
        pocetak.sjedala.map((sjedalo) => sjedalo.igracId).filter((id) => id !== eliminirani.token),
      );
      expect(novaRunda.naPotezuId).toBe(sljedeciUKrugu(pocetak.sjedala, eliminirani.token, aktivni));
    } finally {
      odspojiIgrace(igraci);
    }
  });

  it('nakon mrtvih slova otvara rundu sljedeći nakon žrtve (bez dvostrukog skipa)', async () => {
    const { igraci, pocetak, runda } = await pokreniPartiju();
    try {
      let trazenaSlova = runda.trazenaSlova;
      let turnToken = runda.turnToken;
      let naPotezuId = runda.naPotezuId;
      let potrosene = new Set(await grupeRijeci(runda.rijec));
      let mrtvaRijec: string | null = null;
      let autorId: string | null = null;
      const trenutnaRunda = runda.runda;

      for (let pokusaj = 0; pokusaj < 10 && !mrtvaRijec; pokusaj += 1) {
        const naPotezu = igraci.find((igrac) => igrac.token === naPotezuId)!;
        try {
          mrtvaRijec = await pronadjiRijecBezNastavka(trazenaSlova, potrosene);
          autorId = naPotezu.token;
          const eliminacijaPromise = new Promise<Eliminacija>((resolve) => {
            naPotezu.socket.on('partija:eliminacija', resolve);
          });
          const novaRundaPromise = cekajSljedecuRundu(naPotezu.socket, trenutnaRunda);
          const prihvacenoPromise = cekajPrihvacenOdIgraca(naPotezu.socket, naPotezu.token);
          naPotezu.socket.emit('potez:rijec', { rijec: mrtvaRijec, turnToken });
          const prihvacenoMrtva = await prihvacenoPromise;
          expect(prihvacenoMrtva.predajePotez).toBe(false);
          const eliminacija = await eliminacijaPromise;
          expect(eliminacija.razlog.startsWith('mrtva_slova')).toBe(true);
          const zrtvaId = eliminacija.igracId;
          expect(zrtvaId).toBe(sljedeciUKrugu(pocetak.sjedala, autorId, new Set(pocetak.sjedala.map((s) => s.igracId))));
          const novaRunda = await novaRundaPromise;
          const aktivni = new Set(
            pocetak.sjedala.map((sjedalo) => sjedalo.igracId).filter((id) => id !== zrtvaId),
          );
          expect(novaRunda.naPotezuId).toBe(sljedeciUKrugu(pocetak.sjedala, zrtvaId, aktivni));
          expect(novaRunda.naPotezuId).toBe(sljedeciUKrugu(pocetak.sjedala, autorId, aktivni));
        } catch (greska) {
          if (mrtvaRijec) throw greska;
          const ziva = await pronadjiRijecNaPrefiks(trazenaSlova, potrosene);
          const prihvacenoPromise = cekajPrihvacenOdIgraca(naPotezu.socket, naPotezu.token);
          naPotezu.socket.emit('potez:rijec', { rijec: ziva, turnToken });
          const prihvaceno = await prihvacenoPromise;
          potrosene = uzGrupe(potrosene, await grupeRijeci(ziva));
          trazenaSlova = prihvaceno.trazenaSlova;
          turnToken = prihvaceno.turnToken;
          naPotezuId = prihvaceno.sljedeciId;
        }
      }

      expect(mrtvaRijec, 'nije pronađena riječ bez nastavka u 10 pokušaja (CI fixture: mrtvi *aax)').not.toBeNull();
    } finally {
      odspojiIgrace(igraci);
    }
  });

  it('otvarač prve runde koji kaže ne znam predaje krug sljedećem sjedalu', async () => {
    const { igraci, pocetak, runda } = await pokreniPartiju();
    try {
      const otvarac = igraci.find((igrac) => igrac.token === runda.naPotezuId)!;
      const promatrac = igraci.find((igrac) => igrac !== otvarac)!;
      const eliminacijaPromise = new Promise<Eliminacija>((resolve) => {
        promatrac.socket.on('partija:eliminacija', (eliminacija) => {
          if (eliminacija.igracId === otvarac.token) resolve(eliminacija);
        });
      });
      const novaRundaPromise = cekajSljedecuRundu(promatrac.socket, runda.runda);
      otvarac.socket.emit('potez:ne-znam', { turnToken: runda.turnToken });

      const eliminacija = await eliminacijaPromise;
      expect(eliminacija.razlog).toBe('ne_znam');
      const novaRunda = await novaRundaPromise;
      const aktivni = new Set(
        pocetak.sjedala.map((sjedalo) => sjedalo.igracId).filter((id) => id !== otvarac.token),
      );
      expect(novaRunda.naPotezuId).toBe(sljedeciUKrugu(pocetak.sjedala, otvarac.token, aktivni));
    } finally {
      odspojiIgrace(igraci);
    }
  });
});

describe('motor partije - PR02 kolekcija oznake na kraju', () => {
  it('PR02-08/09: završni snapshot nosi oznake uz novootključane riječi i reconnect ih ne mijenja', async () => {
    const { igraci, pocetak, runda } = await pokreniPartiju();

    const otvarac = igraci.find((ig) => ig.token === runda.naPotezuId)!;
    const potrosene = new Set(await grupeRijeci(runda.rijec));
    const rijecZaIgru = await pronadjiRijecNaPrefiks(runda.trazenaSlova, potrosene);

    const prihvacenoPromise = new Promise<{ sljedeciId: string }>((resolve) => {
      otvarac.socket.on('potez:prihvacen', (poruka: { igracId: string; sljedeciId: string }) => {
        if (poruka.igracId === otvarac.token) resolve(poruka);
      });
    });
    otvarac.socket.emit('potez:rijec', { rijec: rijecZaIgru, turnToken: runda.turnToken });
    const prihvaceno = await prihvacenoPromise;
    expect(igraci.some((ig) => ig.token === prihvaceno.sljedeciId && ig !== otvarac)).toBe(true);

    const krajPromise = new Promise<KrajPartije>((resolve) => {
      otvarac.socket.once('partija:kraj', resolve);
    });
    let naPotezuId = prihvaceno.sljedeciId;
    let trenutnaRunda = runda.runda;
    let kraj: KrajPartije | undefined;
    for (let i = 0; i < igraci.length; i += 1) {
      const naPotezu = igraci.find((ig) => ig.token === naPotezuId);
      if (!naPotezu) break;
      const sljedecaRunda = cekajSljedecuRundu(otvarac.socket, trenutnaRunda);
      naPotezu.socket.emit('potez:ne-znam');
      const ishod = await Promise.race([
        krajPromise.then((vrijednost) => ({ vrsta: 'kraj' as const, vrijednost })),
        sljedecaRunda.then((nova) => ({ vrsta: 'runda' as const, vrijednost: nova })),
      ]);
      if (ishod.vrsta === 'kraj') {
        kraj = ishod.vrijednost;
        break;
      }
      trenutnaRunda = ishod.vrijednost.runda;
      naPotezuId = ishod.vrijednost.naPotezuId;
    }
    if (!kraj) kraj = await krajPromise;

    expect(kraj.kolekcija).toBeDefined();
    expect(kraj.kolekcija!.dodaneKategorije.length).toBeGreaterThan(0);
    const leme = new Set(kraj.kolekcija!.dodaneKategorije.flatMap((k) => k.rijeci));
    expect(kraj.kolekcija!.oznakeNovihRijeci).toBeDefined();
    expect(kraj.kolekcija!.oznakeNovihRijeci!.length).toBeGreaterThan(0);
    for (const oznaka of kraj.kolekcija!.oznakeNovihRijeci!) {
      expect(leme.has(oznaka.osnovnaRijec)).toBe(true);
      if (oznaka.odigraniOblik !== null) {
        expect(oznaka.odigraniOblik).not.toBe(oznaka.osnovnaRijec);
      }
    }

    const tokenOtvaraca = otvarac.authToken;
    for (const igrac of igraci) igrac.socket.disconnect();
    const reconnect = await spojiIgracaIPricekajStanjeIKraj(tokenOtvaraca);
    expect(reconnect.kraj.partijaId).toBe(pocetak.partijaId);
    expect(reconnect.kraj.kolekcija).toEqual(kraj.kolekcija);
    reconnect.igrac.socket.disconnect();
  });
});




describe('motor partije - Troboj (PR03)', () => {
  it('tri igrača odigraju punu partiju s jednim obračunom i max 5 bodova', async () => {
    const igraciListe = await Promise.all([spojiIgraca(), spojiIgraca(), spojiIgraca()]);
    const pocetakPromise = new Promise<PocetakPartije>((resolve) => {
      igraciListe[0]!.socket.on('partija:pocetak', resolve);
    });
    const rundaPromise = cekajRunduOtvorenu(igraciListe[0]!.socket);

    const rezultat = await zapocniJavnuPartiju(
      igraciListe.map((igrac) => ({
        igracId: igrac.igracId,
        vrsta: 'gost' as const,
        nadimak: `Troboj-${igrac.igracId.slice(0, 4)}`,
        avatarId: 0,
        avatarConfig: null,
        avatarRevision: 0,
        odigrane: 0,
        pobjede: 0,
        bodoviUkupno: 0,
        odigrane3p: 0,
        pobjede3p: 0,
        bodovi3p: 0,
        iskustvoUkupno: 0,
        trenutniNiz3p: 0,
        usaoU: Date.now(),
      })),
      'tri_igraca',
    );
    expect(rezultat).toBe('pokrenuta');

    const pocetak = await pocetakPromise;
    const prvaRunda = await rundaPromise;
    expect(pocetak.mod).toBe('tri_igraca');
    expect(pocetak.sjedala).toHaveLength(3);
    expect(new Set(pocetak.sjedala.map((s) => s.igracId))).toEqual(
      new Set(igraciListe.map((igrac) => igrac.igracId)),
    );

    let naPotezuId = prvaRunda.naPotezuId;
    let krajPoruka: KrajPartije | null = null;
    const krajevi = new Map<string, KrajPartije>();
    for (const igrac of igraciListe) {
      igrac.socket.on('partija:kraj', (poruka: KrajPartije) => {
        krajevi.set(igrac.igracId, poruka);
      });
    }

    for (let i = 0; i < 12 && !krajPoruka; i += 1) {
      const igrac = igraciListe.find((ig) => ig.igracId === naPotezuId)!;
      const cekanje = cekajJedanOd(igrac.socket, ['partija:runda-otvorena', 'partija:kraj']);
      igrac.socket.emit('potez:ne-znam');
      const { event, payload } = await cekanje;
      if (event === 'partija:kraj') {
        krajPoruka = payload as KrajPartije;
      } else {
        naPotezuId = (payload as RundaOtvorena).naPotezuId;
      }
    }

    expect(krajPoruka).not.toBeNull();
    expect(krajPoruka!.plasmani).toHaveLength(3);
    expect(new Set(krajPoruka!.plasmani.map((p) => p.plasman))).toEqual(new Set([1, 2, 3]));
    for (const p of krajPoruka!.plasmani) {
      expect(p.bodovi).toBeGreaterThanOrEqual(0);
      expect(p.bodovi).toBeLessThanOrEqual(5);
    }

    await new Promise((r) => setTimeout(r, 200));
    const pobjednici = [...krajevi.values()].map((k) => k.plasmani.find((p) => p.plasman === 1)?.igracId);
    expect(new Set(pobjednici)).toHaveLength(1);

    const sudionici = await baza
      .select({ igracId: sudioniciPartije.igracId, plasman: sudioniciPartije.plasman })
      .from(sudioniciPartije)
      .where(eq(sudioniciPartije.partijaId, pocetak.partijaId));
    expect(sudionici).toHaveLength(3);

    const [partija] = await baza.select({ mod: partije.mod }).from(partije).where(eq(partije.id, pocetak.partijaId));
    expect(partija?.mod).toBe('tri_igraca');

    for (const igrac of igraciListe) igrac.socket.disconnect();
  });
});

describe('motor partije - Klasični vs KA-ZNA (PR04)', () => {
  function stavkeZaIgrace(igraciListe: Igrac[]) {
    return igraciListe.map((igrac) => ({
      igracId: igrac.igracId,
      vrsta: 'gost' as const,
      nadimak: `PR04-${igrac.igracId.slice(0, 4)}`,
      avatarId: 0,
      avatarConfig: null,
      avatarRevision: 0,
      odigrane: 0,
      pobjede: 0,
      bodoviUkupno: 0,
      odigrane3p: 0,
      pobjede3p: 0,
      bodovi3p: 0,
      iskustvoUkupno: 0,
      trenutniNiz3p: 0,
      usaoU: Date.now(),
    }));
  }

  async function odigrajKaladontNaTroje(
    pravila: PravilnikPartije,
    posebnaRijec: 'kaladont' | 'kalodont' = 'kaladont',
  ) {
    const igraciListe = await Promise.all([spojiIgraca(), spojiIgraca(), spojiIgraca()]);
    const pocetakPromise = new Promise<PocetakPartije>((resolve) => {
      igraciListe[0]!.socket.once('partija:pocetak', resolve);
    });
    const rundaPromise = cekajRunduOtvorenu(igraciListe[0]!.socket);
    const rezultat = await zapocniJavnuPartiju(stavkeZaIgrace(igraciListe), 'tri_igraca', pravila);
    expect(rezultat).toBe('pokrenuta');
    const pocetak = await pocetakPromise;
    const runda = await rundaPromise;
    expect(pocetak.pravila ?? 'ka_zna').toBe(pravila);
    // Kratka pauza da upis početka partije stigne prije poteza (CI FK šum).
    await odgodi(150);

    const lanac = await pronadjiLanacDoKa(runda.trazenaSlova, new Set(await grupeRijeci(runda.rijec)));
    expect(lanac).not.toBeNull();

    let naPotezu = igraciListe.find((ig) => ig.token === runda.naPotezuId)!;
    let autorKa = naPotezu.token;
    for (const rijec of lanac!) {
      const prihvacenoPromise = cekajPrihvacenOdIgraca(naPotezu.socket, naPotezu.token);
      naPotezu.socket.emit('potez:rijec', { rijec });
      const prihvaceno = await Promise.race([
        prihvacenoPromise,
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error(`Timeout čekajući potez:prihvacen (${rijec})`)), 8_000);
        }),
      ]);
      autorKa = naPotezu.token;
      naPotezu = igraciListe.find((ig) => ig.token === prihvaceno.sljedeciId)!;
    }
    const sayer = naPotezu;
    const ocekivanaZrtva = pravila === 'klasicni'
      ? sljedeciUKrugu(pocetak.sjedala, sayer.token, new Set(pocetak.sjedala.map((s) => s.igracId)))
      : autorKa;

    const eliminacijaPromise = cekajEventNaBiloKojem<Eliminacija>(
      igraciListe.map((ig) => ig.socket),
      'partija:eliminacija',
      (e) => e.razlog === 'kaladont',
      10_000,
      `PR04 ${pravila}`,
    );
    const novaRundaPromise = cekajRunduOtvorenu(
      igraciListe.find((ig) => ig.token !== sayer.token && ig.token !== ocekivanaZrtva)!.socket,
    );

    sayer.socket.emit('potez:rijec', { rijec: posebnaRijec });
    const eliminacija = await eliminacijaPromise;
    expect(eliminacija.igracId).toBe(ocekivanaZrtva);
    expect(eliminacija.bodZa).toBe(sayer.token);
    const novaRunda = await novaRundaPromise;
    expect(zadnjaDva(novaRunda.rijec)).not.toBe('ka');

    await odgodi(200);
    const ucinci = await baza
      .select()
      .from(ucinakPosebneRijeci)
      .where(eq(ucinakPosebneRijeci.partijaId, pocetak.partijaId));
    expect(ucinci).toHaveLength(1);
    expect(ucinci[0]).toMatchObject({
      rijec: posebnaRijec,
      uzrocnikId: sayer.token,
      zrtvaId: ocekivanaZrtva,
      vrstaMete: pravila === 'klasicni' ? 'sljedeci' : 'prethodni',
      brojAktivnihPrije: 3,
      ucinak: 'eliminacija',
    });

    for (const igrac of igraciListe) igrac.socket.disconnect();
    return { pocetak, sayerId: sayer.token, zrtvaId: ocekivanaZrtva, autorKa };
  }

  it('isti lanac s troje: Klasični i KA-ZNA daju različitu žrtvu', async () => {
    const klasikni = await odigrajKaladontNaTroje('klasicni');
    const kazna = await odigrajKaladontNaTroje('ka_zna');
    expect(klasikni.zrtvaId).not.toBe(klasikni.autorKa);
    expect(kazna.zrtvaId).toBe(kazna.autorKa);
  });

  it('kalodont (KA-ZNA) i dalje pogađa autora „ka”', async () => {
    const kalodont = await odigrajKaladontNaTroje('ka_zna', 'kalodont');
    expect(kalodont.zrtvaId).toBe(kalodont.autorKa);
  });
});

describe('motor partije - Dokaži nastavak (PR05)', () => {
  function stavkeZaIgrace(igraciListe: Igrac[], oznaka: string) {
    return igraciListe.map((igrac) => ({
      igracId: igrac.igracId,
      vrsta: 'gost' as const,
      nadimak: `${oznaka}-${igrac.igracId.slice(0, 4)}`,
      avatarId: 0,
      avatarConfig: null,
      avatarRevision: 0,
      odigrane: 0,
      pobjede: 0,
      bodoviUkupno: 0,
      odigrane3p: 0,
      pobjede3p: 0,
      bodovi3p: 0,
      iskustvoUkupno: 0,
      trenutniNiz3p: 0,
      usaoU: Date.now(),
    }));
  }

  async function pokreniDokazi(brojIgraca: 2 | 3) {
    const igraciListe = await Promise.all(
      Array.from({ length: brojIgraca }, () => spojiIgraca()),
    );
    const pocetakPromise = new Promise<PocetakPartije>((resolve) => {
      igraciListe[0]!.socket.once('partija:pocetak', resolve);
    });
    const rundaPromise = cekajRunduOtvorenu(igraciListe[0]!.socket);
    const mod = brojIgraca === 2 ? 'dva_igraca' : 'tri_igraca';
    const rezultat = await zapocniJavnuPartiju(stavkeZaIgrace(igraciListe, 'PR05'), mod, 'dokazi_nastavak');
    expect(rezultat).toBe('pokrenuta');
    const pocetak = await pocetakPromise;
    const runda = await rundaPromise;
    expect(pocetak.pravila).toBe('dokazi_nastavak');
    await odgodi(150);
    return { igraciListe, pocetak, runda };
  }

  it('mrtva slova (cement): ispada autor, bez kredita, Bruno ostaje', async () => {
    const { igraciListe, pocetak, runda } = await pokreniDokazi(3);
    try {
      let trazenaSlova = runda.trazenaSlova;
      let turnToken = runda.turnToken;
      let naPotezuId = runda.naPotezuId;
      let potrosene = new Set(await grupeRijeci(runda.rijec));
      let uspjelo = false;
      const trenutnaRunda = runda.runda;

      for (let pokusaj = 0; pokusaj < 12 && !uspjelo; pokusaj += 1) {
        const naPotezu = igraciListe.find((ig) => ig.token === naPotezuId)!;
        try {
          const mrtva = await pronadjiRijecBezNastavka(trazenaSlova, potrosene);
          const eliminacijaPromise = cekajEventNaBiloKojem<Eliminacija>(
            igraciListe.map((ig) => ig.socket),
            'partija:eliminacija',
            (e) => e.razlog.startsWith('mrtva_slova'),
            10_000,
            'PR05 cement',
          );
          const novaRundaPromise = cekajSljedecuRundu(naPotezu.socket, trenutnaRunda);
          const prihvacenoPromise = cekajPrihvacenOdIgraca(naPotezu.socket, naPotezu.token);
          naPotezu.socket.emit('potez:rijec', { rijec: mrtva, turnToken });
          await prihvacenoPromise;
          const eliminacija = await eliminacijaPromise;
          // PR05: u dokazi_nastavak žrtva je autor, ne sljedeći.
          expect(eliminacija.igracId).toBe(naPotezu.token);
          expect(eliminacija.bodZa).toBeNull();
          const novaRunda = await novaRundaPromise;
          const aktivni = new Set(pocetak.sjedala.map((s) => s.igracId).filter((id) => id !== naPotezu.token));
          expect(novaRunda.naPotezuId).toBe(sljedeciUKrugu(pocetak.sjedala, naPotezu.token, aktivni));
          expect(aktivni.size).toBe(2);
          uspjelo = true;
        } catch (greska) {
          if ((greska as Error).message?.includes('Nema riječi bez nastavka')) {
            const ziva = await pronadjiRijecNaPrefiks(trazenaSlova, potrosene);
            const prihvacenoPromise = cekajPrihvacenOdIgraca(naPotezu.socket, naPotezu.token);
            naPotezu.socket.emit('potez:rijec', { rijec: ziva, turnToken });
            const prihvaceno = await prihvacenoPromise;
            potrosene = uzGrupe(potrosene, await grupeRijeci(ziva));
            trazenaSlova = prihvaceno.trazenaSlova;
            turnToken = prihvaceno.turnToken;
            naPotezuId = prihvaceno.sljedeciId;
            continue;
          }
          throw greska;
        }
      }
      expect(uspjelo, 'nije pronađena mrtva riječ za PR05 cement u 12 pokušaja').toBe(true);
    } finally {
      odspojiIgrace(igraciListe);
    }
  });

  it('jabuka → kaladont: sayer ispada mrtvim slovima, bez kredita (ne KA-ZNA)', async () => {
    const { igraciListe, pocetak, runda } = await pokreniDokazi(3);
    try {
      const lanac = await pronadjiLanacDoKa(runda.trazenaSlova, new Set(await grupeRijeci(runda.rijec)));
      expect(lanac).not.toBeNull();

      let naPotezu = igraciListe.find((ig) => ig.token === runda.naPotezuId)!;
      let autorKa = naPotezu.token;
      for (const rijec of lanac!) {
        const prihvacenoPromise = cekajPrihvacenOdIgraca(naPotezu.socket, naPotezu.token);
        naPotezu.socket.emit('potez:rijec', { rijec });
        const prihvaceno = await Promise.race([
          prihvacenoPromise,
          new Promise<never>((_, reject) => {
            setTimeout(() => reject(new Error(`Timeout čekajući potez:prihvacen (${rijec})`)), 8_000);
          }),
        ]);
        autorKa = naPotezu.token;
        naPotezu = igraciListe.find((ig) => ig.token === prihvaceno.sljedeciId)!;
      }
      const sayer = naPotezu;
      expect(autorKa).not.toBe(sayer.token);

      const eliminacijaPromise = cekajEventNaBiloKojem<Eliminacija>(
        igraciListe.map((ig) => ig.socket),
        'partija:eliminacija',
        (e) => e.razlog.startsWith('mrtva_slova'),
        10_000,
        'PR05 kaladont = mrtva slova',
      );
      const novaRundaPromise = cekajSljedecuRundu(sayer.socket, runda.runda);
      sayer.socket.emit('potez:rijec', { rijec: 'kaladont' });
      const eliminacija = await eliminacijaPromise;
      expect(eliminacija.igracId).toBe(sayer.token);
      expect(eliminacija.bodZa).toBeNull();
      expect(eliminacija.razlog).not.toBe('kaladont');
      const novaRunda = await novaRundaPromise;
      const aktivni = new Set(pocetak.sjedala.map((s) => s.igracId).filter((id) => id !== sayer.token));
      expect(novaRunda.naPotezuId).toBe(sljedeciUKrugu(pocetak.sjedala, sayer.token, aktivni));
      expect(aktivni.has(autorKa)).toBe(true);

      await odgodi(200);
      const ucinci = await baza
        .select()
        .from(ucinakPosebneRijeci)
        .where(eq(ucinakPosebneRijeci.partijaId, pocetak.partijaId));
      expect(ucinci).toHaveLength(0);
    } finally {
      odspojiIgrace(igraciListe);
    }
  });

  it('Bruno Ne znam → dokaz; Ana dokaže → Bruno ispada s Aninim kreditom', async () => {
    const { igraciListe, pocetak, runda } = await pokreniDokazi(3);
    try {
      const potrosene = new Set(await grupeRijeci(runda.rijec));
      const anaRijec = await pronadjiRijecNaPrefiks(runda.trazenaSlova, potrosene);
      const ana = igraciListe.find((ig) => ig.token === runda.naPotezuId)!;
      const prihvacenoPromise = cekajPrihvacenOdIgraca(ana.socket, ana.token);
      ana.socket.emit('potez:rijec', { rijec: anaRijec, turnToken: runda.turnToken });
      const prihvaceno = await prihvacenoPromise;
      const bruno = igraciListe.find((ig) => ig.token === prihvaceno.sljedeciId)!;

      const dokazPromise = cekajEventNaBiloKojem<{
        autorId: string;
        cekateljId: string;
        turnToken: string;
        trazenaSlova: string;
        razlogOtvaranja: string;
        cekateljVecIspao: boolean;
      }>(
        igraciListe.map((ig) => ig.socket),
        'dokaz:zatrazen',
        () => true,
        8_000,
        'PR05 dokaz zatražen',
      );
      // Bruno klikne Ne znam — NE smije dobiti eliminaciju prije Anina odgovora.
      const ranaEliminacija = cekajEventNaBiloKojem<Eliminacija>(
        igraciListe.map((ig) => ig.socket),
        'partija:eliminacija',
        (e) => e.igracId === bruno.token,
        400,
        'PR05 Bruno ne smije rano ispasti',
      ).then(
        () => 'eliminiran' as const,
        () => 'nije' as const,
      );
      bruno.socket.emit('potez:ne-znam', { turnToken: prihvaceno.turnToken });
      const dokaz = await dokazPromise;
      expect(dokaz.autorId).toBe(ana.token);
      expect(dokaz.cekateljId).toBe(bruno.token);
      expect(dokaz.razlogOtvaranja).toBe('ne_znam');
      expect(dokaz.cekateljVecIspao).toBe(false);
      expect(await ranaEliminacija).toBe('nije');

      const potroseneNakon = uzGrupe(potrosene, await grupeRijeci(anaRijec));
      const dokazRijec = await pronadjiRijecNaPrefiks(dokaz.trazenaSlova, potroseneNakon);
      const elimBrunoPromise = cekajEventNaBiloKojem<Eliminacija>(
        igraciListe.map((ig) => ig.socket),
        'partija:eliminacija',
        (e) => e.igracId === bruno.token,
        10_000,
        'PR05 Bruno nakon dokaza',
      );
      const novaRundaPromise = cekajSljedecuRundu(ana.socket, runda.runda);
      ana.socket.emit('potez:rijec', { rijec: dokazRijec, turnToken: dokaz.turnToken });
      const elimBruno = await elimBrunoPromise;
      expect(elimBruno.bodZa).toBe(ana.token);
      // Mid-dokaz elim uz preostale aktivne: nije nepovratni završetak.
      expect(elimBruno.partijaZavrsava).toBeFalsy();
      const novaRunda = await novaRundaPromise;
      const aktivni = new Set(pocetak.sjedala.map((s) => s.igracId).filter((id) => id !== bruno.token));
      expect(novaRunda.naPotezuId).toBe(sljedeciUKrugu(pocetak.sjedala, bruno.token, aktivni));
    } finally {
      odspojiIgrace(igraciListe);
    }
  });

  it('Bruno Ne znam → Ana dokaže → Bruno ispada → Ana pobjeda', async () => {
    const { igraciListe, pocetak, runda } = await pokreniDokazi(2);
    try {
      const potrosene = new Set(await grupeRijeci(runda.rijec));
      const anaRijec = await pronadjiRijecNaPrefiks(runda.trazenaSlova, potrosene);
      const ana = igraciListe.find((ig) => ig.token === runda.naPotezuId)!;
      const prihvacenoPromise = cekajPrihvacenOdIgraca(ana.socket, ana.token);
      ana.socket.emit('potez:rijec', { rijec: anaRijec, turnToken: runda.turnToken });
      const prihvaceno = await prihvacenoPromise;
      const bruno = igraciListe.find((ig) => ig.token === prihvaceno.sljedeciId)!;

      const dokazPromise = cekajEventNaBiloKojem<{
        autorId: string;
        cekateljId: string;
        turnToken: string;
        trazenaSlova: string;
        razlogOtvaranja: string;
        cekateljVecIspao: boolean;
      }>(
        igraciListe.map((ig) => ig.socket),
        'dokaz:zatrazen',
        () => true,
        8_000,
        'PR05 2p dokaz zatražen',
      );
      bruno.socket.emit('potez:ne-znam', { turnToken: prihvaceno.turnToken });
      const dokaz = await dokazPromise;
      expect(dokaz.autorId).toBe(ana.token);
      expect(dokaz.cekateljId).toBe(bruno.token);
      expect(dokaz.razlogOtvaranja).toBe('ne_znam');
      expect(dokaz.cekateljVecIspao).toBe(false);

      const potroseneNakon = uzGrupe(potrosene, await grupeRijeci(anaRijec));
      const dokazRijec = await pronadjiRijecNaPrefiks(dokaz.trazenaSlova, potroseneNakon);
      const krajPromise = new Promise<KrajPartije>((resolve) => {
        ana.socket.once('partija:kraj', resolve);
      });
      const elimBrunoPromise = cekajEventNaBiloKojem<Eliminacija>(
        igraciListe.map((ig) => ig.socket),
        'partija:eliminacija',
        (e) => e.igracId === bruno.token,
        10_000,
        'PR05 2p Bruno nakon dokaza',
      );
      ana.socket.emit('potez:rijec', { rijec: dokazRijec, turnToken: dokaz.turnToken });
      const elimBruno = await elimBrunoPromise;
      expect(elimBruno.bodZa).toBe(ana.token);
      expect(elimBruno.partijaZavrsava).toBe(true);
      const kraj = await krajPromise;
      const anaPlasman = kraj.plasmani.find((p) => p.igracId === ana.token);
      expect(anaPlasman?.plasman).toBe(1);
      expect(pocetak.sjedala).toHaveLength(2);
    } finally {
      odspojiIgrace(igraciListe);
    }
  });

  it('Bruno Ne znam → Ana Ne znam → Ana ispada, Bruno ostaje bez kredita', async () => {
    const { igraciListe, pocetak, runda } = await pokreniDokazi(2);
    try {
      const potrosene = new Set(await grupeRijeci(runda.rijec));
      const anaRijec = await pronadjiRijecNaPrefiks(runda.trazenaSlova, potrosene);
      const ana = igraciListe.find((ig) => ig.token === runda.naPotezuId)!;
      const prihvacenoPromise = cekajPrihvacenOdIgraca(ana.socket, ana.token);
      ana.socket.emit('potez:rijec', { rijec: anaRijec, turnToken: runda.turnToken });
      const prihvaceno = await prihvacenoPromise;
      const bruno = igraciListe.find((ig) => ig.token === prihvaceno.sljedeciId)!;

      const dokazPromise = cekajEventNaBiloKojem<{ turnToken: string; autorId: string }>(
        igraciListe.map((ig) => ig.socket),
        'dokaz:zatrazen',
        () => true,
        8_000,
        'PR05 dokaz neuspjeh',
      );
      bruno.socket.emit('potez:ne-znam', { turnToken: prihvaceno.turnToken });
      const dokaz = await dokazPromise;

      const krajPromise = new Promise<KrajPartije>((resolve) => {
        bruno.socket.once('partija:kraj', resolve);
      });
      const elimAnaPromise = cekajEventNaBiloKojem<Eliminacija>(
        igraciListe.map((ig) => ig.socket),
        'partija:eliminacija',
        (e) => e.igracId === ana.token,
        10_000,
        'PR05 Ana neuspjeh',
      );
      ana.socket.emit('potez:ne-znam', { turnToken: dokaz.turnToken });
      const elimAna = await elimAnaPromise;
      expect(elimAna.bodZa).toBeNull();
      const kraj = await krajPromise;
      const brunoPlasman = kraj.plasmani.find((p) => p.igracId === bruno.token);
      expect(brunoPlasman?.plasman).toBe(1);
      expect(pocetak.sjedala).toHaveLength(2);
    } finally {
      odspojiIgrace(igraciListe);
    }
  });

  it('sistemska riječ + Ne znam = redovna eliminacija (nema dokaza)', async () => {
    const { igraciListe, pocetak, runda } = await pokreniDokazi(3);
    try {
      const otvarac = igraciListe.find((ig) => ig.token === runda.naPotezuId)!;
      const elimPromise = cekajEventNaBiloKojem<Eliminacija>(
        igraciListe.map((ig) => ig.socket),
        'partija:eliminacija',
        (e) => e.igracId === otvarac.token && e.razlog === 'ne_znam',
        8_000,
        'PR05 sistemska Ne znam',
      );
      const dokazRace = cekajEventNaBiloKojem(
        igraciListe.map((ig) => ig.socket),
        'dokaz:zatrazen',
        () => true,
        500,
        'PR05 ne smije dokaz',
      ).then(
        () => true,
        () => false,
      );
      otvarac.socket.emit('potez:ne-znam', { turnToken: runda.turnToken });
      await elimPromise;
      expect(await dokazRace).toBe(false);
      expect(pocetak.pravila).toBe('dokazi_nastavak');
    } finally {
      odspojiIgrace(igraciListe);
    }
  });

  it('Bruno izadji na potezu → dokaz; Ana uspije → kredit Ani', async () => {
    const { igraciListe, pocetak, runda } = await pokreniDokazi(3);
    try {
      const potrosene = new Set(await grupeRijeci(runda.rijec));
      const anaRijec = await pronadjiRijecNaPrefiks(runda.trazenaSlova, potrosene);
      const ana = igraciListe.find((ig) => ig.token === runda.naPotezuId)!;
      const prihvacenoPromise = cekajPrihvacenOdIgraca(ana.socket, ana.token);
      ana.socket.emit('potez:rijec', { rijec: anaRijec, turnToken: runda.turnToken });
      const prihvaceno = await prihvacenoPromise;
      const bruno = igraciListe.find((ig) => ig.token === prihvaceno.sljedeciId)!;

      const elimBrunoPromise = cekajEventNaBiloKojem<Eliminacija>(
        igraciListe.map((ig) => ig.socket),
        'partija:eliminacija',
        (e) => e.igracId === bruno.token && e.razlog === 'prekid',
        8_000,
        'PR05 Bruno izadji',
      );
      const dokazPromise = cekajEventNaBiloKojem<{
        turnToken: string;
        trazenaSlova: string;
        cekateljVecIspao: boolean;
      }>(
        igraciListe.map((ig) => ig.socket),
        'dokaz:zatrazen',
        () => true,
        8_000,
        'PR05 dokaz nakon izadji',
      );
      bruno.socket.emit('partija:izadji');
      const elimBruno = await elimBrunoPromise;
      expect(elimBruno.bodZa).toBeNull();
      const dokaz = await dokazPromise;
      expect(dokaz.cekateljVecIspao).toBe(true);

      const potroseneNakon = uzGrupe(potrosene, await grupeRijeci(anaRijec));
      const dokazRijec = await pronadjiRijecNaPrefiks(dokaz.trazenaSlova, potroseneNakon);
      // Kredit ide u snimku (partija:stanje), ne drugim partija:eliminacija (Bugbot duplicate).
      const stanjeSKreditom = new Promise<StanjePartije>((resolve) => {
        function handler(s: StanjePartije) {
          const elim = s.eliminacije.find((e) => e.igracId === bruno.token && e.bodZa === ana.token);
          if (!elim) return;
          ana.socket.off('partija:stanje', handler);
          resolve(s);
        }
        ana.socket.on('partija:stanje', handler);
      });
      const novaRundaPromise = cekajSljedecuRundu(ana.socket, runda.runda);
      const dokazPrihvacenPromise = cekajPrihvacenOdIgraca(ana.socket, ana.token);
      ana.socket.emit('potez:rijec', { rijec: dokazRijec, turnToken: dokaz.turnToken });
      const dokazPrihvacen = await dokazPrihvacenPromise;
      expect(dokazPrihvacen.predajePotez).toBe(false);
      const snimka = await stanjeSKreditom;
      expect(snimka.eliminacije.filter((e) => e.igracId === bruno.token)).toHaveLength(1);
      expect(snimka.eliminacije.find((e) => e.igracId === bruno.token)?.bodZa).toBe(ana.token);
      const novaRunda = await novaRundaPromise;
      const aktivni = new Set(pocetak.sjedala.map((s) => s.igracId).filter((id) => id !== bruno.token));
      expect(novaRunda.naPotezuId).toBe(sljedeciUKrugu(pocetak.sjedala, bruno.token, aktivni));
    } finally {
      odspojiIgrace(igraciListe);
    }
  });
});

describe('#188 najava prvog igrača', () => {
  it('Brza igra: početna najava odgovara stvarnom otvaraču runde', async () => {
    const igraci = await Promise.all([spojiIgraca(), spojiIgraca(), spojiIgraca()]);
    const pocetakPromise = new Promise<PocetakPartije>((resolve) => {
      igraci[0]!.socket.once('partija:pocetak', resolve);
    });
    const rundaPromise = cekajRunduOtvorenu(igraci[0]!.socket);
    for (const igrac of igraci) igrac.socket.emit('red:udji', { mod: 'tri_igraca', pravila: 'klasicni' });
    const [pocetak, runda] = await Promise.all([pocetakPromise, rundaPromise]);

    expect(pocetak.sljedeciNaPotezuId).toBeTruthy();
    expect(runda.naPotezuId).toBe(pocetak.sljedeciNaPotezuId);

    odspojiIgrace(igraci);
  });

});
