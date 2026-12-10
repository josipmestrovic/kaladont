/**
 * Dopuna PROPN oblika iz istog `agregirajHrLex` kao puni uvoz.
 * Ne dira aktivna, napomenu, ručne grupe ni frekvenciju postojećih riječi.
 * Oznaka se upisuje tek kad svi chunkovi prođu. Pokreće se kao one-shot, ne iz listen().
 */
import type { ReservedSql } from 'postgres';
import { sqlKlijent } from './baza.js';
import { agregirajHrLex, preuzmiAkoNedostaje, provjeriMd5 } from './hrlex.js';
import { OZNAKA_DOPUNE_PROPN, odlukaDopunePropn } from './odluka-dopune.js';
import { spojiVlastitoIme, trebaAzurirati } from './spoji-vlastito-ime.js';
import { uTransakcijiRezerviraneVeze } from './transakcija-rezervirane-veze.js';

const VELICINA_CHUNKA = 1000;
const LOKOT = 804280;

interface Stavka {
  rijec: string;
  prvaDva: string;
  zadnjaDva: string;
  vrste: string[];
  grupe: string[];
  frekvencija: number;
  leme: string[];
  frekvencijaImena: number;
}

interface PostojeciRed {
  rijec: string;
  vrste: string[];
  grupe: string[];
  rucno: string[] | null;
}

async function upisiChunk(
  tx: ReservedSql,
  chunk: readonly Stavka[],
): Promise<{ umetnuto: number; azurirano: number; imena: number }> {
  const trazene = chunk.map((stavka) => stavka.rijec);
  const postojeci = await tx<PostojeciRed[]>`
    SELECT rijec, vrste, grupe, rucno_dodane_grupe AS rucno
    FROM rijeci
    WHERE rijec = ANY(${trazene})
  `;
  const mapa = new Map(postojeci.map((red) => [red.rijec, red]));
  const novi = chunk.filter((stavka) => !mapa.has(stavka.rijec));
  const azuriranja: { rijec: string; vrste: string[]; grupe: string[] }[] = [];
  for (const stavka of chunk) {
    const red = mapa.get(stavka.rijec);
    if (!red) continue;
    const spojeno = spojiVlastitoIme(
      { vrste: red.vrste ?? [], grupe: red.grupe ?? [], rucnoDodaneGrupe: red.rucno ?? [] },
      { vrste: stavka.vrste, grupe: stavka.grupe },
    );
    if (trebaAzurirati({ vrste: red.vrste ?? [], grupe: red.grupe ?? [] }, spojeno)) {
      azuriranja.push({ rijec: stavka.rijec, ...spojeno });
    }
  }

  if (novi.length > 0) {
    await tx`
      INSERT INTO rijeci (rijec, prva_dva, zadnja_dva, vrste, grupe, frekvencija)
      SELECT
        r.rijec,
        r.prva_dva,
        r.zadnja_dva,
        ARRAY(SELECT jsonb_array_elements_text(r.vrste)),
        ARRAY(SELECT jsonb_array_elements_text(r.grupe)),
        r.frekvencija
      FROM jsonb_to_recordset(${JSON.stringify(novi.map((stavka) => ({
        rijec: stavka.rijec,
        prva_dva: stavka.prvaDva,
        zadnja_dva: stavka.zadnjaDva,
        vrste: stavka.vrste,
        grupe: stavka.grupe,
        frekvencija: stavka.frekvencija,
      })))}::jsonb) AS r(
        rijec text,
        prva_dva text,
        zadnja_dva text,
        vrste jsonb,
        grupe jsonb,
        frekvencija int
      )
    `;
  }

  if (azuriranja.length > 0) {
    await tx`
      UPDATE rijeci AS t
      SET
        vrste = ARRAY(SELECT jsonb_array_elements_text(u.vrste)),
        grupe = ARRAY(SELECT jsonb_array_elements_text(u.grupe))
      FROM jsonb_to_recordset(${JSON.stringify(azuriranja)}::jsonb) AS u(
        rijec text,
        vrste jsonb,
        grupe jsonb
      )
      WHERE t.rijec = u.rijec
    `;
  }

  const imena = await tx<{ broj: number }[]>`
    INSERT INTO vlastita_imena (rijec, leme, frekvencija)
    SELECT
      r.rijec,
      ARRAY(SELECT jsonb_array_elements_text(r.leme)),
      r.frekvencija
    FROM jsonb_to_recordset(${JSON.stringify(chunk.map((stavka) => ({
      rijec: stavka.rijec,
      leme: stavka.leme,
      frekvencija: stavka.frekvencijaImena,
    })))}::jsonb) AS r(rijec text, leme jsonb, frekvencija int)
    ON CONFLICT (rijec) DO NOTHING
    RETURNING 1
  `;

  return { umetnuto: novi.length, azurirano: azuriranja.length, imena: imena.length };
}

