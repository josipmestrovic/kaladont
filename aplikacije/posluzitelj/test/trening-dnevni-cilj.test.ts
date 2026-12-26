/**
 * Wave 2 PR 12: dnevni cilj treninga — 50 XP, poraz, gost, idempotencija.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { XP_DNEVNI_CILJ_TRENINGA } from 'zajednicko';
import { baza } from '../src/baza/klijent.js';
import { dnevniCiljeviTreninga, igraci } from '../src/baza/shema.js';
import { zabiljeziDnevniCiljTreninga } from '../src/trening/dnevni-cilj.js';
import { PRIHVAT_UVJETA_ZA_TEST } from './pomocnici/uvjeti.js';

const zaBrisanje: string[] = [];

afterAll(async () => {
  for (const id of zaBrisanje) {
    await baza.delete(dnevniCiljeviTreninga).where(eq(dnevniCiljeviTreninga.igracId, id));
    await baza.delete(igraci).where(eq(igraci.id, id));
  }
});

async function noviIgrac(vrsta: 'gost' | 'registriran'): Promise<string> {
  const id = randomUUID();
  zaBrisanje.push(id);
  await baza.insert(igraci).values({
    id,
    vrsta,
    nadimak: `Tr${id.slice(0, 6)}`,
    ...(vrsta === 'registriran'
      ? {
        email: `trening-dnevni-${id.slice(0, 8)}@example.com`,
        emailPotvrdjen: true,
        ...PRIHVAT_UVJETA_ZA_TEST,
      }
      : {}),
  });
  return id;
}

describe('Dnevni cilj treninga', () => {
  it('poraz registriranog daje 50 XP jednom', async () => {
    const igracId = await noviIgrac('registriran');
    const prvi = await zabiljeziDnevniCiljTreninga({
      igracId,
      treningId: randomUUID(),
      zavrsenoU: new Date(),
      razlogIspadanja: 'ne_znam',
    });
    expect(prvi?.upravoIspunjen).toBe(true);
    expect(prvi?.xpAwarded).toBe(XP_DNEVNI_CILJ_TRENINGA);
    const drugi = await zabiljeziDnevniCiljTreninga({
      igracId,
      treningId: randomUUID(),
      zavrsenoU: new Date(),
      razlogIspadanja: null,
    });
    expect(drugi?.upravoIspunjen).toBe(false);
    expect(drugi?.xpAwarded).toBe(0);
    const [igrac] = await baza.select({ xp: igraci.iskustvoUkupno }).from(igraci).where(eq(igraci.id, igracId));
    expect(igrac?.xp).toBe(XP_DNEVNI_CILJ_TRENINGA);
  });

  it('gost dobiva kvačicu bez XP; izlazak ne broji', async () => {
    const igracId = await noviIgrac('gost');
    const izlaz = await zabiljeziDnevniCiljTreninga({
      igracId,
      treningId: randomUUID(),
      zavrsenoU: new Date(),
      razlogIspadanja: 'prekid',
    });
    expect(izlaz?.ispunjen).toBe(false);
    const kraj = await zabiljeziDnevniCiljTreninga({
      igracId,
      treningId: randomUUID(),
      zavrsenoU: new Date(),
      razlogIspadanja: 'ne_znam',
    });
    expect(kraj?.ispunjen).toBe(true);
    expect(kraj?.xpAwarded).toBe(0);
    const [igrac] = await baza.select({ xp: igraci.iskustvoUkupno }).from(igraci).where(eq(igraci.id, igracId));
    expect(igrac?.xp).toBe(0);
  });
});
