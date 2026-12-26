import {
  grafemi,
  kolekcijskiKljucGrupe,
  osnovnaRijecIzGrupe,
  PRAGOVI_DULJINE,
} from 'zajednicko';

export type CursorKolekcije = { rijec: string; kljuc?: string };

export interface StavkaKolekcije {
  kljuc: string;
  rijec: string;
}

export interface StranicaKolekcije {
  rijeci: string[];
  imaJos: boolean;
  sljedeciCursor: CursorKolekcije | null;
}

export type SortStavkiKolekcije = 'najnovije' | 'abecedno' | 'najrjedje';
export type FilterRijetkostiKolekcije =
  | 'sve'
  | 'rijetka'
  | 'srednje_rijetka'
  | 'jako_rijetka'
  | 'nije_rijetka';
export type FilterDuljineKolekcije = 'sve' | 'duga' | 'srednje_duga' | 'jako_duga';
export type RijetkostStavkeKolekcije = 'rijetka' | 'srednje_rijetka' | 'jako_rijetka';

export const KATEGORIJE_STAVKI_KOLEKCIJE = [
  'osnovne',
  'vlastita_imena',
  'duge',
  'srednjeDuge',
  'jakoDuge',
  'rijetke',
  'srednjeRijetke',
  'jakoRijetke',
  'imenica',
  'glagol',
  'pridjev_prilog',
  'zamjenica',
  'broj',
  'prijedlog',
  'veznik',
  'cestica',
  'uzvik',
] as const;

export type KategorijaStavkiKolekcije = (typeof KATEGORIJE_STAVKI_KOLEKCIJE)[number];

export interface SirovaGrupaKolekcije {
  grupa: string;
  tier: number | null;
  otkljucano: Date;
}

export interface StavkaPregledaKolekcije {
  kljuc: string;
  rijec: string;
  vrsta: string;
  otkljucano: Date;
  tier: number | null;
  brojGrafema: number;
}

export interface FilteriStavkiKolekcije {
  kategorija: KategorijaStavkiKolekcije | null;
  rijetkost: FilterRijetkostiKolekcije;
  duljina: FilterDuljineKolekcije;
  q: string;
  sort: SortStavkiKolekcije;
  dopustiVlastitaImena: boolean;
}

export type CursorStavkiKolekcije =
  | { sort: 'abecedno'; rijec: string; kljuc: string }
  | { sort: 'najnovije'; otkljucano: string; kljuc: string }
  | { sort: 'najrjedje'; tier: number | null; rijec: string; kljuc: string };

export interface StavkaOdgovoraKolekcije {
  kljuc: string;
  rijec: string;
  vrsta: string;
  otkljucano: string;
  rijetkost: RijetkostStavkeKolekcije | null;
  brojGrafema: number;
  novo: boolean;
}

export interface StranicaStavkiKolekcije {
  stavke: StavkaOdgovoraKolekcije[];
  imaJos: boolean;
  sljedeciCursor: CursorStavkiKolekcije | null;
  ukupnoFiltrirano: number;
}

const SAT_MS = 60 * 60 * 1000;
export const PRAG_NOVE_RIJECI_MS = 24 * SAT_MS;

function usporediHr(lijevo: string, desno: string): number {
  return lijevo.localeCompare(desno, 'hr');
}

function jeNakonCursora(stavka: StavkaKolekcije, cursor: CursorKolekcije): boolean {
  const rijeci = usporediHr(stavka.rijec, cursor.rijec);
  if (rijeci !== 0) return rijeci > 0;
  if (!cursor.kljuc) return false;
  return usporediHr(stavka.kljuc, cursor.kljuc) > 0;
}

