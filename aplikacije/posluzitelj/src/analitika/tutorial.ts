/**
 * Trajna analitika onboarding tutoriala.
 * Odvojena od javnih ljestvica i eliminacije_po_rijeci; bez PII.
 */
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import { TUTORIAL_VERZIJA } from 'zajednicko';
import { baza } from '../baza/klijent.js';
import { analitikaTutoriala, type KoraciAnalitikeTutoriala } from '../baza/shema.js';
import { pocetakDanaZagrebUtc } from './otvaranja.js';
import { uRedAnalitike } from './red-upisa.js';
import {
  nastavakUProzoru,
  odlukaUpisaKrajaTutoriala,
  sazetakVremenaDoPrveIgre,
  trajanjeDoPrveIgreSec,
  trajanjeSecOdPocetka,
} from './tutorial-sazetak.js';

export type UredjajTutoriala = 'desktop' | 'mobile' | 'nepoznato';
export type IshodTutoriala = 'win' | 'loss' | 'surrender' | 'abandoned';
export type KontekstPrveIgre = 'javna' | 'privatna' | 'trening' | 'izazov';

export interface PocetakTutoriala {
  partijaId: string;
  igracId: string;
  gost: boolean;
  zapocetoU: Date;
  uredjaj?: UredjajTutoriala;
}

export interface KrajTutoriala {
  partijaId: string;
  zavrsenoU: Date;
  ishod: IshodTutoriala;
  trajanjeSec: number;
  poteziIgraca: number;
  ukupnoPoteza: number;
  botoviIspali: number;
  nevaljaniPokusaji: number;
  prvaRijecSec: number | null;
  zadnjiKorak?: string | null;
  pomocKoristena?: boolean;
  pomocIzbacilaBota?: boolean | null;
}

export interface KlijentskiDogadjajTutoriala {
  partijaId: string;
  igracId: string;
  uredjaj?: UredjajTutoriala;
  zadnjiKorak?: string;
  korak?: string;
  akcija?: 'viewed' | 'completed';
  trajanjeKorakaSec?: number;
  predajaBlokirana?: boolean;
  pomocKoristena?: boolean;
  pomocIzbacilaBota?: boolean;
  poteziIgraca?: number;
  trajanjeSec?: number;
  odustao?: boolean;
}

function ograniceniUredjaj(vrijednost: string | undefined): UredjajTutoriala | undefined {
  if (vrijednost === 'desktop' || vrijednost === 'mobile' || vrijednost === 'nepoznato') return vrijednost;
  return undefined;
}

export async function upsertPocetakTutoriala(zapis: PocetakTutoriala): Promise<void> {
  const upis = baza
    .insert(analitikaTutoriala)
    .values({
      partijaId: zapis.partijaId,
      igracId: zapis.igracId,
      gost: zapis.gost,
      verzija: TUTORIAL_VERZIJA,
      zapocetoU: zapis.zapocetoU,
      uredjaj: zapis.uredjaj ?? 'nepoznato',
    });
  if (zapis.uredjaj) {
    await upis.onConflictDoUpdate({
      target: analitikaTutoriala.partijaId,
      set: { uredjaj: zapis.uredjaj },
    });
    return;
  }
  await upis.onConflictDoNothing();
}

