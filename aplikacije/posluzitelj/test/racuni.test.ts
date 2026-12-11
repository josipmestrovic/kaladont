import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { io as ioClient } from 'socket.io-client';
import { eq } from 'drizzle-orm';
import { ZADANI_AVATAR_CONFIG } from 'zajednicko';
import {
  ocistiTestniEmailUmasnik,
  postaviTestniEmailUmasnik,
} from '../src/email.js';
import { izdajTokenOdjaveIzdanja, izdajTokenPotvrdeEmaila, izdajTokenResetaLozinke } from '../src/racuni/tokeni.js';
import { izgradiPosluzitelj } from '../src/server.js';
import { baza } from '../src/baza/klijent.js';
import {
  autentikacijskiIdentiteti,
  igraci,
  registracijeNaCekanju,
  sesije,
} from '../src/baza/shema.js';
import { dohvatiSesiju, izdajSesiju, opozoviSesiju } from '../src/racuni/sesije.js';
import { poveziProviderIdentitet } from '../src/racuni/provider-identiteti.js';

let app: FastifyInstance;
let adresa: string;
let prijeZakljucavanjaInicijalneSesije:
  | (() => void | Promise<void>)
  | undefined;
let nakonProvjereLozinkePrijave:
  | (() => void | Promise<void>)
  | undefined;

const EMAIL = `test-${Date.now()}@example.com`;
const LOZINKA = 'lozinka123';

beforeAll(async () => {
  ({ app } = await izgradiPosluzitelj({
    legacyRegistracija: {
      prijeZakljucavanjaInicijalneSesije: async () => {
        await prijeZakljucavanjaInicijalneSesije?.();
      },
    },
    prijava: {
      nakonProvjereLozinke: async () => {
        await nakonProvjereLozinkePrijave?.();
      },
    },
  }));
  await app.listen({ port: 0, host: '127.0.0.1' });
  const podaci = app.server.address();
  const port = typeof podaci === 'object' && podaci ? podaci.port : 0;
  adresa = `http://127.0.0.1:${port}`;
});

afterEach(async () => {
  prijeZakljucavanjaInicijalneSesije = undefined;
  nakonProvjereLozinkePrijave = undefined;
  await baza.delete(igraci).where(eq(igraci.email, EMAIL));
});

afterAll(async () => {
  await app.close();
});

function stvoriKontrolnaVrata() {
  let otvori!: () => void;
  const spremnost = new Promise<void>((resolve) => {
    otvori = resolve;
  });
  return { spremnost, otvori };
}

