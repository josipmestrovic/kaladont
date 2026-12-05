import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { io as ioClient } from 'socket.io-client';
import { izgradiPosluzitelj } from '../src/server.js';
import { baza } from '../src/baza/klijent.js';
import {
  analitikaIgre,
  analitikaSudjelovanja,
  autentikacijskiHandoff,
  autentikacijskiIdentiteti,
  dokaziDostignucaTrecaSreca,
  igraci,
  nizoviPobjedaIgraca,
  oauthTransakcije,
  osobniRekordiIgraca,
  partije,
  pohvaleIgre,
  povratneInformacije,
  registracijeNaCekanju,
  rezultatiFormeIgraca,
  sesije,
  statistikeModaIgraca,
  statistikeRijeciIgraca,
  sudioniciPartije,
} from '../src/baza/shema.js';
import { izdajSesiju } from '../src/racuni/sesije.js';
import { obrisiRacun } from '../src/racuni/brisanje.js';
import {
  spremiRaniPorazUBazi,
  zakljuciPartijuUBazi,
} from '../src/igra/upis-partije.js';
import { upsertPocetakIgre } from '../src/analitika/igre.js';
import { dodijeliDoprinos } from '../src/dostignuca/dodjela.js';

const EMAIL = `brisanje-${Date.now()}@example.com`;
const LOZINKA = 'lozinka123';
let app: FastifyInstance;
let adresa: string;
let igracId: string;
let sesijskiToken: string;
let providerSubject: string;
let partijaId: string;
let analyticsIgraId = randomUUID();

beforeAll(async () => {
  ({ app } = await izgradiPosluzitelj());
  await app.listen({ port: 0, host: '127.0.0.1' });
  const podaci = app.server.address();
  const port = typeof podaci === 'object' && podaci ? podaci.port : 0;
  adresa = `http://127.0.0.1:${port}`;

  const [igrac] = await baza
    .insert(igraci)
    .values({
      vrsta: 'registriran',
      nadimak: 'Brisanje Test',
      email: EMAIL,
      lozinkaHash: LOZINKA,
      dovrseneIgre: 5,
    })
    .returning({ id: igraci.id });
  igracId = igrac!.id;
  const sesija = await izdajSesiju(igracId);
  sesijskiToken = sesija.token;
  providerSubject = `brisanje-${randomUUID()}`;
  await baza.insert(autentikacijskiIdentiteti).values({
    igracId,
    provider: 'google',
    providerSubject,
  });
  await baza.insert(oauthTransakcije).values({
    stateHash: randomUUID(),
    nonce: randomUUID(),
    pkceVerifier: randomUUID(),
    preglednikHash: randomUUID(),
    namjera: 'povezivanje',
    inicijalnaSesijaVrsta: 'registriran',
    inicijalnaSesijaId: sesija.sesijaId,
    inicijalniIgracId: igracId,
    povratniPut: '/',
    istice: new Date(Date.now() + 60_000),
  });
  await baza.insert(registracijeNaCekanju).values({
    tokenHash: randomUUID(),
    preglednikHash: randomUUID(),
    metoda: 'email',
    email: `pending-${EMAIL}`,
    emailPotvrdjen: true,
    lozinkaHash: 'testni-hash',
    inicijalnaSesijaVrsta: 'registriran',
    inicijalnaSesijaId: sesija.sesijaId,
    inicijalniIgracId: igracId,
    istice: new Date(Date.now() + 60_000),
  });
  await baza.insert(autentikacijskiHandoff).values({
    tokenHash: randomUUID(),
    preglednikHash: randomUUID(),
    sesijaId: sesija.sesijaId,
    inicijalnaSesijaVrsta: 'registriran',
    inicijalnaSesijaId: sesija.sesijaId,
    inicijalniIgracId: igracId,
    tipIshoda: 'potrebno_povezivanje',
    referencaVrsta: 'igrac',
    referencaId: igracId,
    istice: new Date(Date.now() + 60_000),
    googleProviderSubject: `handoff-${randomUUID()}`,
    googleEmail: EMAIL,
    googleEmailPotvrdjen: true,
    googleAuthTimeAt: new Date(),
  });
  partijaId = randomUUID();
  await baza.insert(partije).values({
    id: partijaId,
    mod: 'cetiri_igraca',
    status: 'u_tijeku',
  });
  await baza.insert(sudioniciPartije).values({
    partijaId,
    igracId,
    nadimak: 'Stari javni nadimak',
    sjedalo: 1,
    plasman: 1,
    iskustvo: 12,
  });
  await baza.insert(nizoviPobjedaIgraca).values({
    igracId,
    mod: 'cetiri_igraca',
    trenutniNiz: 2,
    najboljiNiz: 3,
  });
  await baza.insert(rezultatiFormeIgraca).values({
    igracId,
    partijaId,
    mod: 'cetiri_igraca',
    plasman: 1,
    bodovi: 3,
    eliminacije: 1,
  });
  await baza.insert(statistikeModaIgraca).values({
    igracId,
    mod: 'tri_igraca',
    odigrane: 1,
    pobjede: 1,
    bodovi: 2,
  });
  await baza.insert(osobniRekordiIgraca).values({
    igracId,
    najduzaRijec: 'privatni-rekord',
    najduzaRijecGrafemi: 15,
  });
  await baza.insert(pohvaleIgre).values({
    igraId: partijaId,
    igracId,
    vrsta: 'najduzi_niz',
    vrijednost: 2,
  });
  await baza.insert(povratneInformacije).values({
    igracId,
    poruka: 'Privatni komentar',
  });
  await baza.insert(dokaziDostignucaTrecaSreca).values({
    igracId,
    partijaId,
  });
  await baza.insert(statistikeRijeciIgraca).values({ igracId, mod: 'cetiri_igraca' });
});

