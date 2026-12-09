/**
 * Agregat globalne ostvarenosti dostignuća (#194.2) uz kratki TTL cache.
 *
 * Nazivnik: registrirani (+admin) ljudi, neobrisani, s ≥1 dovršenom partijom (`dovrsene_igre`).
 * Isključeni: gosti, botovi, poznati lokalni seed nadimci (`Testni igrač …`).
 * Brojnik po (dostignuće, razina): igrači s efektivnom razinom ≥ ciljane zvjezdice
 * (max spremljene i izračunate iz brojača — isto kao profil).
 * Isti prolaz računa i kumulativni udio svake XP razine (#268).
 *
 * Greška agregacije: vrati posljednju valjanu snimku ili `null` (profil ostaje dostupan).
 */
import { and, eq, gte, inArray, isNull, like, not } from 'drizzle-orm';
import { type BrojaciDostignucaZaIzracun } from 'zajednicko';
import { baza } from '../baza/klijent.js';
import {
  dostignucaIgraca,
  igraci,
  napredakDostignucaIgraca,
  nizAktivnostiIgraca,
} from '../baza/shema.js';
import {
  izracunajSnimkuGlobalneOstvarenosti,
  PREFIKS_TESTNOG_NADIMKA_GLOBALNE_OSTVARENOSTI,
  VRSTE_NAZIVNIKA_GLOBALNE_OSTVARENOSTI,
  type SnimkaGlobalneOstvarenosti,
  type UlazIgracaGlobalneOstvarenosti,
} from './globalna-ostvarenost-izracun.js';

export {
  postotakZaPrikazKartice,
  serijalizirajGlobalnuOstvarenost,
  type RedGlobalneOstvarenosti,
  type SnimkaGlobalneOstvarenosti,
} from './globalna-ostvarenost-izracun.js';

const TTL_MS = 5 * 60 * 1000;
/** Drizzle/PG prag za velike IN liste — jednostavni chunk bez N+1 po igraču. */
const VELICINA_CHUNKA_ID = 500;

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
      // Isti uvjeti kao ulaziUNazivnikGlobalneOstvarenosti.
      eq(igraci.upravljac, 'covjek'),
      isNull(igraci.obrisanAt),
      inArray(igraci.vrsta, [...VRSTE_NAZIVNIKA_GLOBALNE_OSTVARENOSTI]),
      gte(igraci.dovrseneIgre, 1),
      not(like(igraci.nadimak, `${PREFIKS_TESTNOG_NADIMKA_GLOBALNE_OSTVARENOSTI}%`)),
    ));

  if (bazaIgraca.length === 0) {
    return izracunajSnimkuGlobalneOstvarenosti([]);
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

  const ulazi: UlazIgracaGlobalneOstvarenosti[] = bazaIgraca.map((igrac) => ({
    iskustvoUkupno: igrac.iskustvoUkupno,
    najboljiNizAktivnosti: nizMap.get(igrac.id) ?? 0,
    spremljeneRazine: razineMap.get(igrac.id) ?? new Map<string, number>(),
    brojac: (napredakMap.get(igrac.id) ?? null) as BrojaciDostignucaZaIzracun | null,
  }));
  return izracunajSnimkuGlobalneOstvarenosti(ulazi);
}