describe('POST /racuni/registracija', () => {
  it('registrira novog korisnika i vraća sesijski token', async () => {
    const odgovor = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'TestIgrac' }),
    });
    expect(odgovor.status).toBe(200);
    const tijelo = (await odgovor.json()) as {
      ok: boolean;
      igracId: string;
      sesijskiToken: string;
    };
    expect(tijelo.ok).toBe(true);
    expect(tijelo.sesijskiToken).toMatch(/^sesija\.[A-Za-z0-9_-]{43}$/);

    const [redak] = await baza.select().from(igraci).where(eq(igraci.email, EMAIL));
    expect(redak?.vrsta).toBe('registriran');
    expect(redak?.lozinkaHash).not.toBe(LOZINKA); // hashirano, ne plaintext
    expect(redak?.emailPotvrdjen).toBe(false);
    expect(redak?.registriranAt?.toISOString()).toBe(redak?.stvoren.toISOString());
    expect(redak?.avatarConfig).toEqual(ZADANI_AVATAR_CONFIG);

    const korisnickeSesije = await baza.select().from(sesije).where(eq(sesije.igracId, tijelo.igracId));
    expect(korisnickeSesije).toHaveLength(1);
    expect(korisnickeSesije[0]?.tokenHash).not.toBe(tijelo.sesijskiToken);
    expect(korisnickeSesije[0]?.tokenHash).toHaveLength(64);
  });

  it('ignorira klijentski avatarConfig i uvijek dodjeljuje zadani', async () => {
    const odgovor = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: EMAIL,
        lozinka: LOZINKA,
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak: 'CustomAvatar',
        avatarConfig: {
          ...ZADANI_AVATAR_CONFIG,
          parts: { ...ZADANI_AVATAR_CONFIG.parts, hair: 'fonze' },
          colors: { ...ZADANI_AVATAR_CONFIG.colors, hair: '#E77979' },
        },
      }),
    });
    expect(odgovor.status).toBe(200);
    const [redak] = await baza.select().from(igraci).where(eq(igraci.email, EMAIL));
    expect(redak?.avatarConfig).toEqual(ZADANI_AVATAR_CONFIG);
  });

  it('nadograđuje gosta jednom, čuvajući ID, nastanak i postojeću statistiku', async () => {
    const gostOdgovor = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdgovor.json()) as { igracId: string; token: string };
    await baza.update(igraci).set({ odigrane: 7, pobjede: 3 }).where(eq(igraci.id, gost.igracId));
    const [prije] = await baza.select().from(igraci).where(eq(igraci.id, gost.igracId));
    const gostSocket = await new Promise<ReturnType<typeof ioClient>>((resolve, reject) => {
      const socket = ioClient(adresa, {
        auth: { token: gost.token, authGeneracija: 'legacy-registracija-test' },
        forceNew: true,
        reconnection: false,
      });
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
    });
    const staraVezaZatvorena = new Promise<{ authGeneracija?: string }>((resolve) => {
      gostSocket.once('veza:zatvorena', resolve);
    });

    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${gost.token}` },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'CvIgrac' }),
    });
    expect(registracija.status).toBe(200);
    const odgovor = (await registracija.json()) as { igracId: string };
    expect(odgovor.igracId).toBe(gost.igracId);
    await expect(staraVezaZatvorena).resolves.toMatchObject({
      authGeneracija: 'legacy-registracija-test',
    });
    expect(gostSocket.connected).toBe(false);
    expect(await dohvatiSesiju(gost.token)).toBeNull();
    const korisnickeSesije = await baza
      .select({ id: sesije.id })
      .from(sesije)
      .where(eq(sesije.igracId, gost.igracId));
    expect(korisnickeSesije).toHaveLength(1);

    const [nakon] = await baza.select().from(igraci).where(eq(igraci.id, gost.igracId));
    expect(nakon?.vrsta).toBe('registriran');
    expect(nakon?.stvoren.toISOString()).toBe(prije?.stvoren.toISOString());
    expect(nakon?.registriranAt?.getTime()).toBeGreaterThanOrEqual(prije?.stvoren.getTime() ?? 0);
    expect(nakon?.odigrane).toBe(7);
    expect(nakon?.pobjede).toBe(3);
    expect(nakon?.avatarConfig).toEqual(ZADANI_AVATAR_CONFIG);

    const ponovljeniEmail = `ponovljena-${EMAIL}`;
    try {
      const ponovljeniPokusaj = await fetch(`${adresa}/api/racuni/registracija`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${gost.token}` },
        body: JSON.stringify({ email: ponovljeniEmail, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N0013sb5'}),
      });
      expect(ponovljeniPokusaj.status).toBe(409);
      const duplikati = await baza.select({ id: igraci.id }).from(igraci).where(eq(igraci.email, ponovljeniEmail));
      expect(duplikati).toHaveLength(0);
    } finally {
      await baza.delete(igraci).where(eq(igraci.email, ponovljeniEmail));
    }
  });

  it('opoziv inicijalne sesije tijekom legacy konverzije završava atomskim 409', async () => {
    const gostOdgovor = await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' });
    const gost = (await gostOdgovor.json()) as {
      igracId: string;
      token: string;
      sesijaId: string;
    };
    const email = `legacy-opoziv-${randomUUID().slice(0, 8)}@example.com`;
    await baza.update(igraci).set({ odigrane: 9, bodoviUkupno: 12 }).where(eq(igraci.id, gost.igracId));
    const dosloDoSesije = stvoriKontrolnaVrata();
    const nastavi = stvoriKontrolnaVrata();
    prijeZakljucavanjaInicijalneSesije = async () => {
      dosloDoSesije.otvori();
      await nastavi.spremnost;
    };
    const registracija = fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${gost.token}`,
      },
      body: JSON.stringify({
        email,
        lozinka: LOZINKA,
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak: `Lo${randomUUID().slice(0, 8)}`,
      }),
    });

    try {
      await dosloDoSesije.spremnost;
      expect(await opozoviSesiju(gost.sesijaId)).toBe(true);
    } finally {
      nastavi.otvori();
    }
    const odgovor = await registracija;
    prijeZakljucavanjaInicijalneSesije = undefined;
    expect(odgovor.status).toBe(409);
    expect(await odgovor.json()).toMatchObject({
      kod: 'SESIJA_NEVALJANA',
    });

    const [igrac] = await baza
      .select()
      .from(igraci)
      .where(eq(igraci.id, gost.igracId));
    expect(igrac).toMatchObject({
      vrsta: 'gost',
      email: null,
      lozinkaHash: null,
      odigrane: 9,
      bodoviUkupno: 12,
    });
    expect(await baza.select().from(sesije).where(eq(sesije.igracId, gost.igracId))).toHaveLength(0);
    await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
  });

  it('odbija duplikat emaila', async () => {
    await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N002wtxa'}),
    });
    const drugi = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: 'nekaDrugaLozinka1', potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N003j6cv'}),
    });
    expect(drugi.status).toBe(409);
  });

  it('legacy registracija ne zauzima email aktivnog onboarding zapisa', async () => {
    const gostOdgovor = await fetch(`${adresa}/api/racuni/gost-sesija`, {
      method: 'POST',
    });
    const gost = (await gostOdgovor.json()) as { igracId: string; token: string };
    const gostSesija = await dohvatiSesiju(gost.token);
    if (!gostSesija) throw new Error('Nedostaje testna gostujuća sesija.');
    const email = `pending-legacy-${randomUUID().slice(0, 8)}@example.com`;
    const [pending] = await baza
      .insert(registracijeNaCekanju)
      .values({
        tokenHash: randomUUID(),
        preglednikHash: randomUUID(),
        metoda: 'email',
        email,
        lozinkaHash: 'testni-hash',
        inicijalnaSesijaVrsta: 'gost',
        inicijalnaSesijaId: gostSesija.id,
        inicijalniIgracId: gost.igracId,
        istice: new Date(Date.now() + 60_000),
      })
      .returning({ id: registracijeNaCekanju.id });
    try {
      const tijelo = {
        email,
        lozinka: LOZINKA,
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak: `P${randomUUID().slice(0, 9)}`,
      };
      const gostRegistracija = await fetch(`${adresa}/api/racuni/registracija`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${gost.token}`,
        },
        body: JSON.stringify(tijelo),
      });
      const novaRegistracija = await fetch(`${adresa}/api/racuni/registracija`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...tijelo, nadimak: `N${randomUUID().slice(0, 9)}` }),
      });
      expect(gostRegistracija.status).toBe(409);
      expect(novaRegistracija.status).toBe(409);
      expect(
        await baza.select({ id: igraci.id }).from(igraci).where(eq(igraci.email, email)),
      ).toHaveLength(0);
    } finally {
      await baza
        .delete(registracijeNaCekanju)
        .where(eq(registracijeNaCekanju.id, pending!.id));
      await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
    }
  });

  it('tretira email kao kanoniziran bez obzira na velika slova', async () => {
    const prvi = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL.toUpperCase(), lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N004fj9s'}),
    });
    expect(prvi.status).toBe(200);

    const drugi = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: 'nekaDrugaLozinka1', potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N005vaab'}),
    });
    expect(drugi.status).toBe(409);

    const [igrac] = await baza.select({ email: igraci.email }).from(igraci).where(eq(igraci.email, EMAIL));
    expect(igrac?.email).toBe(EMAIL);
  });

  it('odbija nadimak duži od 12 znakova', async () => {
    const odgovor = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'PredugackiNadimak' }),
    });
    expect(odgovor.status).toBe(400);
  });

  it('odbija case-insensitive duplikat nadimka registriranih', async () => {
    const email2 = `nadimak2-${EMAIL}`;
    await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'MarkoUniq' }),
    });
    const drugi = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: email2, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'markouniq' }),
    });
    expect(drugi.status).toBe(409);
    const tijelo = (await drugi.json()) as { kod?: string };
    expect(tijelo.kod).toBe('NADIMAK_ZAUZET');
    await baza.delete(igraci).where(eq(igraci.email, email2));
  });

  it('GET /racuni/nadimak-dostupnost razlikuje slobodan i zauzet', async () => {
    await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'ZauzetNick' }),
    });
    const zauzet = await fetch(`${adresa}/api/racuni/nadimak-dostupnost?nadimak=zauzetnick`);
    expect(zauzet.status).toBe(409);
    const slobodan = await fetch(`${adresa}/api/racuni/nadimak-dostupnost?nadimak=Slobodan99`);
    expect(slobodan.status).toBe(200);
    const tijelo = (await slobodan.json()) as { ok: boolean; dostupno: boolean };
    expect(tijelo.dostupno).toBe(true);
  });

  it('zahtijeva eksplicitan nadimak (bez email fallbacka)', async () => {
    const odgovor = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true }),
    });
    expect(odgovor.status).toBe(400);
  });

  it('konkurentna registracija istog nadimka propušta točno jednog', async () => {
    const sufiks = Date.now().toString(36).slice(-6);
    const nadimak = `Race${sufiks}`;
    const emailA = `race-a-${sufiks}@example.com`;
    const emailB = `race-b-${sufiks}@example.com`;
    try {
      const [prvi, drugi] = await Promise.all([
        fetch(`${adresa}/api/racuni/registracija`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: emailA, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak }),
        }),
        fetch(`${adresa}/api/racuni/registracija`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email: emailB, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak }),
        }),
      ]);
      const statusi = [prvi.status, drugi.status].sort((a, b) => a - b);
      expect(statusi).toEqual([200, 409]);
      const tijela = await Promise.all([prvi.json(), drugi.json()]) as { kod?: string }[];
      expect(tijela.some((t) => t.kod === 'NADIMAK_ZAUZET')).toBe(true);
    } finally {
      await baza.delete(igraci).where(eq(igraci.email, emailA));
      await baza.delete(igraci).where(eq(igraci.email, emailB));
    }
  });

  it('neuspjela konverzija gosta zbog zauzetog nadimka radi rollback (ostaje gost)', async () => {
    const sufiks = Date.now().toString(36).slice(-6);
    const nadimak = `Rb${sufiks}`;
    const emailZauzet = `rb-taken-${sufiks}@example.com`;
    const emailGost = `rb-gost-${sufiks}@example.com`;
    const gost = (await (await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' })).json()) as {
      igracId: string;
      token: string;
    };
    try {
      await fetch(`${adresa}/api/racuni/registracija`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: emailZauzet, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak }),
      });
      const odgovor = await fetch(`${adresa}/api/racuni/registracija`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${gost.token}`,
        },
        body: JSON.stringify({ email: emailGost, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak }),
      });
      expect(odgovor.status).toBe(409);
      const tijelo = (await odgovor.json()) as { kod?: string };
      expect(tijelo.kod).toBe('NADIMAK_ZAUZET');
      const [gostRed] = await baza
        .select({ vrsta: igraci.vrsta, email: igraci.email })
        .from(igraci)
        .where(eq(igraci.id, gost.igracId));
      expect(gostRed?.vrsta).toBe('gost');
      expect(gostRed?.email).toBeNull();
    } finally {
      await baza.delete(igraci).where(eq(igraci.email, emailZauzet));
      await baza.delete(igraci).where(eq(igraci.email, emailGost));
      await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
    }
  });

  it('rezervirani bot nadimci nisu dostupni ljudima', async () => {
    const zauzet = await fetch(`${adresa}/api/racuni/nadimak-dostupnost?nadimak=BOTINA`);
    expect(zauzet.status).toBe(409);
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'BOTINA' }),
    });
    expect(registracija.status).toBe(409);
    const tijelo = (await registracija.json()) as { kod?: string };
    expect(tijelo.kod).toBe('NADIMAK_ZAUZET');
  });

  it('gost i obrisani račun ne rezerviraju nadimak', async () => {
    const sufiks = Date.now().toString(36).slice(-6);
    const gostNadimak = `Gs${sufiks}`;
    const obrisanNadimak = `Ob${sufiks}`;
    const gostId = randomUUID();
    const obrisanId = randomUUID();
    try {
      await baza.insert(igraci).values({
        id: gostId,
        vrsta: 'gost',
        upravljac: 'covjek',
        nadimak: gostNadimak,
      });
      await baza.insert(igraci).values({
        id: obrisanId,
        vrsta: 'registriran',
        upravljac: 'covjek',
        nadimak: obrisanNadimak,
        email: `obrisan-${sufiks}@example.com`,
        obrisanAt: new Date(),
      });

      const gostDostupnost = await fetch(`${adresa}/api/racuni/nadimak-dostupnost?nadimak=${encodeURIComponent(gostNadimak)}`);
      expect(gostDostupnost.status).toBe(200);
      const obrisanDostupnost = await fetch(`${adresa}/api/racuni/nadimak-dostupnost?nadimak=${encodeURIComponent(obrisanNadimak)}`);
      expect(obrisanDostupnost.status).toBe(200);

      const { jeNadimakSlobodanZaBota } = await import('../src/racuni/nadimak-servis.js');
      await baza.transaction(async (tx) => {
        expect(await jeNadimakSlobodanZaBota(tx, gostNadimak, new Set())).toBe(true);
        expect(await jeNadimakSlobodanZaBota(tx, obrisanNadimak, new Set())).toBe(true);
      });
    } finally {
      await baza.delete(igraci).where(eq(igraci.id, gostId));
      await baza.delete(igraci).where(eq(igraci.id, obrisanId));
    }
  });
});

describe('POST /racuni/prijava', () => {
  it('uspješna prijava vraća sesijski token', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N006llyi'}),
    });
    const registrirani = (await registracija.json()) as { igracId: string };
    const [prijePrijave] = await baza.select({ registriranAt: igraci.registriranAt }).from(igraci).where(eq(igraci.id, registrirani.igracId));

    const odgovor = await fetch(`${adresa}/api/racuni/prijava`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true}),
    });
    expect(odgovor.status).toBe(200);
    const tijelo = (await odgovor.json()) as { ok: boolean; sesijskiToken: string };
    expect(tijelo.ok).toBe(true);
    const [nakonPrijave] = await baza.select({ registriranAt: igraci.registriranAt }).from(igraci).where(eq(igraci.id, registrirani.igracId));
    expect(nakonPrijave?.registriranAt?.toISOString()).toBe(prijePrijave?.registriranAt?.toISOString());
  });

  it('kriva lozinka vraća generičku 401 poruku', async () => {
    await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N008ht7j'}),
    });

    const odgovor = await fetch(`${adresa}/api/racuni/prijava`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: 'kriva-lozinka', potvrdaDob16: true, prihvacamUvjete: true}),
    });
    expect(odgovor.status).toBe(401);
  });

  it('reset lozinke između provjere i locka sprječava izdavanje nove sesije', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: EMAIL,
        lozinka: LOZINKA,
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak: 'C06PrRace',
      }),
    });
    const racun = (await registracija.json()) as { igracId: string };
    const vrata = stvoriKontrolnaVrata();
    let prijavaStigla!: () => void;
    const stigla = new Promise<void>((resolve) => {
      prijavaStigla = resolve;
    });
    nakonProvjereLozinkePrijave = async () => {
      prijavaStigla();
      await vrata.spremnost;
    };

    const prijava = fetch(`${adresa}/api/racuni/prijava`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA }),
    });
    await stigla;
    const [verzija] = await baza
      .select({ resetLozinkeVerzija: igraci.resetLozinkeVerzija })
      .from(igraci)
      .where(eq(igraci.id, racun.igracId));
    const token = izdajTokenResetaLozinke(
      racun.igracId,
      verzija!.resetLozinkeVerzija,
    );
    const reset = await fetch(`${adresa}/api/racuni/resetiraj-lozinku`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        token,
        novaLozinka: 'nova-nakon-race-123',
      }),
    });
    expect(reset.status).toBe(200);
    vrata.otvori();

    expect((await prijava).status).toBe(401);
    expect(
      await baza.select().from(sesije).where(eq(sesije.igracId, racun.igracId)),
    ).toHaveLength(0);
  });

  it('nepostojeći račun vraća istu generičku 401 poruku (ne otkriva postojanje)', async () => {
    const odgovor = await fetch(`${adresa}/api/racuni/prijava`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'ne-postoji-nikad@example.com', lozinka: 'bilo-sto-123', potvrdaDob16: true, prihvacamUvjete: true}),
    });
    expect(odgovor.status).toBe(401);
  });
});

describe('guest identitet odvaja javni ID od pristupnog tokena', () => {
  it('poznavanje javnog igracId-a ne daje HTTP, Socket.IO ni registracijske ovlasti', async () => {
    const gost = (await (await fetch(`${adresa}/api/racuni/gost-sesija`, { method: 'POST' })).json()) as {
      igracId: string;
      token: string;
    };
    const email = `guest-id-${Date.now()}@example.com`;
    try {
      const profil = await fetch(`${adresa}/api/profil`, {
        headers: { authorization: `Bearer ${gost.igracId}` },
      });
      expect(profil.status).toBe(401);

      await expect(
        new Promise((resolve, reject) => {
          const socket = ioClient(adresa, { auth: { token: gost.igracId }, forceNew: true, reconnection: false });
          socket.on('connect', () => reject(new Error('javni igracId ne smije otvoriti socket')));
          socket.on('connect_error', (greska) => {
            socket.disconnect();
            resolve(greska);
          });
        }),
      ).resolves.toBeDefined();

      const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${gost.igracId}` },
        body: JSON.stringify({
          gostToken: gost.igracId,
          email,
          lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true,
          nadimak: 'JavniIdTest',
        }),
      });
      expect(registracija.status).toBe(200);
      const [redak] = await baza.select({ vrsta: igraci.vrsta }).from(igraci).where(eq(igraci.id, gost.igracId));
      expect(redak?.vrsta).toBe('gost');
    } finally {
      await baza.delete(igraci).where(eq(igraci.email, email));
      await baza.delete(igraci).where(eq(igraci.id, gost.igracId));
    }
  });
});