/** Stranica jedinstvenih kolekcijskih stavki. Poredak: hrvatska riječ, zatim ključ. */
export function stranicaKolekcije(
  stavke: readonly StavkaKolekcije[],
  limit: number,
  cursor: CursorKolekcije | null,
): StranicaKolekcije {
  const poredane = [...stavke].sort((a, b) => {
    const rijeci = usporediHr(a.rijec, b.rijec);
    return rijeci !== 0 ? rijeci : usporediHr(a.kljuc, b.kljuc);
  });
  const filtrirane = cursor ? poredane.filter((stavka) => jeNakonCursora(stavka, cursor)) : poredane;
  const stranica = filtrirane.slice(0, limit + 1);
  const imaJos = stranica.length > limit;
  const prikazane = imaJos ? stranica.slice(0, limit) : stranica;
  const zadnja = prikazane.at(-1);
  return {
    rijeci: prikazane.map((stavka) => stavka.rijec),
    imaJos,
    sljedeciCursor: imaJos && zadnja ? { rijec: zadnja.rijec, kljuc: zadnja.kljuc } : null,
  };
}

export function rijetkostIzTiera(tier: number | null): RijetkostStavkeKolekcije | null {
  if (tier === 0) return 'jako_rijetka';
  if (tier === 1) return 'srednje_rijetka';
  if (tier === 2) return 'rijetka';
  return null;
}

function rjedjiTier(lijevi: number | null, desni: number | null): number | null {
  if (lijevi === null) return desni;
  if (desni === null) return lijevi;
  return Math.min(lijevi, desni);
}

function kljucRijetkosti(tier: number | null): number {
  return tier === null ? 99 : tier;
}

/** Spaja stupnjeve pridjeva/priloga; `otkljucano` je najnoviji, `tier` najrjeđi. */
export function spojiStavkeKolekcije(
  retci: readonly SirovaGrupaKolekcije[],
  dopustiVlastitaImena: boolean,
): StavkaPregledaKolekcije[] {
  const mapa = new Map<string, StavkaPregledaKolekcije>();
  for (const redak of retci) {
    const kljuc = kolekcijskiKljucGrupe(redak.grupa);
    const vrsta = kljuc.split(':')[0] ?? 'ostalo';
    if (!dopustiVlastitaImena && vrsta === 'vlastito_ime') continue;
    const rijec = osnovnaRijecIzGrupe(kljuc);
    const postojeca = mapa.get(kljuc);
    if (!postojeca) {
      mapa.set(kljuc, {
        kljuc,
        rijec,
        vrsta,
        otkljucano: redak.otkljucano,
        tier: redak.tier,
        brojGrafema: grafemi(rijec).length,
      });
      continue;
    }
    if (redak.otkljucano.getTime() > postojeca.otkljucano.getTime()) {
      postojeca.otkljucano = redak.otkljucano;
    }
    postojeca.tier = rjedjiTier(postojeca.tier, redak.tier);
  }
  return [...mapa.values()];
}

function odgovaraKategoriji(stavka: StavkaPregledaKolekcije, kategorija: KategorijaStavkiKolekcije | null): boolean {
  if (!kategorija) return true;
  if (kategorija === 'osnovne') return stavka.vrsta !== 'vlastito_ime';
  if (kategorija === 'vlastita_imena') return stavka.vrsta === 'vlastito_ime';
  if (kategorija === 'pridjev_prilog') return stavka.vrsta === 'pridjev' || stavka.vrsta === 'prilog';
  if (kategorija === 'duge') return stavka.brojGrafema >= PRAGOVI_DULJINE.duga;
  if (kategorija === 'srednjeDuge') return stavka.brojGrafema >= PRAGOVI_DULJINE.srednjeDuga;
  if (kategorija === 'jakoDuge') return stavka.brojGrafema >= PRAGOVI_DULJINE.jakoDuga;
  if (kategorija === 'rijetke') return stavka.tier === 2;
  if (kategorija === 'srednjeRijetke') return stavka.tier === 1;
  if (kategorija === 'jakoRijetke') return stavka.tier === 0;
  return stavka.vrsta === kategorija;
}

function odgovaraRijetkosti(stavka: StavkaPregledaKolekcije, rijetkost: FilterRijetkostiKolekcije): boolean {
  if (rijetkost === 'sve') return true;
  if (rijetkost === 'nije_rijetka') return stavka.tier === null;
  return rijetkostIzTiera(stavka.tier) === rijetkost;
}