export async function upsertKrajTutoriala(zapis: KrajTutoriala): Promise<void> {
  const [postojeci] = await baza
    .select({
      ishod: analitikaTutoriala.ishod,
      zavrsenoU: analitikaTutoriala.zavrsenoU,
      zapocetoU: analitikaTutoriala.zapocetoU,
    })
    .from(analitikaTutoriala)
    .where(eq(analitikaTutoriala.partijaId, zapis.partijaId))
    .limit(1);
  if (!postojeci) return;

  const odluka = odlukaUpisaKrajaTutoriala({
    postojeciIshod: postojeci.ishod,
    postojeciZavrsenoU: postojeci.zavrsenoU,
    noviIshod: zapis.ishod,
  });
  if (odluka === 'odbij') return;

  const trajanjeSec = odluka === 'prepisi-abandoned'
    ? trajanjeSecOdPocetka(postojeci.zapocetoU, zapis.zavrsenoU)
    : Math.max(0, Math.round(zapis.trajanjeSec));

  await baza
    .update(analitikaTutoriala)
    .set({
      zavrsenoU: zapis.zavrsenoU,
      ishod: zapis.ishod,
      trajanjeSec,
      poteziIgraca: Math.max(0, zapis.poteziIgraca),
      ukupnoPoteza: Math.max(0, zapis.ukupnoPoteza),
      botoviIspali: Math.max(0, zapis.botoviIspali),
      nevaljaniPokusaji: Math.max(0, zapis.nevaljaniPokusaji),
      prvaRijecSec: zapis.prvaRijecSec,
      ...(zapis.zadnjiKorak ? { zadnjiKorak: zapis.zadnjiKorak } : {}),
      ...(zapis.pomocKoristena ? { pomocKoristena: true } : {}),
      ...(zapis.pomocIzbacilaBota != null ? { pomocIzbacilaBota: zapis.pomocIzbacilaBota } : {}),
    })
    .where(and(
      eq(analitikaTutoriala.partijaId, zapis.partijaId),
      zapis.ishod === 'abandoned'
        ? isNull(analitikaTutoriala.zavrsenoU)
        : sql`(${analitikaTutoriala.zavrsenoU} is null or ${analitikaTutoriala.ishod} = 'abandoned')`,
    ));
}

export async function primijeniKlijentskiDogadjajTutoriala(dogadaj: KlijentskiDogadjajTutoriala): Promise<boolean> {
  const [postojeci] = await baza
    .select()
    .from(analitikaTutoriala)
    .where(and(
      eq(analitikaTutoriala.partijaId, dogadaj.partijaId),
      eq(analitikaTutoriala.igracId, dogadaj.igracId),
    ))
    .limit(1);
  if (!postojeci) return false;

  const koraci: KoraciAnalitikeTutoriala = { ...(postojeci.koraci ?? {}) };
  if (dogadaj.korak) {
    const prethodni = koraci[dogadaj.korak] ?? {};
    koraci[dogadaj.korak] = {
      ...prethodni,
      pregledan: dogadaj.akcija === 'viewed' ? true : prethodni.pregledan,
      dovrsen: dogadaj.akcija === 'completed' ? true : prethodni.dovrsen,
      trajanjeSec: dogadaj.trajanjeKorakaSec ?? prethodni.trajanjeSec,
    };
  }

  const uredjaj = ograniceniUredjaj(dogadaj.uredjaj);
  await baza
    .update(analitikaTutoriala)
    .set({
      ...(uredjaj && uredjaj !== 'nepoznato' ? { uredjaj } : {}),
      ...(dogadaj.zadnjiKorak ? { zadnjiKorak: dogadaj.zadnjiKorak } : {}),
      ...(dogadaj.korak ? { koraci } : {}),
      ...(dogadaj.predajaBlokirana === true
        ? { predajeBlokirane: sql`${analitikaTutoriala.predajeBlokirane} + 1` }
        : {}),
      ...(dogadaj.predajaBlokirana === false
        ? { predajeDopustene: sql`${analitikaTutoriala.predajeDopustene} + 1` }
        : {}),
      ...(dogadaj.pomocKoristena ? { pomocKoristena: true } : {}),
    })
    .where(and(
      eq(analitikaTutoriala.partijaId, dogadaj.partijaId),
      eq(analitikaTutoriala.igracId, dogadaj.igracId),
    ));

  if (dogadaj.odustao && !postojeci.zavrsenoU) {
    const sada = new Date();
    const trajanje = dogadaj.trajanjeSec
      ?? Math.max(0, Math.round((sada.getTime() - postojeci.zapocetoU.getTime()) / 1000));
    await upsertKrajTutoriala({
      partijaId: dogadaj.partijaId,
      zavrsenoU: sada,
      ishod: 'abandoned',
      trajanjeSec: trajanje,
      poteziIgraca: dogadaj.poteziIgraca ?? postojeci.poteziIgraca,
      ukupnoPoteza: postojeci.ukupnoPoteza,
      botoviIspali: postojeci.botoviIspali,
      nevaljaniPokusaji: postojeci.nevaljaniPokusaji,
      prvaRijecSec: postojeci.prvaRijecSec,
      zadnjiKorak: dogadaj.zadnjiKorak ?? postojeci.zadnjiKorak,
    });
  }
  return true;
}

