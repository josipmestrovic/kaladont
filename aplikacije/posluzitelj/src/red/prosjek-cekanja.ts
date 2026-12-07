/**
 * Prosjek čekanja zadnjih 100 završenih partija, keširan u memoriji (model-podataka.md).
 * Osvježava se pri startu poslužitelja i pri početku svake nove partije.
 */
import { sql } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';

/** Trening, izazov i privatna soba nose marker i ne mjere javni red. */
export const sqlBezPrivatneGamifikacije = sql`not exists (
  select 1 from obracuni_partija o
  where o.partija_id = p.id and o.vrsta = 'privatna_gamifikacija'
)`;

let kesiranProsjekSek = 0;

export function dohvatiProsjekCekanjaSek(): number {
  return kesiranProsjekSek;
}

export async function osvjeziProsjekCekanja(): Promise<void> {
  const rezultat = await baza.execute<{ prosjek_ms: string | null }>(sql`
    SELECT AVG(sp.cekanje_ms) AS prosjek_ms
    FROM sudionici_partije sp
    WHERE sp.partija_id IN (
      SELECT p.id FROM partije p
      WHERE p.status = 'zavrsena' AND ${sqlBezPrivatneGamifikacije}
      ORDER BY p.kraj DESC
      LIMIT 100
    )
  `);
  const prosjekMs = Number(rezultat[0]?.prosjek_ms ?? 0);
  kesiranProsjekSek = Math.round(prosjekMs / 1000);
}
