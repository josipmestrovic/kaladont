/**
 * Integracija stvarnog SQL bloka iz migracije 0080 (ne TS algoritma).
 * Radi na izoliranoj testnoj bazi (CI / pnpm ci:test); transakcija se namjerno rollbacka.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { eq, inArray, sql } from 'drizzle-orm';
import { baza } from '../src/baza/klijent.js';
import { igraci, migracijaNadimakSanacija0080 } from '../src/baza/shema.js';

function ucitajSanacijskiBlok0080(): string {
  const datoteka = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '../src/baza/migracije/0080_jedinstveni_nadimci.sql',
  );
  const tekst = readFileSync(datoteka, 'utf8');
  const pocetak = tekst.indexOf('DO $$');
  const kraj = tekst.indexOf('END $$;');
  if (pocetak < 0 || kraj < 0) throw new Error('Nije pronađen DO blok u 0080_jedinstveni_nadimci.sql');
  return tekst.slice(pocetak, kraj + 'END $$;'.length);
}

describe('SQL sanacija nadimaka 0080', () => {
  it('sanira duplikate oldest-wins, auditira, poštuje gost/bot/deleted i gradi unique indeks', async () => {
    const idStari = randomUUID();
    const idSrednji = randomUUID();
    const idNovi = randomUUID();
    const idCase = randomUUID();
    const idDijakritika = randomUUID();
    const idZauzetiSufiks = randomUUID();
    const idGost = randomUUID();
    const idObrisan = randomUUID();
    const idTruncA = randomUUID();
    const idTruncB = randomUUID();
    const idTruncDrugaGrupa = randomUUID();

    const sanacija = ucitajSanacijskiBlok0080();

    try {
      await baza.transaction(async (tx) => {
        await tx.execute(sql.raw('DROP INDEX IF EXISTS "uq_igraci_nadimak_kanonski_aktivni_ljudi"'));
        await tx.execute(sql.raw(`
          CREATE TABLE IF NOT EXISTS "migracija_nadimak_sanacija_0080" (
            "igrac_id" uuid PRIMARY KEY REFERENCES "igraci"("id") ON DELETE CASCADE,
            "stari_nadimak" text NOT NULL,
            "novi_nadimak" text NOT NULL,
            "saniran_at" timestamptz NOT NULL DEFAULT now()
          )
        `));

        await tx.insert(igraci).values([
          {
            id: idStari,
            vrsta: 'registriran',
            upravljac: 'covjek',
            nadimak: 'Marko',
            email: `sql80-stari-${idStari.slice(0, 8)}@example.com`,
            lozinkaHash: 'x',
            registriranAt: new Date('2026-01-01T00:00:00Z'),
            stvoren: new Date('2026-01-01T00:00:00Z'),
            iskustvoUkupno: 42,
          },
          {
            id: idSrednji,
            vrsta: 'registriran',
            upravljac: 'covjek',
            nadimak: 'Marko',
            email: `sql80-srednji-${idSrednji.slice(0, 8)}@example.com`,
            lozinkaHash: 'x',
            registriranAt: new Date('2026-02-01T00:00:00Z'),
            stvoren: new Date('2026-02-01T00:00:00Z'),
          },
          {
            id: idNovi,
            vrsta: 'registriran',
            upravljac: 'covjek',
            nadimak: 'Marko',
            email: `sql80-novi-${idNovi.slice(0, 8)}@example.com`,
            lozinkaHash: 'x',
            registriranAt: new Date('2026-03-01T00:00:00Z'),
            stvoren: new Date('2026-03-01T00:00:00Z'),
          },
          {
            id: idCase,
            vrsta: 'registriran',
            upravljac: 'covjek',
            nadimak: 'marko',
            email: `sql80-case-${idCase.slice(0, 8)}@example.com`,
            lozinkaHash: 'x',
            registriranAt: new Date('2026-04-01T00:00:00Z'),
            stvoren: new Date('2026-04-01T00:00:00Z'),
          },
          {
            id: idDijakritika,
            vrsta: 'registriran',
            upravljac: 'covjek',
            nadimak: 'Čedo',
            email: `sql80-cedo-${idDijakritika.slice(0, 8)}@example.com`,
            lozinkaHash: 'x',
            registriranAt: new Date('2026-01-01T00:00:00Z'),
            stvoren: new Date('2026-01-01T00:00:00Z'),
          },
          {
            id: idZauzetiSufiks,
            vrsta: 'registriran',
            upravljac: 'covjek',
            nadimak: 'Iva_1',
            email: `sql80-iva1-${idZauzetiSufiks.slice(0, 8)}@example.com`,
            lozinkaHash: 'x',
            registriranAt: new Date('2026-01-01T00:00:00Z'),
            stvoren: new Date('2026-01-01T00:00:00Z'),
          },
          {
            id: idGost,
            vrsta: 'gost',
            upravljac: 'covjek',
            nadimak: 'Marko',
            stvoren: new Date('2026-01-01T00:00:00Z'),
          },
          {
            id: idObrisan,
            vrsta: 'registriran',
            upravljac: 'covjek',
            nadimak: 'Marko',
            email: `sql80-obrisan-${idObrisan.slice(0, 8)}@example.com`,
            lozinkaHash: 'x',
            obrisanAt: new Date('2026-05-01T00:00:00Z'),
            registriranAt: new Date('2026-01-01T00:00:00Z'),
            stvoren: new Date('2026-01-01T00:00:00Z'),
          },
          // Duga osnova: truncation + druga kanonska grupa ne smiju kolidirati nakon sufiksa.
          {
            id: idTruncA,
            vrsta: 'registriran',
            upravljac: 'covjek',
            nadimak: 'fasdfsdfsdfs',
            email: `sql80-trunca-${idTruncA.slice(0, 8)}@example.com`,
            lozinkaHash: 'x',
            registriranAt: new Date('2026-01-01T00:00:00Z'),
            stvoren: new Date('2026-01-01T00:00:00Z'),
          },
          {
            id: idTruncB,
            vrsta: 'registriran',
            upravljac: 'covjek',
            nadimak: 'fasdfsdfsdfs',
            email: `sql80-truncb-${idTruncB.slice(0, 8)}@example.com`,
            lozinkaHash: 'x',
            registriranAt: new Date('2026-02-01T00:00:00Z'),
            stvoren: new Date('2026-02-01T00:00:00Z'),
          },
          {
            id: idTruncDrugaGrupa,
            vrsta: 'registriran',
            upravljac: 'covjek',
            nadimak: 'fasdfsdfsd_1',
            email: `sql80-truncd-${idTruncDrugaGrupa.slice(0, 8)}@example.com`,
            lozinkaHash: 'x',
            registriranAt: new Date('2026-01-15T00:00:00Z'),
            stvoren: new Date('2026-01-15T00:00:00Z'),
          },
        ]);

        // Duplikat Iva uz već postojeći Iva_1 → očekuj Iva_2.
        const idIvaStari = randomUUID();
        const idIvaNovi = randomUUID();
        await tx.insert(igraci).values([
          {
            id: idIvaStari,
            vrsta: 'registriran',
            upravljac: 'covjek',
            nadimak: 'Iva',
            email: `sql80-iva-s-${idIvaStari.slice(0, 8)}@example.com`,
            lozinkaHash: 'x',
            registriranAt: new Date('2026-01-01T00:00:00Z'),
            stvoren: new Date('2026-01-01T00:00:00Z'),
          },
          {
            id: idIvaNovi,
            vrsta: 'registriran',
            upravljac: 'covjek',
            nadimak: 'Iva',
            email: `sql80-iva-n-${idIvaNovi.slice(0, 8)}@example.com`,
            lozinkaHash: 'x',
            registriranAt: new Date('2026-02-01T00:00:00Z'),
            stvoren: new Date('2026-02-01T00:00:00Z'),
          },
        ]);

        await tx.execute(sql.raw(sanacija));

        const redovi = await tx
          .select({ id: igraci.id, nadimak: igraci.nadimak, iskustvo: igraci.iskustvoUkupno })
          .from(igraci)
          .where(
            inArray(igraci.id, [
              idStari,
              idSrednji,
              idNovi,
              idCase,
              idDijakritika,
              idGost,
              idObrisan,
              idTruncA,
              idTruncB,
              idTruncDrugaGrupa,
              idIvaStari,
              idIvaNovi,
              idZauzetiSufiks,
            ]),
          );

        const poId = new Map(redovi.map((r) => [r.id, r]));
        expect(poId.get(idStari)?.nadimak).toBe('Marko');
        expect(poId.get(idStari)?.iskustvo).toBe(42);
        expect(poId.get(idSrednji)?.nadimak).toBe('Marko_1');
        expect(poId.get(idNovi)?.nadimak).toBe('Marko_2');
        expect(poId.get(idCase)?.nadimak).toBe('marko_3');
        expect(poId.get(idDijakritika)?.nadimak).toBe('Čedo');
        expect(poId.get(idGost)?.nadimak).toBe('Marko');
        expect(poId.get(idObrisan)?.nadimak).toBe('Marko');
        expect(poId.get(idIvaStari)?.nadimak).toBe('Iva');
        expect(poId.get(idIvaNovi)?.nadimak).toBe('Iva_2');
        expect(poId.get(idZauzetiSufiks)?.nadimak).toBe('Iva_1');
        expect(poId.get(idTruncA)?.nadimak).toBe('fasdfsdfsdfs');
        // _1 već zauzet drugom grupom → sljedeći slobodan sufiks.
        expect(poId.get(idTruncB)?.nadimak).toBe('fasdfsdfsd_2');
        expect(poId.get(idTruncDrugaGrupa)?.nadimak).toBe('fasdfsdfsd_1');

        const audit = await tx
          .select()
          .from(migracijaNadimakSanacija0080)
          .where(inArray(migracijaNadimakSanacija0080.igracId, [idSrednji, idNovi, idCase, idIvaNovi, idTruncB]));
        expect(audit.length).toBe(5);
        expect(audit.find((a) => a.igracId === idSrednji)).toMatchObject({
          stariNadimak: 'Marko',
          noviNadimak: 'Marko_1',
        });

        await tx.execute(sql.raw(`
          CREATE UNIQUE INDEX "uq_igraci_nadimak_kanonski_aktivni_ljudi"
          ON "igraci" (
            translate(
              "nadimak",
              'ABCDEFGHIJKLMNOPQRSTUVWXYZČĆĐŠŽ',
              'abcdefghijklmnopqrstuvwxyzčćđšž'
            )
          )
          WHERE "upravljac" = 'covjek'
            AND "vrsta" IN ('registriran', 'admin')
            AND "obrisan_at" IS NULL
        `));

        await expect(
          tx.insert(igraci).values({
            vrsta: 'registriran',
            upravljac: 'covjek',
            nadimak: 'MARKO',
            email: `sql80-kolizija-${randomUUID().slice(0, 8)}@example.com`,
            lozinkaHash: 'x',
          }),
        ).rejects.toThrow();

        // Namjerni neuspjeh u istoj TX: rollback briše seed i vraća indeks.
        await tx.execute(sql.raw(`DO $$ BEGIN RAISE EXCEPTION 'provjera rollbacka 0080'; END $$`));
      });
      throw new Error('Očekivan rollback transakcije');
    } catch (greska) {
      const poruka = greska instanceof Error ? greska.message : String(greska);
      expect(poruka).toMatch(/provjera rollbacka 0080|namjerni/);
    }

    // Nakon rollbacka seed igrača nema.
    const ostali = await baza.select({ id: igraci.id }).from(igraci).where(eq(igraci.id, idStari));
    expect(ostali).toEqual([]);
  });
});
