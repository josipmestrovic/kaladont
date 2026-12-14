import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { izgradiPosluzitelj } from '../src/server.js';
import { baza } from '../src/baza/klijent.js';
import { dostignucaIgraca, igraci, napredakDostignucaIgraca, ocjeneRecenzija, povratneInformacije } from '../src/baza/shema.js';

let app: FastifyInstance;
let adresa: string;
const sufiks = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const email = `misljenje-${sufiks}@example.com`;
const emailAdmin = `misljenje-admin-${sufiks}@example.com`;
const lozinka = 'lozinka123';
let token: string;
let tokenAdmin: string;
let igracId: string;
const prethodniOnboarding = process.env.EMAIL_ONBOARDING_OMOGUCEN;

const ocjena = 4;

beforeAll(async () => {
  process.env.EMAIL_ONBOARDING_OMOGUCEN = 'false';
  ({ app } = await izgradiPosluzitelj());
  await app.listen({ port: 0, host: '127.0.0.1' });
  const podaci = app.server.address();
  const port = typeof podaci === 'object' && podaci ? podaci.port : 0;
  adresa = `http://127.0.0.1:${port}`;

  const registracija = await fetch(`${adresa}/api/racuni/registracija`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, lozinka, nadimak: `M${sufiks.slice(-8)}`, potvrdaDob16: true, prihvacamUvjete: true }),
  });
  if (!registracija.ok) {
    throw new Error(`Registracija ${registracija.status}: ${await registracija.text()}`);
  }
  ({ igracId, sesijskiToken: token } = await registracija.json() as { igracId: string; sesijskiToken: string });
  const registracijaAdmin = await fetch(`${adresa}/api/racuni/registracija`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: emailAdmin, lozinka, nadimak: `A${sufiks.slice(-8)}`, potvrdaDob16: true, prihvacamUvjete: true }),
  });
  const admin = await registracijaAdmin.json() as { igracId: string; sesijskiToken: string };
  tokenAdmin = admin.sesijskiToken;
  await baza.update(igraci).set({ vrsta: 'admin' }).where(eq(igraci.id, admin.igracId));
});

afterEach(async () => {
  await baza.delete(povratneInformacije).where(eq(povratneInformacije.igracId, igracId));
  await baza.delete(dostignucaIgraca).where(eq(dostignucaIgraca.igracId, igracId));
  await baza.delete(napredakDostignucaIgraca).where(eq(napredakDostignucaIgraca.igracId, igracId));
});

afterAll(async () => {
  await baza.delete(igraci).where(eq(igraci.email, email));
  await baza.delete(igraci).where(eq(igraci.email, emailAdmin));
  await app.close();
  if (prethodniOnboarding === undefined) delete process.env.EMAIL_ONBOARDING_OMOGUCEN;
  else process.env.EMAIL_ONBOARDING_OMOGUCEN = prethodniOnboarding;
});

function zaglavlja(tokenZahtjeva = token) {
  return { 'content-type': 'application/json', authorization: `Bearer ${tokenZahtjeva}` };
}