describe('POST /racuni/odjava', () => {
  it('opoziva samo trenutačnu sesiju i ponovljena odjava ostaje uspješna', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N0113b9e'}),
    });
    const { sesijskiToken } = (await registracija.json()) as { sesijskiToken: string };
    const zaglavlja = { authorization: `Bearer ${sesijskiToken}` };

    expect((await fetch(`${adresa}/api/profil`, { headers: zaglavlja })).status).toBe(200);

    const odjava = await fetch(`${adresa}/api/racuni/odjava`, { method: 'POST', headers: zaglavlja });
    expect(odjava.status).toBe(200);
    expect(odjava.headers.get('set-cookie')).toBeNull();
    expect((await fetch(`${adresa}/api/profil`, { headers: zaglavlja })).status).toBe(401);

    const ponovljena = await fetch(`${adresa}/api/racuni/odjava`, { method: 'POST', headers: zaglavlja });
    expect(ponovljena.status).toBe(200);
  });

  it('odjava jedne prijave ne opoziva drugu prijavu istog računa', async () => {
    await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N01224od'}),
    });
    const prijava = async () => {
      const odgovor = await fetch(`${adresa}/api/racuni/prijava`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true}),
      });
      return ((await odgovor.json()) as { sesijskiToken: string }).sesijskiToken;
    };
    const prviToken = await prijava();
    const drugiToken = await prijava();

    await fetch(`${adresa}/api/racuni/odjava`, {
      method: 'POST',
      headers: { authorization: `Bearer ${prviToken}` },
    });
    expect(
      (await fetch(`${adresa}/api/profil`, { headers: { authorization: `Bearer ${prviToken}` } })).status,
    ).toBe(401);
    expect(
      (await fetch(`${adresa}/api/profil`, { headers: { authorization: `Bearer ${drugiToken}` } })).status,
    ).toBe(200);
  });

  it('cleanup zastarjele sesije ne briše noviji cookie druge sesije', async () => {
    await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: EMAIL,
        lozinka: LOZINKA,
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak: 'N019Cln',
      }),
    });
    const prijava = async () => {
      const odgovor = await fetch(`${adresa}/api/racuni/prijava`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA }),
      });
      return ((await odgovor.json()) as { sesijskiToken: string }).sesijskiToken;
    };
    const zastarjeli = await prijava();
    const noviji = await prijava();

    const cleanup = await fetch(`${adresa}/api/racuni/sesija/opozovi-zastarjelu`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${zastarjeli}`,
        cookie: `kaladont_sesija=${noviji}`,
      },
    });

    expect(cleanup.status).toBe(200);
    expect(cleanup.headers.get('set-cookie')).toBeNull();
    expect(
      (await fetch(`${adresa}/api/profil`, {
        headers: { authorization: `Bearer ${zastarjeli}` },
      })).status,
    ).toBe(401);
    expect(
      (await fetch(`${adresa}/api/profil`, {
        headers: { authorization: `Bearer ${noviji}` },
      })).status,
    ).toBe(200);
  });

  it('odjava briše kolačić samo kad pripada opozvanoj sesiji', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: EMAIL,
        lozinka: LOZINKA,
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak: 'N0OdjavaK',
      }),
    });
    const { sesijskiToken } = (await registracija.json()) as { sesijskiToken: string };
    const prijava = async () => {
      const odgovor = await fetch(`${adresa}/api/racuni/prijava`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA }),
      });
      return ((await odgovor.json()) as { sesijskiToken: string }).sesijskiToken;
    };
    const stariji = await prijava();
    const noviji = await prijava();

    const ista = await fetch(`${adresa}/api/racuni/odjava`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${sesijskiToken}`,
        cookie: `kaladont_sesija=${sesijskiToken}`,
      },
    });
    expect(ista.status).toBe(200);
    expect(
      (ista.headers.getSetCookie?.() ?? []).some(
        (red) => red.startsWith('kaladont_sesija=') && /(?:^|;\s*)Max-Age=0(?:;|$)/i.test(red),
      ),
    ).toBe(true);

    const drugacija = await fetch(`${adresa}/api/racuni/odjava`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${stariji}`,
        cookie: `kaladont_sesija=${noviji}`,
      },
    });
    expect(drugacija.status).toBe(200);
    expect(drugacija.headers.get('set-cookie')).toBeNull();
    expect(
      (await fetch(`${adresa}/api/profil`, {
        headers: { authorization: `Bearer ${stariji}` },
      })).status,
    ).toBe(401);
    expect(
      (await fetch(`${adresa}/api/profil`, {
        headers: { authorization: `Bearer ${noviji}` },
      })).status,
    ).toBe(200);
  });
});

describe('postavke i životni ciklus računa', () => {
  it('mijenja lokalnu lozinku i čuva samo trenutnu sesiju', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: EMAIL,
        lozinka: LOZINKA,
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak: 'C06Lozinka',
      }),
    });
    const racun = (await registracija.json()) as {
      igracId: string;
      sesijskiToken: string;
    };
    const prijava = await fetch(`${adresa}/api/racuni/prijava`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA }),
    });
    const druga = (await prijava.json()) as { sesijskiToken: string };
    const [verzijaPrije] = await baza
      .select({ verzija: igraci.resetLozinkeVerzija })
      .from(igraci)
      .where(eq(igraci.id, racun.igracId));

    const profil = await fetch(`${adresa}/api/profil`, {
      headers: { authorization: `Bearer ${racun.sesijskiToken}` },
    });
    expect(await profil.json()).toMatchObject({
      autentikacija: {
        imaLozinku: true,
        googlePovezan: false,
        nedavnaGoogleProvjera: false,
      },
    });

    const pogresna = await fetch(`${adresa}/api/profil/lozinka`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${racun.sesijskiToken}`,
      },
      body: JSON.stringify({
        trenutnaLozinka: 'pogresna-lozinka',
        novaLozinka: 'nova-lozinka123',
      }),
    });
    expect(pogresna.status).toBe(401);

    const promjena = await fetch(`${adresa}/api/profil/lozinka`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${racun.sesijskiToken}`,
      },
      body: JSON.stringify({
        trenutnaLozinka: LOZINKA,
        novaLozinka: 'nova-lozinka123',
      }),
    });
    expect(promjena.status).toBe(200);
    expect((await promjena.json()).imaLozinku).toBe(true);
    expect(
      (await fetch(`${adresa}/api/profil`, {
        headers: { authorization: `Bearer ${racun.sesijskiToken}` },
      })).status,
    ).toBe(200);
    expect(
      (await fetch(`${adresa}/api/profil`, {
        headers: { authorization: `Bearer ${druga.sesijskiToken}` },
      })).status,
    ).toBe(401);

    const [verzijaNakon] = await baza
      .select({ verzija: igraci.resetLozinkeVerzija })
      .from(igraci)
      .where(eq(igraci.id, racun.igracId));
    expect(verzijaNakon?.verzija).toBe((verzijaPrije?.verzija ?? 0) + 1);
  });

  it('promjena lozinke poništava već izdani token promjene emaila', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: EMAIL,
        lozinka: LOZINKA,
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak: 'C06EmailTok',
      }),
    });
    const racun = (await registracija.json()) as {
      igracId: string;
      sesijskiToken: string;
    };
    await baza
      .update(igraci)
      .set({
        emailPotvrdjen: true,
        emailPotvrdaZatrazenAt: null,
        emailPotvrdaPoslanaAt: null,
      })
      .where(eq(igraci.id, racun.igracId));
    const noviEmail = `promjena-token-${randomUUID().slice(0, 8)}@example.com`;
    const promjenaEmaila = await fetch(`${adresa}/api/profil/email`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${racun.sesijskiToken}`,
      },
      body: JSON.stringify({ noviEmail, lozinka: LOZINKA }),
    });
    expect(promjenaEmaila.status).toBe(200);
    const token = izdajTokenPotvrdeEmaila(racun.igracId, noviEmail);

    const promjenaLozinke = await fetch(`${adresa}/api/profil/lozinka`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${racun.sesijskiToken}`,
      },
      body: JSON.stringify({
        trenutnaLozinka: LOZINKA,
        novaLozinka: 'nova-lozinka-email123',
      }),
    });
    expect(promjenaLozinke.status).toBe(200);

    const potvrda = await fetch(`${adresa}/api/racuni/potvrdi-email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    expect(potvrda.status).toBe(400);
    const [igrac] = await baza
      .select({
        email: igraci.email,
        emailNaCekanju: igraci.emailNaCekanju,
        emailPotvrdaZatrazenAt: igraci.emailPotvrdaZatrazenAt,
        resetLozinkeVerzija: igraci.resetLozinkeVerzija,
      })
      .from(igraci)
      .where(eq(igraci.id, racun.igracId));
    expect(igrac).toMatchObject({
      email: EMAIL,
      emailNaCekanju: null,
      emailPotvrdaZatrazenAt: expect.any(Date),
      resetLozinkeVerzija: 1,
    });
  });

  it('neuspjelo slanje vraća prethodno stanje emaila', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: EMAIL,
        lozinka: LOZINKA,
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak: 'C06EmailFail',
      }),
    });
    const racun = (await registracija.json()) as { igracId: string; sesijskiToken: string };
    await baza
      .update(igraci)
      .set({
        emailPotvrdjen: true,
        emailPotvrdaZatrazenAt: null,
        emailPotvrdaPoslanaAt: null,
      })
      .where(eq(igraci.id, racun.igracId));
    postaviTestniEmailUmasnik({
      prijeZapisa: async () => {
        throw new Error('Namjerni pad promjene emaila.');
      },
    });
    try {
      const promjena = await fetch(`${adresa}/api/profil/email`, {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${racun.sesijskiToken}`,
        },
        body: JSON.stringify({
          noviEmail: `email-fail-${randomUUID().slice(0, 8)}@example.com`,
          lozinka: LOZINKA,
        }),
      });
      expect(promjena.status).toBe(503);
      expect(await promjena.json()).toMatchObject({ kod: 'EMAIL_NIJE_POSLAN' });
      const [igrac] = await baza
        .select({
          email: igraci.email,
          emailNaCekanju: igraci.emailNaCekanju,
          emailPotvrdaZatrazenAt: igraci.emailPotvrdaZatrazenAt,
          emailPotvrdaPoslanaAt: igraci.emailPotvrdaPoslanaAt,
        })
        .from(igraci)
        .where(eq(igraci.id, racun.igracId));
      expect(igrac).toMatchObject({
        email: EMAIL,
        emailNaCekanju: null,
        emailPotvrdaZatrazenAt: null,
        emailPotvrdaPoslanaAt: null,
      });
    } finally {
      ocistiTestniEmailUmasnik();
    }
  });

  it('reset lozinke poništava već izdani token promjene emaila', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: EMAIL,
        lozinka: LOZINKA,
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak: 'C06ResetTok',
      }),
    });
    const racun = (await registracija.json()) as { igracId: string; sesijskiToken: string };
    await baza
      .update(igraci)
      .set({ emailPotvrdaPoslanaAt: null })
      .where(eq(igraci.id, racun.igracId));
    const noviEmail = `reset-token-${randomUUID().slice(0, 8)}@example.com`;
    const promjenaEmaila = await fetch(`${adresa}/api/profil/email`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${racun.sesijskiToken}`,
      },
      body: JSON.stringify({ noviEmail, lozinka: LOZINKA }),
    });
    expect(promjenaEmaila.status).toBe(200);

    const resetToken = izdajTokenResetaLozinke(racun.igracId, 0);
    const emailToken = izdajTokenPotvrdeEmaila(racun.igracId, noviEmail);
    const reset = await fetch(`${adresa}/api/racuni/resetiraj-lozinku`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        token: resetToken,
        novaLozinka: 'reset-email-lozinka123',
      }),
    });
    expect(reset.status).toBe(200);
    const prijava = await fetch(`${adresa}/api/racuni/prijava`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: noviEmail,
        lozinka: 'reset-email-lozinka123',
      }),
    });
    const ponovnaSesija = (await prijava.json()) as { sesijskiToken: string };
    const ponovnoSlanje = await fetch(
      `${adresa}/api/racuni/ponovno-poslati-potvrdu`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${ponovnaSesija.sesijskiToken}`,
        },
      },
    );
    expect(ponovnoSlanje.status).toBe(200);
    const potvrda = await fetch(`${adresa}/api/racuni/potvrdi-email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: emailToken }),
    });
    expect(potvrda.status).toBe(400);
    const [igrac] = await baza
      .select({
        email: igraci.email,
        emailNaCekanju: igraci.emailNaCekanju,
        emailPotvrdaZatrazenAt: igraci.emailPotvrdaZatrazenAt,
        resetLozinkeVerzija: igraci.resetLozinkeVerzija,
      })
      .from(igraci)
      .where(eq(igraci.id, racun.igracId));
    expect(igrac).toMatchObject({
      email: noviEmail,
      emailNaCekanju: null,
      emailPotvrdaZatrazenAt: expect.any(Date),
      resetLozinkeVerzija: 1,
    });
  });

  it('Google-only račun dodaje lozinku, mijenja email i briše auth zapis atomarno', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: EMAIL,
        lozinka: LOZINKA,
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak: 'C06Google',
      }),
    });

    const racun = (await registracija.json()) as {
      igracId: string;
      sesijskiToken: string;
    };
    try {
      await baza
        .update(igraci)
        .set({
          lozinkaHash: null,
          emailPotvrdjen: true,
          emailPotvrdaPoslanaAt: null,
        })
        .where(eq(igraci.id, racun.igracId));
      const subject = `c06-${randomUUID()}`;
      await poveziProviderIdentitet(racun.igracId, 'google', subject);
      const sesija = await dohvatiSesiju(racun.sesijskiToken);
      if (!sesija) throw new Error('Nedostaje testna sesija.');
      await baza
        .update(sesije)
        .set({ googleReauthAt: new Date(Date.now() - 11 * 60_000) })
        .where(eq(sesije.id, sesija.id));

      const zastarjelaReauth = await fetch(`${adresa}/api/profil/lozinka`, {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${racun.sesijskiToken}`,
        },
        body: JSON.stringify({ novaLozinka: 'nova-google-lozinka' }),
      });
      expect(zastarjelaReauth.status).toBe(401);
      expect(await zastarjelaReauth.json()).toMatchObject({
        kod: 'POTREBNA_GOOGLE_REAUTENTIKACIJA',
      });

      await baza
        .update(sesije)
        .set({ googleReauthAt: new Date() })
        .where(eq(sesije.id, sesija.id));
      const dodatakLozinke = await fetch(`${adresa}/api/profil/lozinka`, {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${racun.sesijskiToken}`,
        },
        body: JSON.stringify({ novaLozinka: 'nova-google-lozinka' }),
      });
      expect(dodatakLozinke.status).toBe(200);

      const noviEmail = `promjena-${randomUUID().slice(0, 8)}@example.com`;
      const promjenaEmaila = await fetch(`${adresa}/api/profil/email`, {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${racun.sesijskiToken}`,
        },
        body: JSON.stringify({ noviEmail }),
      });
      expect(promjenaEmaila.status).toBe(200);
      const ponovniEmail = await fetch(`${adresa}/api/profil/email`, {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${racun.sesijskiToken}`,
        },
        body: JSON.stringify({
          noviEmail: `drugi-${randomUUID().slice(0, 8)}@example.com`,
        }),
      });
      expect(ponovniEmail.status).toBe(429);
      expect(await ponovniEmail.json()).toMatchObject({ kod: 'EMAIL_COOLDOWN' });
      const [prijeBrisanja] = await baza
        .select({
          lozinkaHash: igraci.lozinkaHash,
          emailNaCekanju: igraci.emailNaCekanju,
          verzija: igraci.resetLozinkeVerzija,
        })
        .from(igraci)
        .where(eq(igraci.id, racun.igracId));
      expect(prijeBrisanja?.lozinkaHash).toBeTruthy();
      expect(prijeBrisanja?.emailNaCekanju).toBe(noviEmail);
      const resetToken = izdajTokenResetaLozinke(
        racun.igracId,
        prijeBrisanja!.verzija,
      );

      const brisanje = await fetch(`${adresa}/api/profil/racun`, {
        method: 'DELETE',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${racun.sesijskiToken}`,
        },
        body: JSON.stringify({ potvrdi: true }),
      });
      expect(brisanje.status).toBe(200);
      expect(brisanje.headers.get('set-cookie')).toBeNull();
      expect(
        await baza
          .select()
          .from(autentikacijskiIdentiteti)
          .where(eq(autentikacijskiIdentiteti.igracId, racun.igracId)),
      ).toHaveLength(0);
      expect(
        await baza.select().from(sesije).where(eq(sesije.igracId, racun.igracId)),
      ).toHaveLength(0);
      const [obrisan] = await baza
        .select()
        .from(igraci)
        .where(eq(igraci.id, racun.igracId));
      expect(obrisan).toMatchObject({
        obrisanAt: expect.any(Date),
        email: null,
        emailNaCekanju: null,
        lozinkaHash: null,
        avatarConfig: null,
        potvrdaDob16: false,
        uvjetiVerzija: null,
      });
      expect(
        (await fetch(`${adresa}/api/profil`, {
          headers: { authorization: `Bearer ${racun.sesijskiToken}` },
        })).status,
      ).toBe(401);
      expect(
        (await fetch(`${adresa}/api/racuni/resetiraj-lozinku`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            token: resetToken,
            novaLozinka: 'reaktivacija-nije-dopustena',
          }),
        })).status,
      ).toBe(400);
    } finally {
      await baza.delete(igraci).where(eq(igraci.id, racun.igracId));
    }
  });

  it('odbija promjenu na email s aktivnom registracijom na čekanju', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: EMAIL,
        lozinka: LOZINKA,
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak: 'EmailKonf',
      }),
    });
    const racun = (await registracija.json()) as {
      igracId: string;
      sesijskiToken: string;
    };
    expect(registracija.status).toBe(200);
    const sesija = await izdajSesiju(racun.igracId);
    const [prijePromjene] = await baza
      .select({
        emailPotvrdaPoslanaAt: igraci.emailPotvrdaPoslanaAt,
      })
      .from(igraci)
      .where(eq(igraci.id, racun.igracId));
    const zauzetEmail = `pending-${randomUUID().slice(0, 8)}@example.com`;
    const [pending] = await baza
      .insert(registracijeNaCekanju)
      .values({
        tokenHash: randomUUID(),
        preglednikHash: randomUUID(),
        metoda: 'email',
        email: zauzetEmail,
        lozinkaHash: 'testni-hash',
        inicijalnaSesijaVrsta: 'registriran',
        inicijalnaSesijaId: sesija.sesijaId,
        inicijalniIgracId: racun.igracId,
        istice: new Date(Date.now() + 60_000),
      })
      .returning({ id: registracijeNaCekanju.id });
    try {
      const promjena = await fetch(`${adresa}/api/profil/email`, {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${sesija.token}`,
        },
        body: JSON.stringify({ noviEmail: zauzetEmail, lozinka: LOZINKA }),
      });
      expect(promjena.status).toBe(409);
      const [igrac] = await baza
        .select({
          emailNaCekanju: igraci.emailNaCekanju,
          emailPotvrdaPoslanaAt: igraci.emailPotvrdaPoslanaAt,
        })
        .from(igraci)
        .where(eq(igraci.id, racun.igracId));
      expect(igrac).toMatchObject({
        emailNaCekanju: null,
        emailPotvrdaPoslanaAt: prijePromjene?.emailPotvrdaPoslanaAt,
      });
    } finally {
      await baza
        .delete(registracijeNaCekanju)
        .where(eq(registracijeNaCekanju.id, pending!.id));
    }
  });
});

