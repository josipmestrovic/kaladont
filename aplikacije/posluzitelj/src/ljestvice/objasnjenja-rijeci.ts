/**
 * Trajna objašnjenja riječi: javni join uz najopasnije i admin CRUD.
 * Javni popis i dalje filtrira aktivni rječnik; admin vidi i retke izvan top 100.
 */
import { eq, inArray } from 'drizzle-orm';
import {
  jeFilterAdminObjasnjenjaRijeci,
  jeValjanaRijecObjasnjenja,
  normalizirajObjasnjenjeRijeci,
  normalizirajRijecObjasnjenja,
  type FilterAdminObjasnjenjaRijeci,
  type IzvorObjasnjenjaRijeci,
  type StavkaAdminObjasnjenjaRijeci,
  type StavkaNajopasnijeRijeci,
} from 'zajednicko';
import { baza } from '../baza/klijent.js';
import { objasnjenjaRijeci, rijeci } from '../baza/shema.js';
import { dohvatiNajopasnijeRijeci, ocistiMemorijuNajopasnijihRijeci } from './najopasnije-rijeci.js';

export class NevaljanaRijecObjasnjenjaError extends Error {}
export class NepoznataRijecObjasnjenjaError extends Error {}
export class NemaObjasnjenjaRijeciError extends Error {}

export async function dopuniObjasnjenjaNajopasnijih(
  stavke: readonly StavkaNajopasnijeRijeci[],
): Promise<StavkaNajopasnijeRijeci[]> {
  if (stavke.length === 0) return [];
  const kljucevi = stavke.map((stavka) => stavka.rijec);
  const redci = await baza
    .select({
      rijec: objasnjenjaRijeci.rijec,
      objasnjenje: objasnjenjaRijeci.objasnjenje,
    })
    .from(objasnjenjaRijeci)
    .where(inArray(objasnjenjaRijeci.rijec, kljucevi));
  const mapa = new Map(redci.map((red) => [red.rijec, red.objasnjenje]));
  return stavke.map((stavka) => ({
    ...stavka,
    objasnjenje: mapa.get(stavka.rijec) ?? null,
  }));
}

function uAdminStavku(
  rijec: string,
  mjesto: number | null,
  brojEliminacija: number | null,
  zapis: {
    objasnjenje: string;
    izvor: IzvorObjasnjenjaRijeci;
    azuriranoU: Date;
  } | undefined,
): StavkaAdminObjasnjenjaRijeci {
  return {
    mjesto,
    rijec,
    brojEliminacija,
    objasnjenje: zapis?.objasnjenje ?? null,
    izvor: zapis?.izvor ?? null,
    azuriranoU: zapis?.azuriranoU.toISOString() ?? null,
    imaObjasnjenje: !!zapis,
  };
}

export async function popisAdminObjasnjenjaRijeci(opcije: {
  filter?: string | null;
  q?: string | null;
}): Promise<StavkaAdminObjasnjenjaRijeci[]> {
  const filter: FilterAdminObjasnjenjaRijeci = jeFilterAdminObjasnjenjaRijeci(opcije.filter)
    ? opcije.filter
    : 'sve';
  const upit = (opcije.q ?? '').normalize('NFC').trim().toLowerCase();

  const top = await dohvatiNajopasnijeRijeci();
  const sviZapisi = await baza
    .select({
      rijec: objasnjenjaRijeci.rijec,
      objasnjenje: objasnjenjaRijeci.objasnjenje,
      izvor: objasnjenjaRijeci.izvor,
      azuriranoU: objasnjenjaRijeci.azuriranoU,
    })
    .from(objasnjenjaRijeci);
  const mapa = new Map(sviZapisi.map((zapis) => [zapis.rijec, zapis]));
  const uTopu = new Set(top.map((stavka) => stavka.rijec));

  const redci: StavkaAdminObjasnjenjaRijeci[] = top.map((stavka) =>
    uAdminStavku(stavka.rijec, stavka.mjesto, stavka.brojEliminacija, mapa.get(stavka.rijec)),
  );
  const izvan = sviZapisi
    .filter((zapis) => !uTopu.has(zapis.rijec))
    .sort((a, b) => a.rijec.localeCompare(b.rijec, 'hr'))
    .map((zapis) => uAdminStavku(zapis.rijec, null, null, zapis));
  redci.push(...izvan);

  return redci.filter((stavka) => {
    if (upit && !stavka.rijec.includes(upit) && !(stavka.objasnjenje ?? '').toLowerCase().includes(upit)) {
      return false;
    }
    if (filter === 'bez') return !stavka.imaObjasnjenje;
    if (filter === 'llm_nacrt') return stavka.izvor === 'llm_nacrt';
    if (filter === 'admin') return stavka.izvor === 'admin';
    return true;
  });
}

async function rijecPostojiURjecniku(rijec: string): Promise<boolean> {
  const [red] = await baza
    .select({ rijec: rijeci.rijec })
    .from(rijeci)
    .where(eq(rijeci.rijec, rijec))
    .limit(1);
  return !!red;
}

export async function spremiAdminObjasnjenjeRijeci(ulaz: {
  rijecSirova: string;
  objasnjenjeSirovo: unknown;
  adminId: string;
}): Promise<StavkaAdminObjasnjenjaRijeci> {
  const rijec = normalizirajRijecObjasnjenja(ulaz.rijecSirova);
  if (!jeValjanaRijecObjasnjenja(rijec)) {
    throw new NevaljanaRijecObjasnjenjaError('Riječ nije valjanog oblika.');
  }
  const objasnjenje = normalizirajObjasnjenjeRijeci(ulaz.objasnjenjeSirovo);
  if (!objasnjenje) {
    throw new NevaljanaRijecObjasnjenjaError('Objašnjenje mora imati 1–400 znakova bez HTML oznaka.');
  }
  if (!(await rijecPostojiURjecniku(rijec))) {
    throw new NepoznataRijecObjasnjenjaError('Riječ nije u rječniku.');
  }

  const sada = new Date();
  await baza
    .insert(objasnjenjaRijeci)
    .values({
      rijec,
      objasnjenje,
      izvor: 'admin',
      azuriranoU: sada,
      azuriraoIgracId: ulaz.adminId,
    })
    .onConflictDoUpdate({
      target: objasnjenjaRijeci.rijec,
      set: {
        objasnjenje,
        izvor: 'admin',
        azuriranoU: sada,
        azuriraoIgracId: ulaz.adminId,
      },
    });
  ocistiMemorijuNajopasnijihRijeci();

  const top = await dohvatiNajopasnijeRijeci();
  const uTopu = top.find((stavka) => stavka.rijec === rijec);
  return uAdminStavku(rijec, uTopu?.mjesto ?? null, uTopu?.brojEliminacija ?? null, {
    objasnjenje,
    izvor: 'admin',
    azuriranoU: sada,
  });
}

export async function obrisiAdminObjasnjenjeRijeci(rijecSirova: string): Promise<void> {
  const rijec = normalizirajRijecObjasnjenja(rijecSirova);
  if (!jeValjanaRijecObjasnjenja(rijec)) {
    throw new NevaljanaRijecObjasnjenjaError('Riječ nije valjanog oblika.');
  }
  const obrisani = await baza
    .delete(objasnjenjaRijeci)
    .where(eq(objasnjenjaRijeci.rijec, rijec))
    .returning({ rijec: objasnjenjaRijeci.rijec });
  if (obrisani.length === 0) {
    throw new NemaObjasnjenjaRijeciError('Objašnjenje za tu riječ ne postoji.');
  }
  ocistiMemorijuNajopasnijihRijeci();
}
