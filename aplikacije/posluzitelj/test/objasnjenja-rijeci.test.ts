import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { izgradiPosluzitelj } from '../src/server.js';
import { baza } from '../src/baza/klijent.js';
import { eliminacijePoRijeci, igraci, objasnjenjaRijeci, rijeci } from '../src/baza/shema.js';
import { ocistiMemorijuNajopasnijihRijeci } from '../src/ljestvice/najopasnije-rijeci.js';

const SLOVA = 'abcdefghijklmnoprstuvz';

function testRijec(prefiks: string): string {
  let rijec = prefiks;
  while (rijec.length < 10) {
    rijec += SLOVA[Math.floor(Math.random() * SLOVA.length)];
  }
  return rijec;
}

async function osigurajRijec(rijec: string): Promise<void> {
  await baza
    .insert(rijeci)
    .values({
      rijec,
      prvaDva: rijec.slice(0, 2),
      zadnjaDva: rijec.slice(-2),
      aktivna: true,
    })
    .onConflictDoNothing();
}

async function upisiEliminacije(rijec: string, broj: number): Promise<void> {
  const partijaId = randomUUID();
  for (let i = 1; i <= broj; i += 1) {
    await baza.insert(eliminacijePoRijeci).values({
      partijaId,
      redniBroj: i,
      kontekst: 'javna',
      rijec,
      razlog: 'istek',
    });
  }
}

async function registriraj(app: FastifyInstance, prefiks: string) {
  const odgovor = await app.inject({
    url: '/api/racuni/registracija',
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email: `${prefiks}-${Date.now()}@example.com`,
      lozinka: 'lozinka123',
      potvrdaDob16: true,
      prihvacamUvjete: true,
      nadimak: `${prefiks}${randomUUID().replaceAll('-', '').slice(0, 8)}`,
    }),
  });
  expect(odgovor.statusCode).toBe(200);
  return odgovor.json() as { igracId: string; sesijskiToken: string };
}