async function dopuni(): Promise<void> {
  const veza = await sqlKlijent.reserve();
  try {
    await veza`SELECT pg_advisory_lock(${LOKOT})`;
    try {
      const [brojRed] = await veza<{ broj: number }[]>`SELECT count(*)::int AS broj FROM rijeci`;
      const [oznakaRed] = await veza<{ postoji: boolean }[]>`
        SELECT EXISTS(
          SELECT 1 FROM oznake_uvoza WHERE kljuc = ${OZNAKA_DOPUNE_PROPN}
        ) AS postoji
      `;
      const odluka = odlukaDopunePropn({
        brojRijeci: brojRed?.broj ?? 0,
        oznakaPostoji: oznakaRed?.postoji ?? false,
      });
      if (odluka === 'preskoci') {
        console.log(
          `Dopuna PROPN preskočena (riječi=${brojRed?.broj ?? 0}, oznaka=${oznakaRed?.postoji ? 'da' : 'ne'}).`,
        );
        return;
      }

      console.log('Dopuna PROPN: preuzimam hrLex ako ga nema u HRLEX_PODACI_DIR, zatim parsiram.');
      await preuzmiAkoNedostaje();
      await provjeriMd5();
      const rezultat = await agregirajHrLex();
      const stavke: Stavka[] = [];
      for (const [rijec, ime] of rezultat.vlastitaImena) {
        const agregat = rezultat.agregat.get(rijec);
        if (!agregat) {
          throw new Error(`hrLex agregat nema PROPN oblik „${rijec}”. Oznaka nije postavljena.`);
        }
        stavke.push({
          rijec,
          prvaDva: agregat.prvaDva,
          zadnjaDva: agregat.zadnjaDva,
          vrste: [...agregat.vrste],
          grupe: [...agregat.grupe],
          frekvencija: agregat.frekvencija,
          leme: [...ime.leme],
          frekvencijaImena: ime.frekvencija,
        });
      }

      let umetnuto = 0;
      let azurirano = 0;
      let imena = 0;
      for (let i = 0; i < stavke.length; i += VELICINA_CHUNKA) {
        const chunk = stavke.slice(i, i + VELICINA_CHUNKA);
        const ishod = await uTransakcijiRezerviraneVeze(veza, (tx) => upisiChunk(tx, chunk));
        umetnuto += ishod.umetnuto;
        azurirano += ishod.azurirano;
        imena += ishod.imena;
        if ((i + chunk.length) % 50000 < VELICINA_CHUNKA) {
          console.log(`  ... obrađeno ${i + chunk.length} PROPN oblika`);
        }
      }

      await veza`
        INSERT INTO oznake_uvoza (kljuc) VALUES (${OZNAKA_DOPUNE_PROPN})
        ON CONFLICT (kljuc) DO NOTHING
      `;
      const [vlastita] = await veza<{ broj: number }[]>`SELECT count(*)::int AS broj FROM vlastita_imena`;
      const [sVrstom] = await veza<{ broj: number }[]>`
        SELECT count(*)::int AS broj FROM rijeci WHERE 'vlastito_ime' = ANY(vrste)
      `;
      console.log(
        `Dopuna PROPN gotova. Umetnuto riječi=${umetnuto}, ažurirano=${azurirano}, nova imena=${imena}. `
        + `vlastita_imena=${vlastita?.broj ?? 0}, rijeci s vlastito_ime=${sVrstom?.broj ?? 0}.`,
      );
    } finally {
      await veza`SELECT pg_advisory_unlock(${LOKOT})`;
    }
  } finally {
    veza.release();
  }
}

dopuni()
  .then(() => sqlKlijent.end())
  .catch((greska: unknown) => {
    console.error(greska instanceof Error ? greska.message : greska);
    process.exitCode = 1;
    return sqlKlijent.end();
  });
