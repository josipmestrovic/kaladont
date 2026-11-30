/**
 * Agregat globalne ostvarenosti dostignuća (#194.2) uz kratki TTL cache.
 *
 * Nazivnik: registrirani (+admin) ljudi, neobrisani, s ≥1 dovršenom partijom (`dovrsene_igre`).
 * Isključeni: gosti, botovi, poznati lokalni seed nadimci (`Testni igrač …`).
 * Brojnik po (dostignuće, razina): igrači s efektivnom razinom ≥ ciljane zvjezdice
 * (max spremljene i izračunate iz brojača — isto kao profil).
 *
 * Greška agregacije: vrati posljednju valjanu snimku ili `null` (profil ostaje dostupan).
 */
import { and, eq, gte, inArray, isNull, like, not } from 'drizzle-orm';
import {
  DEFINICIJE_DOSTIGNUCA,
  jeDostignuceVidljivo,
  razinaZaGlobalnuOstvarenost,
  type BrojaciDostignucaZaIzracun,
} from 'zajednicko';
import { postotak, razinaDostignucaZaIgraca } from '../analitika/gamifikacija-pomoc.js';
import { baza } from '../baza/klijent.js';
import {
  dostignucaIgraca,
  igraci,
  napredakDostignucaIgraca,
  nizAktivnostiIgraca,
} from '../baza/shema.js';

const TTL_MS = 5 * 60 * 1000;
const PREFIKS_TESTNOG_NADIMKA = 'Testni igrač ';
/** Drizzle/PG prag za velike IN liste — jednostavni chunk bez N+1 po igraču. */
const VELICINA_CHUNKA_ID = 500;

export type SnimkaGlobalneOstvarenosti = {
  nazivnik: number;
  /** Po id: postotak (0–100) za razinu 1..max; indeks 0 nije korišten. */
  poDostignucu: ReadonlyMap<string, readonly (number | null)[]>;
  izracunatoU: number;
};

let cache: SnimkaGlobalneOstvarenosti | null = null;
let uTijeku: Promise<SnimkaGlobalneOstvarenosti | null> | null = null;

export function resetirajCacheGlobalneOstvarenostiZaTest(): void {
  cache = null;
  uTijeku = null;
}

/** Samo za testove: postavi snimku kao da je uspješno izračunata. */
export function postaviCacheGlobalneOstvarenostiZaTest(snimka: SnimkaGlobalneOstvarenosti | null): void {
  cache = snimka;
}

export async function dohvatiGlobalnuOstvarenost(
  izracunaj: () => Promise<SnimkaGlobalneOstvarenosti> = izracunajGlobalnuOstvarenost,
): Promise<SnimkaGlobalneOstvarenosti | null> {
  const sada = Date.now();
  if (cache && sada - cache.izracunatoU < TTL_MS) return cache;
  if (uTijeku) return uTijeku;
  const prethodni = cache;
  uTijeku = izracunaj()
    .then((snimka) => {
      cache = snimka;
      return snimka;
    })
    .catch((greska) => {
      console.error('Globalna ostvarenost dostignuća nije dostupna:', greska);
      return prethodni;
    })
    .finally(() => {
      uTijeku = null;
    });
  return uTijeku;
}

/** Postotak za prikazanu zvjezdicu na kartici (zaključano → 1). */
export function postotakZaPrikazKartice(
  snimka: SnimkaGlobalneOstvarenosti,
  dostignuceId: string,
  razinaIgraca: number,
): number | null {
  const razine = snimka.poDostignucu.get(dostignuceId);
  if (!razine || snimka.nazivnik <= 0) return null;
  const cilj = razinaZaGlobalnuOstvarenost(razinaIgraca);
  return razine[cilj] ?? null;
}

async function dohvatiUChunkovima<T>(
  ids: readonly string[],
  dohvati: (chunk: string[]) => Promise<T[]>,
): Promise<T[]> {
  if (ids.length === 0) return [];
  if (ids.length <= VELICINA_CHUNKA_ID) return dohvati([...ids]);
  const rezultat: T[] = [];
  for (let i = 0; i < ids.length; i += VELICINA_CHUNKA_ID) {
    rezultat.push(...await dohvati(ids.slice(i, i + VELICINA_CHUNKA_ID) as string[]));
  }
  return rezultat;
}

