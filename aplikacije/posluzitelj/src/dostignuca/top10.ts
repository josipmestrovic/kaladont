/**
 * Trenutni Top 10 (D03).
 *
 * HINT PR11: snižavanje ulaznih pragova (5/10) odmah mijenja čitanje javnih ljestvica, ali
 * Top10 dokazi se inače upisuju samo na sljedeću promjenu konkurencije. Jednokratni prolaz
 * otvorenih tablica: `pnpm --filter posluzitelj prijelaz-ljestvice-pr11` (vidi odrzavanje.md).
 * Ne izmišljati ulaske u zatvorenim razdobljima. Pad s ljestvice ne briše dokaz.
 *
 * Red zaključavanja:
 * 1. Transakcija koja mijenja poredak (javni završetak ili soft-delete) prvo odradi svoje
 *    retke, pa neposredno prije čitanja uzme pg_advisory_xact_lock moda.
 *    Fiksni red modova: cetiri_igraca (1), dva_igraca (2), tri_igraca (3). Jedan završetak
 *    zaključava samo svoj mod; brisanje zaključava sva tri. U toj transakciji se ne diraju
 *    tuđa dostignuća.
 * 2. Top 10 se računa istim SQL-om kao javna ljestvica, u toj transakciji, za dnevno/tjedno/
 *    mjesečno i obje metrike. Umeće se samo prvi dokaz po igraču, modu i kalendarskom početku.
 *    Prolazni ulazak ostaje zapisan iako sljedeća promjena igrača više ne vidi u Top 10.
 * 3. Nakon commita obrada nagrada uzima pg_advisory_xact_lock po igraču (klasa 872005),
 *    zatim zaključava aktivni red `igraci` i tek onda njegove dokaze. Isti parent→child
 *    redoslijed koristi brisanje, pa formati ne mogu deadlockati preko tuđih dostignuća.
 *    Par „Na dvije fronte” (PR13: bilo koja dva formata 2/3/4) vidi se pod tim lockom.
 */
import { and, asc, eq, inArray, isNull, ne, sql, type SQL } from 'drizzle-orm';
import {
  ID_DOSTIGNUCA_DNEVNA_DESETKA,
  ID_DOSTIGNUCA_MJESECNA_ELITA,
  ID_DOSTIGNUCA_NA_DVIJE_FRONTE,
  ID_DOSTIGNUCA_TJEDNA_ELITA,
  kalendarskeGranice,
  type MetrikaLjestvice,
  type ModPartije,
  type ObavijestOtkljucanogDostignuca,
} from 'zajednicko';
import { baza } from '../baza/klijent.js';
import { dokaziDostignucaNaDvijeFronte, dokaziTop10Ulazaka, igraci } from '../baza/shema.js';
import { konfiguracija } from '../konfiguracija.js';
import { izracunajPoredak, obuhvatiRazdoblja, type IzvrsiteljPoretka } from '../ljestvice/servis.js';
import type { MisijeTx } from '../misije/tipovi.js';
import { dodijeliDoprinos, upisiObavijestDostignuca } from './dodjela.js';

const KLASA_ZAKLJUCAVANJA_MODA = 872003;
const KLASA_ZAKLJUCAVANJA_IGRACA = 872005;
/** Stabilan red: postojeći 4p/2p lock ID-jevi ostaju 1/2; Troboj = 3. */
export const REDOSLIJED_MODOVA_TOP10 = ['cetiri_igraca', 'dva_igraca', 'tri_igraca'] as const;
const RAZDOBLJA_TOP10 = ['dnevno', 'tjedno', 'mjesecno'] as const;
const METRIKE_TOP10 = ['prosjek_bodova', 'niz_pobjeda'] as const satisfies readonly MetrikaLjestvice[];

const DOSTIGNUCE_PO_VRSTI = {
  dnevno: ID_DOSTIGNUCA_DNEVNA_DESETKA,
  tjedno: ID_DOSTIGNUCA_TJEDNA_ELITA,
  mjesecno: ID_DOSTIGNUCA_MJESECNA_ELITA,
} as const;

type VrstaTop10 = keyof typeof DOSTIGNUCE_PO_VRSTI;

export interface ParametriTop10Snimke {
  modovi: readonly ModPartije[];
  opazenoU: Date;
  izvor: 'partija' | 'brisanje';
  partijaId: string | null;
  /** Za testove izoliranog prozora. Inače LJESTVICE_POCETAK, isti rez kao javni prikaz. */
  pocetakPracenja?: Date;
}