describe('objašnjenja najopasnijih riječi', () => {
  let app: FastifyInstance;
  let zaustavi: () => Promise<void>;
  const rijecTop = testRijec('vrh');
  const rijecIzvan = testRijec('van');

  beforeAll(async () => {
    ({ app, zaustavi } = await izgradiPosluzitelj({
      postavkeMotora: { tolerancijaPrekidaMs: 50 },
      socketOgranicenja: { handshakePoIpMinuti: 1_000 },
    }));
    await app.listen({ port: 0, host: '127.0.0.1' });
    await osigurajRijec(rijecTop);
    await osigurajRijec(rijecIzvan);
    await upisiEliminacije(rijecTop, 3);
    ocistiMemorijuNajopasnijihRijeci();
  });

  afterAll(async () => {
    await baza.delete(eliminacijePoRijeci).where(eq(eliminacijePoRijeci.rijec, rijecTop));
    await baza.delete(objasnjenjaRijeci).where(eq(objasnjenjaRijeci.rijec, rijecTop));
    await baza.delete(objasnjenjaRijeci).where(eq(objasnjenjaRijeci.rijec, rijecIzvan));
    await zaustavi();
  }, 120_000);

  it('javni GET vraća objasnjenje i seed ne pregazi admin izmjenu', async () => {
    const javno = await app.inject({ method: 'GET', url: '/api/rijeci/najopasnije?limit=100' });
    expect(javno.statusCode).toBe(200);
    expect(javno.headers['cache-control']).toBe('public, max-age=0, must-revalidate');
    const tijelo = javno.json<{ rijeci: Array<{ rijec: string; objasnjenje: string | null }> }>();
    const nasa = tijelo.rijeci.find((stavka) => stavka.rijec === rijecTop);
    expect(nasa).toBeTruthy();
    expect(nasa?.objasnjenje === null || typeof nasa?.objasnjenje === 'string').toBe(true);

    const [seed] = await baza
      .select()
      .from(objasnjenjaRijeci)
      .where(eq(objasnjenjaRijeci.rijec, 'njegovatelj'))
      .limit(1);
    expect(seed?.izvor).toBe('llm_nacrt');

    await baza
      .update(objasnjenjaRijeci)
      .set({ objasnjenje: 'Admin tekst za seed.', izvor: 'admin' })
      .where(eq(objasnjenjaRijeci.rijec, 'njegovatelj'));
    await baza.execute(sql`
      INSERT INTO objasnjenja_rijeci (rijec, objasnjenje, izvor, azurirao_igrac_id)
      VALUES ('njegovatelj', 'Pokušaj pregaza.', 'llm_nacrt', NULL)
      ON CONFLICT (rijec) DO NOTHING
    `);
    const [nakon] = await baza
      .select()
      .from(objasnjenjaRijeci)
      .where(eq(objasnjenjaRijeci.rijec, 'njegovatelj'))
      .limit(1);
    expect(nakon?.objasnjenje).toBe('Admin tekst za seed.');
    expect(nakon?.izvor).toBe('admin');
    await baza
      .update(objasnjenjaRijeci)
      .set({
        objasnjenje: 'Osoba koja profesionalno ili redovito brine o bolesnima, starijima ili nemoćnima.',
        izvor: 'llm_nacrt',
        azuriraoIgracId: null,
      })
      .where(eq(objasnjenjaRijeci.rijec, 'njegovatelj'));
  });

  it('admin rute štite pristup i izmjena je odmah vidljiva na javnom GET-u', async () => {
    const bezPrijave = await app.inject({ method: 'GET', url: '/api/admin/najopasnije-objasnjenja' });
    expect(bezPrijave.statusCode).toBe(401);

    const obican = await registriraj(app, 'Obic');
    const zabranjeno = await app.inject({
      method: 'GET',
      url: '/api/admin/najopasnije-objasnjenja',
      headers: { authorization: `Bearer ${obican.sesijskiToken}` },
    });
    expect(zabranjeno.statusCode).toBe(403);

    const admin = await registriraj(app, 'Adm');
    await baza.update(igraci).set({ vrsta: 'admin' }).where(eq(igraci.id, admin.igracId));

    const spremi = await app.inject({
      method: 'PUT',
      url: `/api/admin/najopasnije-objasnjenja/${rijecTop}`,
      headers: {
        authorization: `Bearer ${admin.sesijskiToken}`,
        'content-type': 'application/json',
      },
      payload: { objasnjenje: 'Testno objašnjenje s ljestvice.' },
    });
    expect(spremi.statusCode).toBe(200);

    const javno = await app.inject({ method: 'GET', url: '/api/rijeci/najopasnije?limit=100' });
    const nasa = javno.json<{ rijeci: Array<{ rijec: string; objasnjenje: string | null }> }>()
      .rijeci.find((stavka) => stavka.rijec === rijecTop);
    expect(nasa?.objasnjenje).toBe('Testno objašnjenje s ljestvice.');

    const izvan = await app.inject({
      method: 'PUT',
      url: `/api/admin/najopasnije-objasnjenja/${rijecIzvan}`,
      headers: {
        authorization: `Bearer ${admin.sesijskiToken}`,
        'content-type': 'application/json',
      },
      payload: { objasnjenje: 'Riječ izvan trenutnog top 100.' },
    });
    expect(izvan.statusCode).toBe(200);

    const popis = await app.inject({
      method: 'GET',
      url: `/api/admin/najopasnije-objasnjenja?filter=admin&q=${rijecIzvan}`,
      headers: { authorization: `Bearer ${admin.sesijskiToken}` },
    });
    expect(popis.statusCode).toBe(200);
    const adminTijelo = popis.json<{
      rijeci: Array<{ rijec: string; mjesto: number | null; brojEliminacija: number | null }>;
    }>();
    const izvanStavka = adminTijelo.rijeci.find((stavka) => stavka.rijec === rijecIzvan);
    expect(izvanStavka).toMatchObject({ mjesto: null, brojEliminacija: null });

    const prazno = await app.inject({
      method: 'PUT',
      url: `/api/admin/najopasnije-objasnjenja/${rijecTop}`,
      headers: {
        authorization: `Bearer ${admin.sesijskiToken}`,
        'content-type': 'application/json',
      },
      payload: { objasnjenje: '   ' },
    });
    expect(prazno.statusCode).toBe(400);

    const obrisi = await app.inject({
      method: 'DELETE',
      url: `/api/admin/najopasnije-objasnjenja/${rijecTop}`,
      headers: { authorization: `Bearer ${admin.sesijskiToken}` },
    });
    expect(obrisi.statusCode).toBe(200);
    const nakonBrisanja = await app.inject({ method: 'GET', url: '/api/rijeci/najopasnije?limit=100' });
    const nakon = nakonBrisanja.json<{ rijeci: Array<{ rijec: string; objasnjenje: string | null }> }>()
      .rijeci.find((stavka) => stavka.rijec === rijecTop);
    expect(nakon?.objasnjenje).toBeNull();
  });
});
