import { afterAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { agregirajDnevneIgre, mapirajVrstuRacuna, upsertKrajIgre, upsertPocetakIgre } from '../src/analitika/igre.js';
import { danasZagrebIso } from '../src/analitika/otvaranja.js';
import { baza } from '../src/baza/klijent.js';
import { analitikaIgre, igraci } from '../src/baza/shema.js';

describe('analitika igre', () => {
  const prethodniFlag = process.env.ANALITIKA_U_TESTU;
  process.env.ANALITIKA_U_TESTU = '1';

  afterAll(() => {
    if (prethodniFlag === undefined) delete process.env.ANALITIKA_U_TESTU;
    else process.env.ANALITIKA_U_TESTU = prethodniFlag;
  });

  async function zapocniIgru(
    zapis: Parameters<typeof upsertPocetakIgre>[0],
  ): Promise<void> {
    if (zapis.sudionici.length > 0) {
      await baza.insert(igraci).values(
        zapis.sudionici.map((sudionik) => ({
          id: sudionik.igracId,
          vrsta: sudionik.vrstaRacunaNaPocetku,
          nadimak: `Analitika-${sudionik.igracId.slice(0, 6)}`,
        })),
      ).onConflictDoNothing();
    }
    await upsertPocetakIgre(zapis);
  }

  it('mapira admina kao registriranog', () => {
    expect(mapirajVrstuRacuna('admin')).toBe('registriran');
    expect(mapirajVrstuRacuna('gost')).toBe('gost');
  });

  it('računa G1/G2, omjer gost/reg i postotak 2+ igara', async () => {
    const dan = danasZagrebIso();
    const sada = new Date();
    const igracA = randomUUID();
    const igracB = randomUUID();
    const igracC = randomUUID();
    const igracD = randomUUID();
    const igra1 = randomUUID();
    const igra2 = randomUUID();
    const igra3 = randomUUID();

    await zapocniIgru({
      igraId: igra1,
      kontekst: 'javna',
      mod: 'cetiri_igraca',
      pocetakU: sada,
      sudionici: [
        { igracId: igracA, vrstaRacunaNaPocetku: 'gost' },
        { igracId: igracB, vrstaRacunaNaPocetku: 'gost' },
        { igracId: igracC, vrstaRacunaNaPocetku: 'registriran' },
        { igracId: igracD, vrstaRacunaNaPocetku: 'registriran' },
      ],
    });
    await upsertKrajIgre(igra1, sada, 'zavrsena', { kontekst: 'javna', mod: 'cetiri_igraca', pocetakU: sada });

    await zapocniIgru({
      igraId: igra2,
      kontekst: 'javna',
      mod: 'dva_igraca',
      pocetakU: sada,
      sudionici: [{ igracId: igracA, vrstaRacunaNaPocetku: 'gost' }],
    });
    await upsertKrajIgre(igra2, sada, 'zavrsena', { kontekst: 'javna', mod: 'dva_igraca', pocetakU: sada });

    await zapocniIgru({
      igraId: igra3,
      kontekst: 'trening',
      mod: 'dva_igraca',
      pocetakU: sada,
      sudionici: [{ igracId: igracB, vrstaRacunaNaPocetku: 'gost' }],
    });
    await upsertKrajIgre(igra3, sada, 'zavrsena', { kontekst: 'trening', mod: 'dva_igraca', pocetakU: sada });

    // Kraj prije start commit-a: atomarni upsert čuva točan kontekst/mod (ne hardkodira 1v1).
    const igra4 = randomUUID();
    await upsertKrajIgre(igra4, sada, 'prekinuta', {
      kontekst: 'javna',
      mod: 'cetiri_igraca',
      pocetakU: sada,
    });
    await zapocniIgru({
      igraId: igra4,
      kontekst: 'javna',
      mod: 'cetiri_igraca',
      pocetakU: sada,
      sudionici: [{ igracId: igracC, vrstaRacunaNaPocetku: 'registriran' }],
    });
    const [red4] = await baza.select().from(analitikaIgre).where(eq(analitikaIgre.igraId, igra4)).limit(1);
    expect(red4?.mod).toBe('cetiri_igraca');
    expect(red4?.ishod).toBe('prekinuta');

    const sve = await agregirajDnevneIgre({ odDan: dan, doDan: dan });
    const danRed = sve.dani.find((d) => d.dan === dan);
    expect(danRed?.zapocete).toBeGreaterThanOrEqual(3);
    expect(danRed?.zavrsene).toBeGreaterThanOrEqual(3);

    // A ima 2 igre → ulazi u 2+; B,C,D imaju po 1 u “sve” kontekstu uz A → barem 1 s 2+
    expect(sve.ljudi.igraci).toBeGreaterThanOrEqual(4);
    expect(sve.ljudi.ponavljanja.find((p) => p.prag === 2)?.broj).toBeGreaterThanOrEqual(1);
    expect(sve.ljudi.postotakGost).not.toBeNull();
    expect(sve.ljudi.postotakRegistriran).not.toBeNull();

    const samoJedan = await agregirajDnevneIgre({ odDan: dan, doDan: dan, kontekst: 'javna' });
    // U javnim: A=2, B=1, C=1, D=1 → 25% s 2+
    expect(samoJedan.ljudi.igraci).toBeGreaterThanOrEqual(4);
    expect(samoJedan.ljudi.ponavljanja.find((p) => p.prag === 2)?.broj).toBeGreaterThanOrEqual(1);
  });

  it('popunjava pravila pri upsertu kraja nakon početka bez pravilnika', async () => {
    const igraId = randomUUID();
    const sada = new Date();
    await zapocniIgru({
      igraId,
      kontekst: 'javna',
      mod: 'dva_igraca',
      pravila: null,
      pocetakU: sada,
      sudionici: [{ igracId: randomUUID(), vrstaRacunaNaPocetku: 'gost' }],
    });
    await upsertKrajIgre(igraId, sada, 'zavrsena', {
      kontekst: 'javna',
      mod: 'dva_igraca',
      pravila: 'dokazi_nastavak',
      pocetakU: sada,
    });
    const [red] = await baza.select().from(analitikaIgre).where(eq(analitikaIgre.igraId, igraId)).limit(1);
    expect(red?.pravila).toBe('dokazi_nastavak');
    expect(red?.ishod).toBe('zavrsena');
  });
});