describe('povratne informacije', () => {
  it('odbija gosta bez registrirane prijave', async () => {
    const odgovor = await fetch(`${adresa}/api/povratne-informacije/stanje`);
    expect(odgovor.status).toBe(401);
  });

  it('odbija prekratku poruku bez ocjene', async () => {
    const odgovor = await fetch(`${adresa}/api/povratne-informacije`, {
      method: 'POST', headers: zaglavlja(), body: JSON.stringify({ poruka: 'Prekratko.' }),
    });
    expect(odgovor.status).toBe(400);
    expect((await odgovor.json() as { greska: string }).greska).toBe('Prekratka poruka.');
  });

  it('odbija nepotpunu ocjenu', async () => {
    const odgovor = await fetch(`${adresa}/api/povratne-informacije`, {
      method: 'POST', headers: zaglavlja(),
      body: JSON.stringify({ poruka: 'Poruka je dovoljno duga, ali ocjena je izvan raspona.', ocjena: 0 }),
    });
    expect(odgovor.status).toBe(400);
  });

  it('samu ocjenu sprema bez poruke i otključava Glas zajednice', async () => {
    const odgovor = await fetch(`${adresa}/api/povratne-informacije`, {
      method: 'POST', headers: zaglavlja(),
      body: JSON.stringify({ poruka: '', ocjena }),
    });
    expect(odgovor.status).toBe(200);
    const tijelo = await odgovor.json() as { ok: boolean; id: number; anketaIspunjena: boolean; brojPoslanih: number };
    expect(tijelo).toMatchObject({ ok: true, anketaIspunjena: true, brojPoslanih: 1 });
    const zvjezdice = await baza.select().from(ocjeneRecenzija).where(eq(ocjeneRecenzija.povratnaId, tijelo.id));
    expect(zvjezdice).toHaveLength(1);
    expect(zvjezdice[0]?.ocjena).toBe(ocjena);

    const javna = await fetch(`${adresa}/api/javna-ocjena`);
    expect(javna.status).toBe(200);
    const agregat = await javna.json() as { ok: boolean; brojOcjena: number; prosjek: number | null };
    expect(agregat.ok).toBe(true);
    expect(agregat.brojOcjena).toBeGreaterThanOrEqual(1);
    expect(agregat.prosjek).toBeGreaterThanOrEqual(1);
    expect(agregat.prosjek).toBeLessThanOrEqual(5);

    const stanje = await fetch(`${adresa}/api/povratne-informacije/stanje`, { headers: zaglavlja() });
    expect(await stanje.json()).toMatchObject({ anketaIspunjena: true, brojPoslanih: 1 });
    const [dostignuce] = await baza.select().from(dostignucaIgraca)
      .where(eq(dostignucaIgraca.igracId, igracId));
    expect(dostignuce).toMatchObject({ dostignuceId: 'glas_zajednice', razina: 1 });
  });

  it('nakon ocjene prihvaća samo tekst i odbija novu ocjenu', async () => {
    await fetch(`${adresa}/api/povratne-informacije`, {
      method: 'POST', headers: zaglavlja(),
      body: JSON.stringify({ poruka: '', ocjena }),
    });
    const bezTeksta = await fetch(`${adresa}/api/povratne-informacije`, {
      method: 'POST', headers: zaglavlja(),
      body: JSON.stringify({ poruka: '' }),
    });
    expect(bezTeksta.status).toBe(400);
    const tekstualna = await fetch(`${adresa}/api/povratne-informacije`, {
      method: 'POST', headers: zaglavlja(),
      body: JSON.stringify({ poruka: 'Druga povratna informacija je samo tekstualna i također je dovoljno duga.' }),
    });
    expect(tekstualna.status).toBe(200);
    const ponovljenaOcjena = await fetch(`${adresa}/api/povratne-informacije`, {
      method: 'POST', headers: zaglavlja(),
      body: JSON.stringify({ poruka: 'Treća poruka pokušava ponovno ocijeniti igru i ima dovoljno znakova.', ocjena }),
    });
    expect(ponovljenaOcjena.status).toBe(409);
  });

  it('tekst bez ocjene ne zatvara mogućnost ocjenjivanja', async () => {
    const odgovor = await fetch(`${adresa}/api/povratne-informacije`, {
      method: 'POST', headers: zaglavlja(),
      body: JSON.stringify({ poruka: 'Želim poslati samo tekstualnu povratnu informaciju bez ocjene igre.' }),
    });
    expect(odgovor.status).toBe(200);
    const stanje = await fetch(`${adresa}/api/povratne-informacije/stanje`, { headers: zaglavlja() });
    expect(await stanje.json()).toMatchObject({ anketaIspunjena: false, brojPoslanih: 1 });
    const ocjenjivanje = await fetch(`${adresa}/api/povratne-informacije`, {
      method: 'POST', headers: zaglavlja(),
      body: JSON.stringify({ poruka: '', ocjena }),
    });
    expect(ocjenjivanje.status).toBe(200);
    expect(await ocjenjivanje.json()).toMatchObject({ anketaIspunjena: true });
  });

  it('Glas zajednice doseže petu razinu nakon pet obrazaca', async () => {
    for (let redniBroj = 1; redniBroj <= 5; redniBroj += 1) {
      const odgovor = await fetch(`${adresa}/api/povratne-informacije`, {
        method: 'POST', headers: zaglavlja(),
        body: JSON.stringify({ poruka: `Povratna informacija broj ${redniBroj} ima dovoljno znakova za spremanje.` }),
      });
      expect(odgovor.status).toBe(200);
    }
    const [dostignuce] = await baza.select().from(dostignucaIgraca)
      .where(eq(dostignucaIgraca.igracId, igracId));
    expect(dostignuce).toMatchObject({ dostignuceId: 'glas_zajednice', razina: 5 });
  });

  it('admin vidi email i može arhivirati povratnu informaciju', async () => {
    const slanje = await fetch(`${adresa}/api/povratne-informacije`, {
      method: 'POST', headers: zaglavlja(),
      body: JSON.stringify({ poruka: 'Ova povratna informacija omogućuje provjeru administrativnog pregleda.' }),
    });
    const { id } = await slanje.json() as { id: number };
    const obican = await fetch(`${adresa}/api/admin/povratne-informacije`, { headers: zaglavlja() });
    expect(obican.status).toBe(403);
    const admin = await fetch(`${adresa}/api/admin/povratne-informacije`, { headers: zaglavlja(tokenAdmin) });
    const tijelo = await admin.json() as { povratneInformacije: { id: number; email: string }[] };
    expect(tijelo.povratneInformacije.find((redak) => redak.id === id)?.email).toBe(email);
    const status = await fetch(`${adresa}/api/admin/povratne-informacije/${id}/status`, {
      method: 'POST', headers: zaglavlja(tokenAdmin), body: JSON.stringify({ status: 'arhivirana' }),
    });
    expect(status.status).toBe(200);
  });
});