describe('potvrda emaila i reset lozinke', () => {
  it('potvrđuje email POST zahtjevom i vraća preusmjeravanje za stari link', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N014p4in'}),
    });
    const { igracId } = (await registracija.json()) as { igracId: string };
    const token = izdajTokenPotvrdeEmaila(igracId, EMAIL);

    const stariLink = await fetch(`${adresa}/racuni/potvrdi-email?token=${token}`, {
      redirect: 'manual',
    });
    expect(stariLink.status).toBe(302);
    expect(stariLink.headers.get('location')).toContain('/potvrda-emaila?token=');

    const potvrda = await fetch(`${adresa}/api/racuni/potvrdi-email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    expect(potvrda.status).toBe(200);
    const [igrac] = await baza
      .select({ emailPotvrdjen: igraci.emailPotvrdjen })
      .from(igraci)
      .where(eq(igraci.id, igracId));
    expect(igrac?.emailPotvrdjen).toBe(true);
  });

  it('nepotvrđenom računu resend potvrde vraća cooldown bez dupliciranja registracije', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N015p0wi'}),
    });
    const { sesijskiToken } = (await registracija.json()) as { sesijskiToken: string };
    const resend = await fetch(`${adresa}/api/racuni/ponovno-poslati-potvrdu`, {
      method: 'POST',
      headers: { authorization: `Bearer ${sesijskiToken}` },
    });
    expect(resend.status).toBe(429);
    const retci = await baza.select({ id: igraci.id }).from(igraci).where(eq(igraci.email, EMAIL));
    expect(retci).toHaveLength(1);
  });

  it('paralelni resend potvrde rezervira cooldown prije slanja', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: EMAIL,
        lozinka: LOZINKA,
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak: 'C06Resend',
      }),
    });
    const racun = (await registracija.json()) as { sesijskiToken: string };
    await baza
      .update(igraci)
      .set({ emailPotvrdaPoslanaAt: new Date(Date.now() - 10 * 60_000) })
      .where(eq(igraci.email, EMAIL));

    const zahtjev = () => fetch(
      `${adresa}/api/racuni/ponovno-poslati-potvrdu`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${racun.sesijskiToken}`,
        },
      },
    );
    const odgovori = await Promise.all([zahtjev(), zahtjev()]);
    expect(odgovori.map((odgovor) => odgovor.status).sort()).toEqual([200, 429]);
  });

  it('resetira lozinku valjanim tokenom, opoziva stare sesije i dopušta novu prijavu', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N0164p5w'}),
    });
    const { igracId, sesijskiToken } = (await registracija.json()) as {
      igracId: string;
      sesijskiToken: string;
    };
    const drugaPrijava = await fetch(`${adresa}/api/racuni/prijava`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true}),
    });
    const { sesijskiToken: drugiToken } = (await drugaPrijava.json()) as { sesijskiToken: string };
    const [redak] = await baza
      .select({ resetLozinkeVerzija: igraci.resetLozinkeVerzija })
      .from(igraci)
      .where(eq(igraci.id, igracId));
    const token = izdajTokenResetaLozinke(igracId, redak!.resetLozinkeVerzija);

    const reset = await fetch(`${adresa}/api/racuni/resetiraj-lozinku`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, novaLozinka: 'nova-lozinka123' }),
    });
    expect(reset.status).toBe(200);

    expect(await baza.select().from(sesije).where(eq(sesije.igracId, igracId))).toHaveLength(0);
    expect((await fetch(`${adresa}/api/profil`, { headers: { authorization: `Bearer ${sesijskiToken}` } })).status).toBe(401);
    expect((await fetch(`${adresa}/api/profil`, { headers: { authorization: `Bearer ${drugiToken}` } })).status).toBe(401);

    const ponovniReset = await fetch(`${adresa}/api/racuni/resetiraj-lozinku`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, novaLozinka: 'jos-jedna-lozinka' }),
    });
    expect(ponovniReset.status).toBe(400);

    const prijava = await fetch(`${adresa}/api/racuni/prijava`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: 'nova-lozinka123', potvrdaDob16: true, prihvacamUvjete: true}),
    });
    expect(prijava.status).toBe(200);
  });

  it('isti reset token uspije samo jednom i kod istodobnih zahtjeva', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N019coy7'}),
    });
    const { igracId } = (await registracija.json()) as { igracId: string };
    const [redak] = await baza
      .select({ resetLozinkeVerzija: igraci.resetLozinkeVerzija })
      .from(igraci)
      .where(eq(igraci.id, igracId));
    const token = izdajTokenResetaLozinke(igracId, redak!.resetLozinkeVerzija);

    const [prvi, drugi] = await Promise.all([
      fetch(`${adresa}/api/racuni/resetiraj-lozinku`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, novaLozinka: 'nova-lozinka-a' }),
      }),
      fetch(`${adresa}/api/racuni/resetiraj-lozinku`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, novaLozinka: 'nova-lozinka-b' }),
      }),
    ]);
    const statusi = [prvi.status, drugi.status].sort();
    expect(statusi).toEqual([200, 400]);

    const [nakon] = await baza
      .select({ resetLozinkeVerzija: igraci.resetLozinkeVerzija })
      .from(igraci)
      .where(eq(igraci.id, igracId));
    expect(nakon?.resetLozinkeVerzija).toBe(redak!.resetLozinkeVerzija + 1);

    const prijavaA = await fetch(`${adresa}/api/racuni/prijava`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: 'nova-lozinka-a', potvrdaDob16: true, prihvacamUvjete: true}),
    });
    const prijavaB = await fetch(`${adresa}/api/racuni/prijava`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: 'nova-lozinka-b', potvrdaDob16: true, prihvacamUvjete: true}),
    });
    const uspjesnePrijave = [prijavaA.status, prijavaB.status].filter((s) => s === 200);
    expect(uspjesnePrijave).toHaveLength(1);
  });

  it('reset lozinke prekida aktivni Socket.IO i zabranjuje reconnect starim tokenom', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N022j6d2'}),
    });
    const { igracId, sesijskiToken } = (await registracija.json()) as {
      igracId: string;
      sesijskiToken: string;
    };
    const socket = await new Promise<ReturnType<typeof ioClient>>((resolve, reject) => {
      const s = ioClient(adresa, { auth: { token: sesijskiToken }, forceNew: true, reconnection: false });
      s.on('connect', () => resolve(s));
      s.on('connect_error', reject);
    });
    const odspojen = new Promise<void>((resolve) => socket.once('disconnect', () => resolve()));
    const [redak] = await baza
      .select({ resetLozinkeVerzija: igraci.resetLozinkeVerzija })
      .from(igraci)
      .where(eq(igraci.id, igracId));
    const token = izdajTokenResetaLozinke(igracId, redak!.resetLozinkeVerzija);

    const reset = await fetch(`${adresa}/api/racuni/resetiraj-lozinku`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, novaLozinka: 'nova-lozinka123' }),
    });
    expect(reset.status).toBe(200);
    await odspojen;

    await expect(
      new Promise((resolve, reject) => {
        const ponovnaVeza = ioClient(adresa, {
          auth: { token: sesijskiToken },
          forceNew: true,
          reconnection: false,
        });
        ponovnaVeza.on('connect', () => reject(new Error('stara sesija se ne smije spojiti nakon reseta')));
        ponovnaVeza.on('connect_error', (greska) => {
          ponovnaVeza.disconnect();
          resolve(greska);
        });
      }),
    ).resolves.toBeDefined();
  });
});

