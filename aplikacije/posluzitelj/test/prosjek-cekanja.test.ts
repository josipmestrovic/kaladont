import { afterAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { inArray } from 'drizzle-orm';
import { baza } from '../src/baza/klijent.js';
import { igraci, obracuniPartija, partije, sudioniciPartije } from '../src/baza/shema.js';
import { izracunajStatistikuCekanja } from '../src/admin/statistika-cekanja.js';
import { dohvatiProsjekCekanjaSek, osvjeziProsjekCekanja } from '../src/red/prosjek-cekanja.js';

describe('prosjek čekanja isključuje privatnu gamifikaciju', () => {
  const covjekId = randomUUID();
  const botId = randomUUID();
  const javne = Array.from({ length: 100 }, () => randomUUID());
  const privatnaId = randomUUID();
  const pocetak = new Date('2099-06-01T11:00:00.000Z');
  const krajJavnih = new Date('2099-06-01T12:00:00.000Z');
  const krajPrivatne = new Date('2099-06-02T12:00:00.000Z');

  afterAll(async () => {
    const svi = [...javne, privatnaId];
    await baza.delete(obracuniPartija).where(inArray(obracuniPartija.partijaId, svi));
    await baza.delete(sudioniciPartije).where(inArray(sudioniciPartije.partijaId, svi));
    await baza.delete(partije).where(inArray(partije.id, svi));
    await baza.delete(igraci).where(inArray(igraci.id, [covjekId, botId]));
  });

  it('zadnjih 100 javnih ne vidi trening s čekanjem 0', async () => {
    await baza.insert(igraci).values([
      { id: covjekId, nadimak: `Covjek ${covjekId.slice(0, 8)}`, upravljac: 'covjek' },
      { id: botId, nadimak: `Bot ${botId.slice(0, 8)}`, upravljac: 'bot' },
    ]);
    await baza.insert(partije).values([
      ...javne.map((id) => ({
        id,
        mod: 'tri_igraca' as const,
        status: 'zavrsena' as const,
        pocetak,
        kraj: krajJavnih,
        pobjednikId: covjekId,
        brojBotova: 0,
      })),
      {
        id: privatnaId,
        mod: 'cetiri_igraca' as const,
        status: 'zavrsena' as const,
        pocetak,
        kraj: krajPrivatne,
        pobjednikId: botId,
        brojBotova: 3,
      },
    ]);
    await baza.insert(sudioniciPartije).values([
      ...javne.map((partijaId) => ({
        partijaId,
        igracId: covjekId,
        nadimak: 'Covjek',
        sjedalo: 0,
        cekanjeMs: 4_000,
        plasman: 1 as const,
        nacinIspadanja: 'pobjednik' as const,
      })),
      {
        partijaId: privatnaId,
        igracId: covjekId,
        nadimak: 'Covjek',
        sjedalo: 0,
        cekanjeMs: 0,
        plasman: 2 as const,
        nacinIspadanja: 'ne_znam' as const,
      },
      {
        partijaId: privatnaId,
        igracId: botId,
        nadimak: 'Bot',
        sjedalo: 1,
        cekanjeMs: 0,
        plasman: 1 as const,
        nacinIspadanja: 'pobjednik' as const,
      },
    ]);
    await baza.insert(obracuniPartija).values({ partijaId: privatnaId, vrsta: 'privatna_gamifikacija' });

    await osvjeziProsjekCekanja();
    expect(dohvatiProsjekCekanjaSek()).toBe(4);

    const statistika = await izracunajStatistikuCekanja(30, new Date('2099-06-15T00:00:00.000Z'));
    const javniRed = statistika.poDanu.find((red) => red.mod === 'tri_igraca');
    expect(javniRed?.prosjekCekanjaMs).toBe(4_000);
    expect(javniRed?.partije).toBe(100);
    expect(statistika.pobjedePoSastavu.some((red) => red.brojBotova === 3)).toBe(false);
    expect(statistika.eliminacijeBotova).toEqual([]);
  });
});