export async function zabiljeziPrvuStvarnuIgru(ulaz: {
  igracId: string;
  kontekst: KontekstPrveIgre;
  pocetakU: Date;
}): Promise<void> {
  const [najnoviji] = await baza
    .select({
      partijaId: analitikaTutoriala.partijaId,
      zavrsenoU: analitikaTutoriala.zavrsenoU,
      prvaStvarnaIgraU: analitikaTutoriala.prvaStvarnaIgraU,
    })
    .from(analitikaTutoriala)
    .where(and(
      eq(analitikaTutoriala.igracId, ulaz.igracId),
      inArray(analitikaTutoriala.ishod, ['win', 'loss', 'surrender']),
      isNotNull(analitikaTutoriala.zavrsenoU),
    ))
    .orderBy(desc(analitikaTutoriala.zavrsenoU))
    .limit(1);
  if (!najnoviji?.zavrsenoU || najnoviji.prvaStvarnaIgraU) return;
  if (najnoviji.zavrsenoU.getTime() > ulaz.pocetakU.getTime()) return;

  await baza
    .update(analitikaTutoriala)
    .set({
      prvaStvarnaIgraU: ulaz.pocetakU,
      prvaStvarnaIgraKontekst: ulaz.kontekst,
    })
    .where(and(
      eq(analitikaTutoriala.partijaId, najnoviji.partijaId),
      isNull(analitikaTutoriala.prvaStvarnaIgraU),
    ));
}

export async function zabiljeziRacunNakonTutoriala(igracId: string, kada = new Date()): Promise<void> {
  await baza
    .update(analitikaTutoriala)
    .set({ racunNakonU: kada })
    .where(and(
      eq(analitikaTutoriala.igracId, igracId),
      eq(analitikaTutoriala.gost, true),
      isNull(analitikaTutoriala.racunNakonU),
      sql`${analitikaTutoriala.ishod} in ('win', 'loss', 'surrender')`,
    ));
}

export function zabiljeziPocetakTutoriala(zapis: PocetakTutoriala): void {
  uRedAnalitike(() => upsertPocetakTutoriala(zapis), 'tutorial-pocetak');
}

export function zabiljeziKrajTutoriala(zapis: KrajTutoriala): void {
  uRedAnalitike(() => upsertKrajTutoriala(zapis), 'tutorial-kraj');
}

export function zabiljeziKlijentskiDogadjajTutoriala(dogadaj: KlijentskiDogadjajTutoriala): void {
  uRedAnalitike(async () => {
    await primijeniKlijentskiDogadjajTutoriala(dogadaj);
  }, 'tutorial-klijent');
}

export function zabiljeziPrvuStvarnuIgruAnalitike(ulaz: {
  igracId: string;
  kontekst: KontekstPrveIgre;
  pocetakU: Date;
}): void {
  uRedAnalitike(() => zabiljeziPrvuStvarnuIgru(ulaz), 'tutorial-prva-igra');
}

export function zabiljeziRacunNakonTutorialaAnalitike(igracId: string): void {
  uRedAnalitike(() => zabiljeziRacunNakonTutoriala(igracId), 'tutorial-racun');
}