describe('HTTP auth ne dopušta impersonaciju registriranog/admin računa golim UUID-om', () => {
  it('odbija goli UUID registriranog računa za protected HTTP rute', async () => {
    const email = `http-impersonation-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
    try {
      const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'HttpImposter' }),
      });
      expect(registracija.status).toBe(200);
      const { igracId } = (await registracija.json()) as { igracId: string };

      const profil = await fetch(`${adresa}/api/profil`, {
        method: 'GET',
        headers: { authorization: `Bearer ${igracId}` },
      });
      expect(profil.status).toBe(401);

      const prijave = await fetch(`${adresa}/api/admin/prijave`, {
        method: 'GET',
        headers: { authorization: `Bearer ${igracId}` },
      });
      expect(prijave.status).toBe(401);
    } finally {
      await baza.delete(igraci).where(eq(igraci.email, email));
    }
  });

  it('odbija goli UUID admin računa za admin HTTP rute', async () => {
    const email = `http-admin-impersonation-${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
    try {
      const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'HttpAdmin' }),
      });
      expect(registracija.status).toBe(200);
      const { igracId, sesijskiToken } = (await registracija.json()) as {
        igracId: string;
        sesijskiToken: string;
      };
      await baza.update(igraci).set({ vrsta: 'admin' }).where(eq(igraci.id, igracId));

      const odgovor = await fetch(`${adresa}/api/admin/prijave`, {
        method: 'GET',
        headers: { authorization: `Bearer ${igracId}` },
      });
      expect(odgovor.status).toBe(401);

      const odgovorSesijom = await fetch(`${adresa}/api/admin/prijave`, {
        method: 'GET',
        headers: { authorization: `Bearer ${sesijskiToken}` },
      });
      expect(odgovorSesijom.status).toBe(200);
    } finally {
      await baza.delete(igraci).where(eq(igraci.email, email));
    }
  });
});