function odgovaraDuljini(stavka: StavkaPregledaKolekcije, duljina: FilterDuljineKolekcije): boolean {
  if (duljina === 'sve') return true;
  if (duljina === 'jako_duga') return stavka.brojGrafema >= PRAGOVI_DULJINE.jakoDuga;
  if (duljina === 'srednje_duga') {
    return stavka.brojGrafema >= PRAGOVI_DULJINE.srednjeDuga && stavka.brojGrafema < PRAGOVI_DULJINE.jakoDuga;
  }
  return stavka.brojGrafema >= PRAGOVI_DULJINE.duga && stavka.brojGrafema < PRAGOVI_DULJINE.srednjeDuga;
}

function odgovaraPretrazi(stavka: StavkaPregledaKolekcije, q: string): boolean {
  const cisti = q.trim().toLocaleLowerCase('hr-HR');
  if (!cisti) return true;
  return stavka.rijec.toLocaleLowerCase('hr-HR').includes(cisti);
}

function usporediStavke(
  lijeva: StavkaPregledaKolekcije,
  desna: StavkaPregledaKolekcije,
  sort: SortStavkiKolekcije,
): number {
  if (sort === 'najnovije') {
    const vrijeme = desna.otkljucano.getTime() - lijeva.otkljucano.getTime();
    return vrijeme !== 0 ? vrijeme : usporediHr(lijeva.kljuc, desna.kljuc);
  }
  if (sort === 'najrjedje') {
    const rijetkost = kljucRijetkosti(lijeva.tier) - kljucRijetkosti(desna.tier);
    if (rijetkost !== 0) return rijetkost;
  }
  const rijeci = usporediHr(lijeva.rijec, desna.rijec);
  return rijeci !== 0 ? rijeci : usporediHr(lijeva.kljuc, desna.kljuc);
}

function jeNakonCursoraStavke(
  stavka: StavkaPregledaKolekcije,
  cursor: CursorStavkiKolekcije,
): boolean {
  if (cursor.sort === 'najnovije') {
    const cursorVrijeme = Date.parse(cursor.otkljucano);
    const stavkaVrijeme = stavka.otkljucano.getTime();
    if (stavkaVrijeme !== cursorVrijeme) return stavkaVrijeme < cursorVrijeme;
    return usporediHr(stavka.kljuc, cursor.kljuc) > 0;
  }
  if (cursor.sort === 'najrjedje') {
    const rijetkost = kljucRijetkosti(stavka.tier) - kljucRijetkosti(cursor.tier);
    if (rijetkost !== 0) return rijetkost > 0;
  }
  const rijeci = usporediHr(stavka.rijec, cursor.rijec);
  if (rijeci !== 0) return rijeci > 0;
  return usporediHr(stavka.kljuc, cursor.kljuc) > 0;
}

function cursorIzStavke(stavka: StavkaPregledaKolekcije, sort: SortStavkiKolekcije): CursorStavkiKolekcije {
  if (sort === 'najnovije') {
    return { sort, otkljucano: stavka.otkljucano.toISOString(), kljuc: stavka.kljuc };
  }
  if (sort === 'najrjedje') {
    return { sort, tier: stavka.tier, rijec: stavka.rijec, kljuc: stavka.kljuc };
  }
  return { sort: 'abecedno', rijec: stavka.rijec, kljuc: stavka.kljuc };
}

export function jeSortStavkiKolekcije(vrijednost: string | undefined): vrijednost is SortStavkiKolekcije {
  return vrijednost === 'najnovije' || vrijednost === 'abecedno' || vrijednost === 'najrjedje';
}

export function jeFilterRijetkostiKolekcije(
  vrijednost: string | undefined,
): vrijednost is FilterRijetkostiKolekcije {
  return (
    vrijednost === 'sve'
    || vrijednost === 'rijetka'
    || vrijednost === 'srednje_rijetka'
    || vrijednost === 'jako_rijetka'
    || vrijednost === 'nije_rijetka'
  );
}

export function jeFilterDuljineKolekcije(vrijednost: string | undefined): vrijednost is FilterDuljineKolekcije {
  return vrijednost === 'sve' || vrijednost === 'duga' || vrijednost === 'srednje_duga' || vrijednost === 'jako_duga';
}