async function izracunajGlobalnuOstvarenost(): Promise<SnimkaGlobalneOstvarenosti> {
  const bazaIgraca = await baza
    .select({
      id: igraci.id,
      iskustvoUkupno: igraci.iskustvoUkupno,
    })
    .from(igraci)
    .where(and(
      eq(igraci.upravljac, 'covjek'),
      isNull(igraci.obrisanAt),
      inArray(igraci.vrsta, ['registriran', 'admin']),
      gte(igraci.dovrseneIgre, 1),
      not(like(igraci.nadimak, `${PREFIKS_TESTNOG_NADIMKA}%`)),
    ));

  const nazivnik = bazaIgraca.length;
  const vidljive = DEFINICIJE_DOSTIGNUCA.filter((d) => jeDostignuceVidljivo(d.id));
  const praznaMapa = new Map(
    vidljive.map((d) => [d.id, Array.from({ length: d.pragovi.length + 1 }, () => null as number | null)]),
  );

  if (nazivnik === 0) {
    return { nazivnik: 0, poDostignucu: praznaMapa, izracunatoU: Date.now() };
  }

  const ids = bazaIgraca.map((i) => i.id);
  const [napreci, otkljucana, nizovi] = await Promise.all([
    dohvatiUChunkovima(ids, (chunk) =>
      baza.select().from(napredakDostignucaIgraca).where(inArray(napredakDostignucaIgraca.igracId, chunk))),
    dohvatiUChunkovima(ids, (chunk) =>
      baza.select({
        igracId: dostignucaIgraca.igracId,
        dostignuceId: dostignucaIgraca.dostignuceId,
        razina: dostignucaIgraca.razina,
      }).from(dostignucaIgraca).where(inArray(dostignucaIgraca.igracId, chunk))),
    dohvatiUChunkovima(ids, (chunk) =>
      baza.select({
        igracId: nizAktivnostiIgraca.igracId,
        najboljiNiz: nizAktivnostiIgraca.najboljiNiz,
      }).from(nizAktivnostiIgraca).where(inArray(nizAktivnostiIgraca.igracId, chunk))),
  ]);

  const napredakMap = new Map(napreci.map((n) => [n.igracId, n]));
  const razineMap = new Map<string, Map<string, number>>();
  for (const r of otkljucana) {
    const m = razineMap.get(r.igracId) ?? new Map();
    m.set(r.dostignuceId, r.razina);
    razineMap.set(r.igracId, m);
  }
  const nizMap = new Map(nizovi.map((n) => [n.igracId, n.najboljiNiz]));

  const brojaciPoRazini = new Map<string, number[]>();
  for (const d of vidljive) {
    brojaciPoRazini.set(d.id, Array.from({ length: d.pragovi.length + 1 }, () => 0));
  }

  for (const igrac of bazaIgraca) {
    const spremljene = razineMap.get(igrac.id) ?? new Map<string, number>();
    const brojac = (napredakMap.get(igrac.id) ?? null) as BrojaciDostignucaZaIzracun | null;
    const najboljiNizAktivnosti = nizMap.get(igrac.id) ?? 0;
    for (const definicija of vidljive) {
      const razina = razinaDostignucaZaIgraca({
        definicija,
        iskustvoUkupno: igrac.iskustvoUkupno,
        najboljiNizAktivnosti,
        spremljenaRazina: spremljene.get(definicija.id) ?? 0,
        brojac,
      });
      const brojaci = brojaciPoRazini.get(definicija.id)!;
      for (let r = 1; r <= razina && r < brojaci.length; r += 1) {
        brojaci[r]! += 1;
      }
    }
  }

  const poDostignucu = new Map<string, readonly (number | null)[]>();
  for (const definicija of vidljive) {
    const brojaci = brojaciPoRazini.get(definicija.id)!;
    const postotci: (number | null)[] = [null];
    for (let r = 1; r <= definicija.pragovi.length; r += 1) {
      postotci[r] = postotak(brojaci[r] ?? 0, nazivnik);
    }
    poDostignucu.set(definicija.id, postotci);
  }

  return { nazivnik, poDostignucu, izracunatoU: Date.now() };
}