describe('Socket.IO auth sa sesijskim tokenom', () => {
  it('prihvaća valjan sesijski token nakon prijave', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N023zi52'}),
    });
    const { sesijskiToken } = (await registracija.json()) as { sesijskiToken: string };

    const socket = await new Promise<ReturnType<typeof ioClient>>((resolve, reject) => {
      const s = ioClient(adresa, { auth: { token: sesijskiToken }, forceNew: true });
      s.on('connect', () => resolve(s));
      s.on('connect_error', reject);
    });
    expect(socket.connected).toBe(true);
    socket.disconnect();
  });

  it('logout prekida socket sesije i opozvani token se ne može ponovno spojiti', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N0245yq3'}),
    });
    const { sesijskiToken } = (await registracija.json()) as { sesijskiToken: string };
    const socket = await new Promise<ReturnType<typeof ioClient>>((resolve, reject) => {
      const s = ioClient(adresa, { auth: { token: sesijskiToken }, forceNew: true, reconnection: false });
      s.on('connect', () => resolve(s));
      s.on('connect_error', reject);
    });
    const odspojen = new Promise<void>((resolve) => socket.once('disconnect', () => resolve()));

    const odjava = await fetch(`${adresa}/api/racuni/odjava`, {
      method: 'POST',
      headers: { authorization: `Bearer ${sesijskiToken}` },
    });
    expect(odjava.status).toBe(200);
    await odspojen;

    await expect(
      new Promise((resolve, reject) => {
        const ponovnaVeza = ioClient(adresa, {
          auth: { token: sesijskiToken },
          forceNew: true,
          reconnection: false,
        });
        ponovnaVeza.on('connect', () => reject(new Error('opozvani token se ne smije spojiti')));
        ponovnaVeza.on('connect_error', (greska) => {
          ponovnaVeza.disconnect();
          resolve(greska);
        });
      }),
    ).resolves.toBeDefined();
  });

  it('odbija goli UUID kao pokušaj impersonacije registriranog računa', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, lozinka: LOZINKA, potvrdaDob16: true, prihvacamUvjete: true, nadimak: 'N025g58s'}),
    });
    const { igracId } = (await registracija.json()) as { igracId: string };

    await expect(
      new Promise((resolve, reject) => {
        const s = ioClient(adresa, { auth: { token: igracId }, forceNew: true });
        s.on('connect', () => reject(new Error('nije trebalo uspjeti - impersonacija!')));
        s.on('connect_error', (greska) => resolve(greska));
      }),
    ).resolves.toBeDefined();
  });
});