afterAll(async () => {
  await baza.delete(analitikaIgre).where(eq(analitikaIgre.igraId, analyticsIgraId));
  await baza.delete(sudioniciPartije).where(eq(sudioniciPartije.partijaId, partijaId));
  await baza.delete(partije).where(eq(partije.id, partijaId));
  await baza.delete(igraci).where(eq(igraci.id, igracId));
  await app.close();
});

describe('ručno brisanje računa', () => {
  it('zahtijeva eksplicitnu potvrdu', async () => {
    await expect(obrisiRacun(EMAIL, false)).rejects.toThrow('Brisanje nije potvrđeno');
  });

  it('uklanja privatne podatke, zadržava neutralni zapis i odbija auth', async () => {
    const socket = await new Promise<ReturnType<typeof ioClient>>((resolve, reject) => {
      const veza = ioClient(adresa, {
        auth: { token: sesijskiToken },
        forceNew: true,
        reconnection: false,
      });
      veza.once('connect', () => resolve(veza));
      veza.once('connect_error', reject);
    });
    const zatvorena = new Promise<{ kod: string }>((resolve) => {
      socket.once('veza:zatvorena', resolve);
    });

    const ishod = await obrisiRacun(EMAIL, true);
    expect(ishod).toBe('obrisan');
    await expect(zatvorena).resolves.toMatchObject({ kod: 'SESIJA_ISTEKLA' });
    expect(socket.connected).toBe(false);

    const [igrac] = await baza.select().from(igraci).where(eq(igraci.id, igracId));
    expect(igrac?.obrisanAt).toBeInstanceOf(Date);
    expect(igrac?.nadimak).toBe('Obrisani igrač');
    expect(igrac?.email).toBeNull();
    expect(igrac?.lozinkaHash).toBeNull();
    expect(igrac?.dovrseneIgre).toBe(0);
    expect(await baza.select().from(sesije).where(eq(sesije.igracId, igracId))).toHaveLength(0);
    expect(await baza.select().from(statistikeRijeciIgraca).where(eq(statistikeRijeciIgraca.igracId, igracId))).toHaveLength(0);
    for (const tablica of [
      nizoviPobjedaIgraca,
      rezultatiFormeIgraca,
      statistikeModaIgraca,
      osobniRekordiIgraca,
      pohvaleIgre,
      povratneInformacije,
      dokaziDostignucaTrecaSreca,
    ]) {
      expect(
        await baza
          .select()
          .from(tablica)
          .where(eq(tablica.igracId, igracId)),
      ).toHaveLength(0);
    }
    const [javniSudionik] = await baza
      .select({
        nadimak: sudioniciPartije.nadimak,
        iskustvo: sudioniciPartije.iskustvo,
      })
      .from(sudioniciPartije)
      .where(eq(sudioniciPartije.igracId, igracId));
    expect(javniSudionik).toEqual({
      nadimak: 'Obrisani igrač',
      iskustvo: 0,
    });
    await spremiRaniPorazUBazi({
      partijaId,
      igracId,
      mod: 'cetiri_igraca',
      plasman: 2,
      bodovi: 0,
      eliminacije: 0,
      nacinIspadanja: 'prekid',
    });
    expect(
      await baza
        .select()
        .from(rezultatiFormeIgraca)
        .where(eq(rezultatiFormeIgraca.igracId, igracId)),
    ).toHaveLength(0);
    expect(
      await baza
        .select()
        .from(nizoviPobjedaIgraca)
        .where(eq(nizoviPobjedaIgraca.igracId, igracId)),
    ).toHaveLength(0);
    const kasniDoprinos = await baza.transaction((tx) =>
      dodijeliDoprinos(tx, {
        igracId,
        dostignuceId: 'privatnik',
        dokaz: { vrsta: 'privatnik', partijaId },
        zavrsenoU: new Date(),
        izvor: 'brisanje-test',
      })
    );
    expect(kasniDoprinos).toEqual({
      doprinosUmetnut: false,
      novaDostignuca: [],
      noveObavijesti: [],
    });
    await zakljuciPartijuUBazi(partijaId, igracId, [{
      igracId,
      plasman: 1,
      bodovi: 3,
      eliminacije: 0,
      nacinIspadanja: 'ne_znam',
    }]);
    const [igracNakonPartije] = await baza
      .select({
        iskustvoUkupno: igraci.iskustvoUkupno,
        odigrane: igraci.odigrane,
        dovrseneIgre: igraci.dovrseneIgre,
      })
      .from(igraci)
      .where(eq(igraci.id, igracId));
    expect(igracNakonPartije).toEqual({
      iskustvoUkupno: 0,
      odigrane: 0,
      dovrseneIgre: 0,
    });
    expect(
      await baza
        .select()
        .from(nizoviPobjedaIgraca)
        .where(eq(nizoviPobjedaIgraca.igracId, igracId)),
    ).toHaveLength(0);
    const arhiva = await fetch(
      `${adresa}/api/partije/${partijaId}/plasmani`,
    );
    expect(arhiva.status).toBe(200);
    expect((await arhiva.json()).partija.plasmani[0]).toMatchObject({
      nadimak: 'Obrisani igrač',
      javniProfil: false,
    });
    expect(
      await baza
        .select()
        .from(autentikacijskiIdentiteti)
        .where(eq(autentikacijskiIdentiteti.providerSubject, providerSubject)),
    ).toHaveLength(0);
    expect(
      await baza
        .select()
        .from(oauthTransakcije)
        .where(eq(oauthTransakcije.inicijalniIgracId, igracId)),
    ).toHaveLength(0);
    expect(
      await baza
        .select()
        .from(registracijeNaCekanju)
        .where(eq(registracijeNaCekanju.inicijalniIgracId, igracId)),
    ).toHaveLength(0);
    expect(
      await baza
        .select()
        .from(autentikacijskiHandoff)
        .where(eq(autentikacijskiHandoff.inicijalniIgracId, igracId)),
    ).toHaveLength(0);

    const profil = await fetch(`${adresa}/api/profil`, {
      headers: { authorization: `Bearer ${sesijskiToken}` },
    });
    expect(profil.status).toBe(401);

    await expect(
      new Promise((resolve, reject) => {
        const socket = ioClient(adresa, { auth: { token: sesijskiToken }, forceNew: true, reconnection: false });
        socket.on('connect', () => reject(new Error('obrisani račun se ne smije spojiti')));
        socket.on('connect_error', (greska) => {
          socket.disconnect();
          resolve(greska);
        });
      }),
    ).resolves.toBeDefined();
    analyticsIgraId = randomUUID();
    await upsertPocetakIgre({
      igraId: analyticsIgraId,
      kontekst: 'javna',
      mod: 'cetiri_igraca',
      pravila: 'klasicni',
      pocetakU: new Date(),
      sudionici: [{
        igracId,
        vrstaRacunaNaPocetku: 'registriran',
      }],
    });
    expect(
      await baza
        .select()
        .from(analitikaSudjelovanja)
        .where(eq(analitikaSudjelovanja.igracId, igracId)),
    ).toHaveLength(0);
  });

  it('ponovljeno brisanje je idempotentno', async () => {
    expect(await obrisiRacun(EMAIL, true)).toBe('nije-pronaden');
  });
});