export function jeKategorijaStavkiKolekcije(
  vrijednost: string | undefined,
): vrijednost is KategorijaStavkiKolekcije {
  return Boolean(vrijednost && (KATEGORIJE_STAVKI_KOLEKCIJE as readonly string[]).includes(vrijednost));
}

/** Strogo dekodira cursor; `null` znači neispravan zapis. */
export function dekodirajCursorStavki(
  vrijednost: string,
  ocekivaniSort: SortStavkiKolekcije,
): CursorStavkiKolekcije | null {
  try {
    const parsed = JSON.parse(Buffer.from(vrijednost, 'base64url').toString('utf8')) as Partial<CursorStavkiKolekcije> & {
      kljuc?: unknown;
      rijec?: unknown;
      otkljucano?: unknown;
      tier?: unknown;
      sort?: unknown;
    };
    if (!parsed || typeof parsed !== 'object' || parsed.sort !== ocekivaniSort) return null;
    if (typeof parsed.kljuc !== 'string' || parsed.kljuc.length === 0) return null;
    if (ocekivaniSort === 'najnovije') {
      if (typeof parsed.otkljucano !== 'string' || Number.isNaN(Date.parse(parsed.otkljucano))) return null;
      return { sort: 'najnovije', otkljucano: parsed.otkljucano, kljuc: parsed.kljuc };
    }
    if (typeof parsed.rijec !== 'string' || parsed.rijec.length === 0) return null;
    if (ocekivaniSort === 'najrjedje') {
      if (parsed.tier !== null && parsed.tier !== 0 && parsed.tier !== 1 && parsed.tier !== 2) return null;
      return { sort: 'najrjedje', tier: parsed.tier, rijec: parsed.rijec, kljuc: parsed.kljuc };
    }
    return { sort: 'abecedno', rijec: parsed.rijec, kljuc: parsed.kljuc };
  } catch {
    return null;
  }
}

export function kodirajCursorStavki(cursor: CursorStavkiKolekcije): string {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

export function stranicaStavkiKolekcije(
  stavke: readonly StavkaPregledaKolekcije[],
  filteri: FilteriStavkiKolekcije,
  limit: number,
  cursor: CursorStavkiKolekcije | null,
  sada: Date = new Date(),
): StranicaStavkiKolekcije {
  if (!filteri.dopustiVlastitaImena && filteri.kategorija === 'vlastita_imena') {
    return { stavke: [], imaJos: false, sljedeciCursor: null, ukupnoFiltrirano: 0 };
  }
  const filtrirane = stavke.filter((stavka) => (
    odgovaraKategoriji(stavka, filteri.kategorija)
    && odgovaraRijetkosti(stavka, filteri.rijetkost)
    && odgovaraDuljini(stavka, filteri.duljina)
    && odgovaraPretrazi(stavka, filteri.q)
  ));
  const poredane = [...filtrirane].sort((a, b) => usporediStavke(a, b, filteri.sort));
  const nakonCursora = cursor ? poredane.filter((stavka) => jeNakonCursoraStavke(stavka, cursor)) : poredane;
  const stranica = nakonCursora.slice(0, limit + 1);
  const imaJos = stranica.length > limit;
  const prikazane = imaJos ? stranica.slice(0, limit) : stranica;
  const zadnja = prikazane.at(-1);
  return {
    stavke: prikazane.map((stavka) => ({
      kljuc: stavka.kljuc,
      rijec: stavka.rijec,
      vrsta: stavka.vrsta,
      otkljucano: stavka.otkljucano.toISOString(),
      rijetkost: rijetkostIzTiera(stavka.tier),
      brojGrafema: stavka.brojGrafema,
      novo: sada.getTime() - stavka.otkljucano.getTime() <= PRAG_NOVE_RIJECI_MS,
    })),
    imaJos,
    sljedeciCursor: imaJos && zadnja ? cursorIzStavke(zadnja, filteri.sort) : null,
    ukupnoFiltrirano: filtrirane.length,
  };
}