describe('odjava od obavijesti o izdanju', () => {
  it('POST prima one-click obrazac i gasi obavijesti, GET vodi na stranicu', async () => {
    const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: EMAIL,
        lozinka: LOZINKA,
        potvrdaDob16: true,
        prihvacamUvjete: true,
        nadimak: 'N026odjava',
      }),
    });
    const { igracId, sesijskiToken } = (await registracija.json()) as {
      igracId: string;
      sesijskiToken: string;
    };
    const ukljuci = await fetch(`${adresa}/api/profil/obavijesti-izdanja`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${sesijskiToken}`,
      },
      body: JSON.stringify({ ukljuceno: true }),
    });
    expect(ukljuci.status).toBe(200);

    const token = izdajTokenOdjaveIzdanja(igracId);
    const odjava = await fetch(
      `${adresa}/api/racuni/odjava-izdanja?token=${encodeURIComponent(token)}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: 'List-Unsubscribe=One-Click',
      },
    );
    expect(odjava.status).toBe(200);

    const postavka = await fetch(`${adresa}/api/profil/obavijesti-izdanja`, {
      headers: { authorization: `Bearer ${sesijskiToken}` },
    });
    expect(await postavka.json()).toEqual({ ok: true, ukljuceno: false });

    const preglednik = await fetch(
      `${adresa}/api/racuni/odjava-izdanja?token=${encodeURIComponent(token)}`,
      { redirect: 'manual' },
    );
    expect(preglednik.status).toBe(302);
    expect(preglednik.headers.get('location')).toBe(
      `/odjava-izdanja?token=${encodeURIComponent(token)}`,
    );

    const bezTokena = await fetch(`${adresa}/api/racuni/odjava-izdanja`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'List-Unsubscribe=One-Click',
    });
    expect(bezTokena.status).toBe(400);
  });
});