function prosjek(zbroj: number, broj: number): number | null {
  if (broj <= 0) return null;
  return Math.round((zbroj / broj) * 10) / 10;
}

export async function agregirajStatistikuTutoriala(opcije: { odDan: string; doDan: string }) {
  const od = pocetakDanaZagrebUtc(opcije.odDan);
  const doGranica = pocetakDanaZagrebUtc((() => {
    const bazaDatuma = new Date(`${opcije.doDan}T12:00:00.000Z`);
    bazaDatuma.setUTCDate(bazaDatuma.getUTCDate() + 1);
    return bazaDatuma.toISOString().slice(0, 10);
  })());

  const redovi = await baza
    .select()
    .from(analitikaTutoriala)
    .where(and(
      gte(analitikaTutoriala.zapocetoU, od),
      lt(analitikaTutoriala.zapocetoU, doGranica),
    ));

  const zapoceti = redovi.length;
  const zavrseni = redovi.filter((red) => red.ishod === 'win' || red.ishod === 'loss' || red.ishod === 'surrender');
  const pobjede = zavrseni.filter((red) => red.ishod === 'win').length;
  const odustali = redovi.filter((red) => red.ishod === 'abandoned');
  const desktop = redovi.filter((red) => red.uredjaj === 'desktop').length;
  const mobile = redovi.filter((red) => red.uredjaj === 'mobile').length;

  const dropoff: Record<string, number> = {};
  for (const red of odustali) {
    const korak = red.zadnjiKorak ?? 'nepoznato';
    dropoff[korak] = (dropoff[korak] ?? 0) + 1;
  }

  const nastavak = (granicaMs: number) => redovi.filter((red) => nastavakUProzoru({
    ishod: red.ishod,
    zavrsenoU: red.zavrsenoU,
    prvaStvarnaIgraU: red.prvaStvarnaIgraU,
    granicaMs,
  })).length;

  const zbrojTrajanja = zavrseni.reduce((zbroj, red) => zbroj + (red.trajanjeSec ?? 0), 0);
  const zbrojPoteza = zavrseni.reduce((zbroj, red) => zbroj + red.poteziIgraca, 0);
  const trajanjaDoPrveIgre = redovi
    .map((red) => trajanjeDoPrveIgreSec({
      ishod: red.ishod,
      zavrsenoU: red.zavrsenoU,
      prvaStvarnaIgraU: red.prvaStvarnaIgraU,
    }))
    .filter((sekunde): sekunde is number => sekunde != null);

  return {
    zapoceti,
    zavrseni: zavrseni.length,
    odustali: odustali.length,
    stopaZavrsetka: zapoceti === 0 ? null : Math.round((zavrseni.length / zapoceti) * 1000) / 10,
    pobjede,
    porazi: zavrseni.filter((red) => red.ishod === 'loss').length,
    predaje: zavrseni.filter((red) => red.ishod === 'surrender').length,
    stopaPobjede: zavrseni.length === 0 ? null : Math.round((pobjede / zavrseni.length) * 1000) / 10,
    prosjecnoTrajanjeSec: prosjek(zbrojTrajanja, zavrseni.length),
    prosjecniPotezi: prosjek(zbrojPoteza, zavrseni.length),
    desktop,
    mobile,
    nepoznatUredjaj: redovi.filter((red) => red.uredjaj === 'nepoznato').length,
    odustajanjePoKoraku: dropoff,
    nastavakIstaSesija: nastavak(30 * 60 * 1000),
    nastavak24h: nastavak(24 * 60 * 60 * 1000),
    nastavak7d: nastavak(7 * 24 * 60 * 60 * 1000),
    racuniNakonTutoriala: redovi.filter((red) => red.racunNakonU).length,
    vrijemeDoPrveIgre: sazetakVremenaDoPrveIgre(trajanjaDoPrveIgre),
  };
}
