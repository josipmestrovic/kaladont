import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { izgradiPosluzitelj } from '../src/server.js';

let app: FastifyInstance;
let adresa: string;

beforeAll(async () => {
  ({ app } = await izgradiPosluzitelj());
  await app.listen({ port: 0, host: '127.0.0.1' });
  const podaci = app.server.address();
  const port = typeof podaci === 'object' && podaci ? podaci.port : 0;
  adresa = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await app.close();
});

async function gostToken(): Promise<string> {
  const odgovor = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
  const podaci = (await odgovor.json()) as { token: string };
  return podaci.token;
}

describe('GET /profil/kolekcija/stavke', () => {
  it('odbija neprijavljeni zahtjev', async () => {
    const odgovor = await fetch(`${adresa}/api/profil/kolekcija/stavke`);
    expect(odgovor.status).toBe(401);
  });

  it('vraća 400 na neispravan cursor', async () => {
    const token = await gostToken();
    const odgovor = await fetch(`${adresa}/api/profil/kolekcija/stavke?cursor=nije-cursor`, {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(odgovor.status).toBe(400);
    await expect(odgovor.json()).resolves.toMatchObject({ ok: false, greska: 'Neispravan cursor kolekcije.' });
  });

  it('vraća prazan popis za novog gosta', async () => {
    const token = await gostToken();
    const odgovor = await fetch(`${adresa}/api/profil/kolekcija/stavke`, {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(odgovor.status).toBe(200);
    const tijelo = (await odgovor.json()) as { ok: boolean; stavke: unknown[]; ukupnoFiltrirano: number };
    expect(tijelo.ok).toBe(true);
    expect(tijelo.stavke).toEqual([]);
    expect(tijelo.ukupnoFiltrirano).toBe(0);
  });
});