function kodModa(mod: ModPartije): number {
  if (mod === 'cetiri_igraca') return 1;
  if (mod === 'dva_igraca') return 2;
  return 3; // tri_igraca — nikad dijeliti lock s 2p
}

function kljucIgraca(igracId: string): number {
  let hash = 0;
  for (let i = 0; i < igracId.length; i += 1) hash = Math.imul(hash, 31) + igracId.charCodeAt(i) | 0;
  return hash;
}

function jePrimatelj(igrac: { vrsta: string; upravljac: string; obrisanAt: Date | null } | undefined): boolean {
  if (!igrac || igrac.obrisanAt) return false;
  return igrac.upravljac === 'covjek' && (igrac.vrsta === 'registriran' || igrac.vrsta === 'admin');
}

async function zakljucajMod(tx: MisijeTx, mod: ModPartije): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(${KLASA_ZAKLJUCAVANJA_MODA}, ${kodModa(mod)})`);
}

async function zakljucajIgraca(tx: MisijeTx, igracId: string): Promise<boolean> {
  await tx.execute(sql`select pg_advisory_xact_lock(${KLASA_ZAKLJUCAVANJA_IGRACA}, ${kljucIgraca(igracId)})`);
  const [aktivan] = await tx
    .select({ id: igraci.id })
    .from(igraci)
    .where(
      and(
        eq(igraci.id, igracId),
        eq(igraci.upravljac, 'covjek'),
        isNull(igraci.obrisanAt),
      ),
    )
    .for('update')
    .limit(1);
  return Boolean(aktivan);
}

/** Stabilan parent→child redoslijed prije bilo kakvog locka moda/snimke ljestvice. */
export async function zakljucajAktivneIgraceZaLjestvice(
  tx: MisijeTx,
): Promise<void> {
  await tx
    .select({ id: igraci.id })
    .from(igraci)
    .where(
      and(
        eq(igraci.upravljac, 'covjek'),
        inArray(igraci.vrsta, ['registriran', 'admin']),
        isNull(igraci.obrisanAt),
      ),
    )
    .orderBy(igraci.id)
    .for('update');
}

/**
 * Pod lockom moda upisuje prve dokaze iz konzistentne snimke. Ne dodjeljuje zvjezdice.
 */
export async function zabiljeziTop10NakonPromjene(tx: MisijeTx, parametri: ParametriTop10Snimke): Promise<void> {
  await zakljucajAktivneIgraceZaLjestvice(tx);
  const pocetak = parametri.pocetakPracenja ?? new Date(konfiguracija.LJESTVICE_POCETAK);
  const obuhvati = obuhvatiRazdoblja(parametri.opazenoU, pocetak);
  const izvrsitelj = tx as unknown as IzvrsiteljPoretka;

  for (const mod of REDOSLIJED_MODOVA_TOP10) {
    if (!parametri.modovi.includes(mod)) continue;
    await zakljucajMod(tx, mod);

    for (const vrsta of RAZDOBLJA_TOP10) {
      const kalendar = kalendarskeGranice(vrsta, parametri.opazenoU);
      const obuhvat = obuhvati[vrsta];
      const najbolje = new Map<string, { mjesto: number; metrika: MetrikaLjestvice }>();

      for (const metrika of METRIKE_TOP10) {
        const poredak = await izracunajPoredak(mod, metrika, vrsta, obuhvat.od, obuhvat.doUpita, izvrsitelj);
        for (const stavka of poredak.rangirani) {
          if (stavka.mjesto === null || stavka.mjesto > 10) continue;
          const postojece = najbolje.get(stavka.igracId);
          if (!postojece || stavka.mjesto < postojece.mjesto) {
            najbolje.set(stavka.igracId, { mjesto: stavka.mjesto, metrika });
          }
        }
      }

      if (najbolje.size === 0) continue;
      const idovi = [...najbolje.keys()];
      const ljudi = await tx.select({
        id: igraci.id,
        vrsta: igraci.vrsta,
        upravljac: igraci.upravljac,
        obrisanAt: igraci.obrisanAt,
      }).from(igraci).where(inArray(igraci.id, idovi));
      const poIgracu = new Map(ljudi.map((igrac) => [igrac.id, igrac]));
      const vrijednosti = [];
      for (const [igracId, ulaz] of najbolje) {
        if (!jePrimatelj(poIgracu.get(igracId))) continue;
        vrijednosti.push({
          igracId,
          vrstaRazdoblja: vrsta,
          kalendarskiPocetak: kalendar.od,
          mod,
          metrika: ulaz.metrika,
          mjesto: ulaz.mjesto,
          opazenoU: parametri.opazenoU,
          izvor: parametri.izvor,
          izvorPartijaId: parametri.partijaId,
        });
      }
      if (vrijednosti.length === 0) continue;
      await tx.insert(dokaziTop10Ulazaka).values(vrijednosti).onConflictDoNothing({
        target: [
          dokaziTop10Ulazaka.igracId,
          dokaziTop10Ulazaka.vrstaRazdoblja,
          dokaziTop10Ulazaka.kalendarskiPocetak,
          dokaziTop10Ulazaka.mod,
        ],
      });
    }
  }
}

/** Igrač ima završenu javnu partiju u otvorenom mjesečnom prozoru (pokriva i dan i tjedan). */
export async function imaJavnuIgruUOtvorenomMjesecu(
  tx: MisijeTx,
  igracId: string,
  opazenoU: Date,
  pocetakPracenja = new Date(konfiguracija.LJESTVICE_POCETAK),
): Promise<boolean> {
  const mjesec = obuhvatiRazdoblja(opazenoU, pocetakPracenja).mjesecno;
  const redci = await tx.execute(sql`
    select 1 as postoji
    from sudionici_partije s
    join partije p on p.id = s.partija_id
    where s.igrac_id = ${igracId}
      and p.status = 'zavrsena'
      and p.kraj >= ${mjesec.od.toISOString()}::timestamptz
      and p.kraj < ${mjesec.doUpita.toISOString()}::timestamptz
      and not exists (
        select 1 from obracuni_partija o
        where o.partija_id = p.id and o.vrsta = 'privatna_gamifikacija'
      )
    limit 1
  `);
  return [...redci as Iterable<unknown>].length > 0;
}

async function obradiIgraca(
  igracId: string,
  partijaId: string | null,
): Promise<ObavijestOtkljucanogDostignuca[]> {
  return baza.transaction(async (tx) => {
    if (!(await zakljucajIgraca(tx, igracId))) return [];
    const uvjeti: SQL[] = [
      eq(dokaziTop10Ulazaka.igracId, igracId),
      isNull(dokaziTop10Ulazaka.obradjenoU),
    ];
    if (partijaId) uvjeti.push(eq(dokaziTop10Ulazaka.izvorPartijaId, partijaId));
    const dokazi = await tx.select().from(dokaziTop10Ulazaka).where(and(...uvjeti)).for('update');
    if (dokazi.length === 0) return [];

    const obavijesti: ObavijestOtkljucanogDostignuca[] = [];
    let najvisaParRazina: number | null = null;
    let opazenoPara: Date | null = null;

    for (const dokaz of dokazi) {
      const vrsta = dokaz.vrstaRazdoblja as VrstaTop10;
      const dostignuceId = DOSTIGNUCE_PO_VRSTI[vrsta];
      if (!dostignuceId) continue;
      const pojedinacno = await dodijeliDoprinos(tx, {
        igracId,
        dostignuceId,
        dokaz: { vrsta: 'top10_razdoblje', kalendarskiPocetak: dokaz.kalendarskiPocetak },
        zavrsenoU: dokaz.opazenoU,
        izvor: 'top10',
        kontekst: {
          vrstaRazdoblja: dokaz.vrstaRazdoblja,
          mod: dokaz.mod,
          metrika: dokaz.metrika,
          mjesto: dokaz.mjesto,
          partijaId: dokaz.izvorPartijaId,
        },
      });
      obavijesti.push(...pojedinacno.noveObavijesti);

      // HINT PR13: bilo koji drugi format (2/3/4) za isto razdoblje → Na dvije fronte.
      const [drugi] = await tx.select({ igracId: dokaziTop10Ulazaka.igracId }).from(dokaziTop10Ulazaka).where(and(
        eq(dokaziTop10Ulazaka.igracId, igracId),
        eq(dokaziTop10Ulazaka.vrstaRazdoblja, dokaz.vrstaRazdoblja),
        eq(dokaziTop10Ulazaka.kalendarskiPocetak, dokaz.kalendarskiPocetak),
        ne(dokaziTop10Ulazaka.mod, dokaz.mod),
      )).limit(1);
      if (!drugi) continue;

      const par = await dodijeliDoprinos(tx, {
        igracId,
        dostignuceId: ID_DOSTIGNUCA_NA_DVIJE_FRONTE,
        dokaz: {
          vrsta: 'na_dvije_fronte',
          vrstaRazdoblja: vrsta,
          kalendarskiPocetak: dokaz.kalendarskiPocetak,
        },
        zavrsenoU: dokaz.opazenoU,
        izvor: 'top10',
        kontekst: { vrstaRazdoblja: vrsta, kalendarskiPocetak: dokaz.kalendarskiPocetak.toISOString() },
        preskociObavijest: true,
      });
      for (const novo of par.novaDostignuca) {
        najvisaParRazina = najvisaParRazina === null ? novo.novaRazina : Math.max(najvisaParRazina, novo.novaRazina);
        opazenoPara = dokaz.opazenoU;
      }
    }

    if (najvisaParRazina !== null && opazenoPara) {
      const obavijest = await upisiObavijestDostignuca(tx, {
        igracId,
        dostignuceId: ID_DOSTIGNUCA_NA_DVIJE_FRONTE,
        novaRazina: najvisaParRazina,
        zavrsenoU: opazenoPara,
        izvor: 'top10',
        kontekst: { grupirano: true },
      });
      if (obavijest) obavijesti.push(obavijest);
    }

    const sada = new Date();
    for (const dokaz of dokazi) {
      await tx.update(dokaziTop10Ulazaka).set({ obradjenoU: sada }).where(and(
        eq(dokaziTop10Ulazaka.igracId, dokaz.igracId),
        eq(dokaziTop10Ulazaka.vrstaRazdoblja, dokaz.vrstaRazdoblja),
        eq(dokaziTop10Ulazaka.kalendarskiPocetak, dokaz.kalendarskiPocetak),
        eq(dokaziTop10Ulazaka.mod, dokaz.mod),
        isNull(dokaziTop10Ulazaka.obradjenoU),
      ));
    }
    return obavijesti;
  });
}

async function igraciSNeobradenim(partijaId: string | null, limit: number): Promise<string[]> {
  const uvjeti: SQL[] = [isNull(dokaziTop10Ulazaka.obradjenoU)];
  if (partijaId) uvjeti.push(eq(dokaziTop10Ulazaka.izvorPartijaId, partijaId));
  const redovi = await baza.selectDistinct({ igracId: dokaziTop10Ulazaka.igracId }).from(dokaziTop10Ulazaka).where(and(...uvjeti)).orderBy(asc(dokaziTop10Ulazaka.igracId)).limit(limit);
  return redovi.map((red) => red.igracId);
}

/**
 * HINT PR13: preispitaj parove iz već obrađenih Top10 dokaza.
 * Ne dira pojedinačne Top10 zvijezde — samo dodaje Na dvije fronte gdje ≥2 formata
 * već imaju dokaz, a pairing dokaz još ne postoji (npr. Troboj+4p iz PR11 ere).
 *
 * HINT Bugbot: kandidati se filtriraju NOT EXISTS prije limita (inače postojeći 4p↔2p
 * parovi pojedu budget i Troboj parovi nikad ne dođu na red). Redoslijed: najnoviji prvi.
 */
export async function preispitajParoveNaDvijeFronte(
  opcije: { limit?: number; igracId?: string } = {},
): Promise<Map<string, ObavijestOtkljucanogDostignuca[]>> {
  const limit = opcije.limit ?? 200;
  const filterIgraca = opcije.igracId
    ? sql`and d.igrac_id = ${opcije.igracId}`
    : sql``;

  const kandidati = await baza.execute<{
    igracId: string;
    vrstaRazdoblja: string;
    kalendarskiPocetak: Date;
    opazenoU: Date;
  }>(sql`
    select d.igrac_id as "igracId",
           d.vrsta_razdoblja as "vrstaRazdoblja",
           d.kalendarski_pocetak as "kalendarskiPocetak",
           max(d.opazeno_u) as "opazenoU"
    from dokazi_top10_ulazaka d
    where not exists (
      select 1 from dokazi_dostignuca_na_dvije_fronte n
      where n.igrac_id = d.igrac_id
        and n.vrsta_razdoblja = d.vrsta_razdoblja
        and n.kalendarski_pocetak = d.kalendarski_pocetak
    )
    ${filterIgraca}
    group by d.igrac_id, d.vrsta_razdoblja, d.kalendarski_pocetak
    having count(distinct d.mod) >= 2
    order by max(d.opazeno_u) desc, d.igrac_id, d.vrsta_razdoblja
    limit ${limit}
  `);

  const poIgracu = new Map<string, ObavijestOtkljucanogDostignuca[]>();
  for (const red of [...kandidati]) {
    const vrsta = red.vrstaRazdoblja as VrstaTop10;
    if (!DOSTIGNUCE_PO_VRSTI[vrsta]) continue;
    // HINT: baza.execute vraća timestamp kao string — pretvori u Date prije Drizzle eq/insert.
    const kalendarskiPocetak = new Date(red.kalendarskiPocetak);
    const opazenoU = new Date(red.opazenoU);
    try {
      const obavijesti = await baza.transaction(async (tx) => {
        if (!(await zakljucajIgraca(tx, red.igracId))) {
          return [] as ObavijestOtkljucanogDostignuca[];
        }
        // Double-check under lock.
        const [vec] = await tx.select({ igracId: dokaziDostignucaNaDvijeFronte.igracId })
          .from(dokaziDostignucaNaDvijeFronte)
          .where(and(
            eq(dokaziDostignucaNaDvijeFronte.igracId, red.igracId),
            eq(dokaziDostignucaNaDvijeFronte.vrstaRazdoblja, red.vrstaRazdoblja),
            eq(dokaziDostignucaNaDvijeFronte.kalendarskiPocetak, kalendarskiPocetak),
          ))
          .limit(1);
        if (vec) return [] as ObavijestOtkljucanogDostignuca[];

        const ishod = await dodijeliDoprinos(tx, {
          igracId: red.igracId,
          dostignuceId: ID_DOSTIGNUCA_NA_DVIJE_FRONTE,
          dokaz: {
            vrsta: 'na_dvije_fronte',
            vrstaRazdoblja: vrsta,
            kalendarskiPocetak,
          },
          zavrsenoU: opazenoU,
          izvor: 'top10_prijelaz_pr13',
          kontekst: {
            vrstaRazdoblja: vrsta,
            kalendarskiPocetak: kalendarskiPocetak.toISOString(),
            prijelaz: true,
          },
        });
        return ishod.noveObavijesti;
      });
      if (obavijesti.length > 0) {
        const postojece = poIgracu.get(red.igracId) ?? [];
        poIgracu.set(red.igracId, [...postojece, ...obavijesti]);
      }
    } catch (greska) {
      console.error('PR13 preispitivanje Na dvije fronte nije uspjelo:', red.igracId, greska);
    }
  }
  return poIgracu;
}

/** Obrađuje već spremljene dokaze. Prazan partijaId uzima cijeli neobrađeni red, ograničeno. */
export async function obradiNeobradeneTop10Dokaze(
  opcije: { partijaId?: string | null; limit?: number; preispitajParove?: boolean } = {},
): Promise<Map<string, ObavijestOtkljucanogDostignuca[]>> {
  const partijaId = opcije.partijaId ?? null;
  const igraciNaRedu = await igraciSNeobradenim(partijaId, opcije.limit ?? 100);
  const poIgracu = new Map<string, ObavijestOtkljucanogDostignuca[]>();
  for (const igracId of igraciNaRedu) {
    try {
      const obavijesti = await obradiIgraca(igracId, partijaId);
      if (obavijesti.length > 0) poIgracu.set(igracId, obavijesti);
    } catch (greska) {
      console.error('Obrada Top 10 dokaza nije uspjela:', igracId, greska);
    }
  }

  // HINT PR13: nakon redovne obrade, jednokratno pokrij već obrađene Troboj parove.
  // Za partija-scoped pozive (živi završetak) preskoči — pairing već vidi sve formate.
  if (opcije.preispitajParove !== false && partijaId == null) {
    const prijelaz = await preispitajParoveNaDvijeFronte({ limit: opcije.limit ?? 200 });
    for (const [igracId, obavijesti] of prijelaz) {
      const postojece = poIgracu.get(igracId) ?? [];
      poIgracu.set(igracId, [...postojece, ...obavijesti]);
    }
  }
  return poIgracu;
}
