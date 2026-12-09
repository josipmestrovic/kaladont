import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { izgradiPosluzitelj } from '../src/server.js';
import { baza } from '../src/baza/klijent.js';
import { igraci } from '../src/baza/shema.js';

describe('GET /admin/analitika/gamifikacija globalna ostvarenost', () => {
  let app: FastifyInstance;
  let zaustavi: () => Promise<void>;

  beforeAll(async () => {
    ({ app, zaustavi } = await izgradiPosluzitelj({
      postavkeMotora: { tolerancijaPrekidaMs: 50 },
      socketOgranicenja: { handshakePoIpMinuti: 1_000 },
    }));
    await app.listen({ port: 0, host: '127.0.0.1' });
  });

  afterAll(async () => {
    await zaustavi();
  }, 120_000);

  it('bez prijave vraća 401', async () => {
    const odgovor = await app.inject({
      method: 'GET',
      url: '/api/admin/analitika/gamifikacija',
    });
    expect(odgovor.statusCode).toBe(401);
  });

  it('običan korisnik dobiva 403, admin dobiva tablicu', async () => {
    const obican = await app.inject({
      url: '/api/racuni/registracija',
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: `obicni-ostvarenost-${Date.now()}@example.com`,
        lozinka: 'lozinka123',
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak: `O${randomUUID().replaceAll('-', '').slice(0, 11)}`,
      }),
    });
    expect(obican.statusCode).toBe(200);
    const { sesijskiToken: tokenObicni } = obican.json() as { sesijskiToken: string };
    const zabranjeno = await app.inject({
      method: 'GET',
      url: '/api/admin/analitika/gamifikacija',
      headers: { authorization: `Bearer ${tokenObicni}` },
    });
    expect(zabranjeno.statusCode).toBe(403);

    const admin = await app.inject({
      url: '/api/racuni/registracija',
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: `admin-ostvarenost-${Date.now()}@example.com`,
        lozinka: 'lozinka123',
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak: `A${randomUUID().replaceAll('-', '').slice(0, 11)}`,
      }),
    });
    expect(admin.statusCode).toBe(200);
    const { igracId, sesijskiToken } = admin.json() as { igracId: string; sesijskiToken: string };
    await baza.update(igraci).set({ vrsta: 'admin' }).where(eq(igraci.id, igracId));

    const odgovor = await app.inject({
      method: 'GET',
      url: '/api/admin/analitika/gamifikacija',
      headers: { authorization: `Bearer ${sesijskiToken}` },
    });
    expect(odgovor.statusCode).toBe(200);
    const tijelo = odgovor.json() as {
      ok: boolean;
      globalnaOstvarenost: {
        nazivnik: number;
        izracunatoU: string;
        redovi: { id: string; naziv: string; razina: number; postotak: number | null }[];
      } | null;
    };
    expect(tijelo.ok).toBe(true);
    expect(tijelo.globalnaOstvarenost).not.toBeNull();
    expect(tijelo.globalnaOstvarenost!.nazivnik).toEqual(expect.any(Number));
    expect(tijelo.globalnaOstvarenost!.izracunatoU).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(tijelo.globalnaOstvarenost!.redovi.find((red) => red.id === 'iskustvo' && red.razina === 1)).toBeTruthy();
    expect(tijelo.globalnaOstvarenost!.redovi.find((red) => red.id === 'zagrijan' && red.razina === 1)).toBeTruthy();
  });
});
