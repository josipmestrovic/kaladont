/**
 * Predračunati indeks nastavaka za početnik bota.
 * Grupa doprinosi prefiksu ako na njemu ima barem jedan igrivi oblik zadanog praga.
 * Runtime odabir čita brojače partije; prefiks se ne skenira po potezu.
 */
import { prvaDva, zadnjaDva } from 'zajednicko';

export type PragSigurnosti = 'g100' | 'g10' | 'g1' | 'svi';

export interface BrojNastavaka {
  g100: number;
  g10: number;
  g1: number;
  svi: number;
}

export interface OblikZaIndeksSigurnosti {
  rijec: string;
  prvaDva: string;
  zadnjaDva: string;
  grupe: readonly string[];
  frekvencija: number;
}

export interface ZapisOblikaSigurnosti {
  rijec: string;
  prvaDva: string;
  zadnjaDva: string;
  grupe: readonly string[];
  frekvencija: number;
}

const PRAZAN_BROJ: BrojNastavaka = { g100: 0, g10: 0, g1: 0, svi: 0 };

function prazanBroj(): BrojNastavaka {
  return { g100: 0, g10: 0, g1: 0, svi: 0 };
}

function kljuceviGrupa(rijec: string, grupe: readonly string[]): readonly string[] {
  return grupe.length === 0 ? [`rijec:${rijec}`] : grupe;
}

function dodajDoprinos(mapa: Map<string, Set<string>>, grupa: string, prefiks: string): void {
  const skup = mapa.get(grupa);
  if (skup) skup.add(prefiks);
  else mapa.set(grupa, new Set([prefiks]));
}

export class IndeksSigurnostiPocetnika {
  readonly verzijaRjecnika: number;
  readonly pocetnoPoPrefiksu: ReadonlyMap<string, BrojNastavaka>;
  private readonly zapisi: ReadonlyMap<string, ZapisOblikaSigurnosti>;
  private readonly doprinos: Readonly<Record<PragSigurnosti, ReadonlyMap<string, ReadonlySet<string>>>>;

  constructor(
    verzijaRjecnika: number,
    pocetnoPoPrefiksu: ReadonlyMap<string, BrojNastavaka>,
    zapisi: ReadonlyMap<string, ZapisOblikaSigurnosti>,
    doprinos: Readonly<Record<PragSigurnosti, ReadonlyMap<string, ReadonlySet<string>>>>,
  ) {
    this.verzijaRjecnika = verzijaRjecnika;
    this.pocetnoPoPrefiksu = pocetnoPoPrefiksu;
    this.zapisi = zapisi;
    this.doprinos = doprinos;
  }

  zapisZa(rijec: string): ZapisOblikaSigurnosti | undefined {
    return this.zapisi.get(rijec);
  }

  grupeZa(rijec: string): readonly string[] {
    const zapis = this.zapisi.get(rijec);
    if (zapis) return zapis.grupe;
    return [];
  }

  zadnjaDvaZa(rijec: string): string {
    return this.zapisi.get(rijec)?.zadnjaDva ?? zadnjaDva(rijec);
  }

  doprinosi(grupa: string, prefiks: string, prag: PragSigurnosti): boolean {
    return this.doprinos[prag].get(grupa)?.has(prefiks) ?? false;
  }

  prefiksiGrupe(grupa: string, prag: PragSigurnosti): ReadonlySet<string> {
    return this.doprinos[prag].get(grupa) ?? new Set();
  }
}

export function izgradiIndeksSigurnostiPocetnika(
  oblici: Iterable<OblikZaIndeksSigurnosti>,
  verzijaRjecnika: number,
): IndeksSigurnostiPocetnika {
  const zapisi = new Map<string, ZapisOblikaSigurnosti>();
  const doprinos: Record<PragSigurnosti, Map<string, Set<string>>> = {
    g100: new Map(),
    g10: new Map(),
    g1: new Map(),
    svi: new Map(),
  };

  for (const oblik of oblici) {
    const grupe = kljuceviGrupa(oblik.rijec, oblik.grupe);
    const zapis: ZapisOblikaSigurnosti = {
      rijec: oblik.rijec,
      prvaDva: oblik.prvaDva,
      zadnjaDva: oblik.zadnjaDva,
      grupe,
      frekvencija: oblik.frekvencija,
    };
    zapisi.set(oblik.rijec, zapis);
    for (const grupa of grupe) {
      dodajDoprinos(doprinos.svi, grupa, oblik.prvaDva);
      if (oblik.frekvencija >= 1) dodajDoprinos(doprinos.g1, grupa, oblik.prvaDva);
      if (oblik.frekvencija >= 10) dodajDoprinos(doprinos.g10, grupa, oblik.prvaDva);
      if (oblik.frekvencija >= 100) dodajDoprinos(doprinos.g100, grupa, oblik.prvaDva);
    }
  }

  const pocetno = new Map<string, BrojNastavaka>();
  const povecaj = (prag: PragSigurnosti, grupaPrefiksi: Map<string, Set<string>>) => {
    for (const prefiksi of grupaPrefiksi.values()) {
      for (const prefiks of prefiksi) {
        const broj = pocetno.get(prefiks) ?? prazanBroj();
        broj[prag] += 1;
        pocetno.set(prefiks, broj);
      }
    }
  };
  povecaj('svi', doprinos.svi);
  povecaj('g1', doprinos.g1);
  povecaj('g10', doprinos.g10);
  povecaj('g100', doprinos.g100);

  return new IndeksSigurnostiPocetnika(verzijaRjecnika, pocetno, zapisi, doprinos);
}

export interface BrojaciSigurnostiPartije {
  readonly partijaId: string;
  verzijaRjecnika: number;
  vidjeneGrupe: Set<string>;
  preostalo: Map<string, BrojNastavaka>;
}

function kopirajPocetno(indeks: IndeksSigurnostiPocetnika): Map<string, BrojNastavaka> {
  const kopija = new Map<string, BrojNastavaka>();
  for (const [prefiks, broj] of indeks.pocetnoPoPrefiksu) {
    kopija.set(prefiks, { ...broj });
  }
  return kopija;
}

function smanji(broj: BrojNastavaka, prag: PragSigurnosti): void {
  broj[prag] = Math.max(0, broj[prag] - 1);
}

function primijeniGrupu(
  brojaci: BrojaciSigurnostiPartije,
  indeks: IndeksSigurnostiPocetnika,
  grupa: string,
): void {
  if (brojaci.vidjeneGrupe.has(grupa)) return;
  brojaci.vidjeneGrupe.add(grupa);
  for (const prag of ['g100', 'g10', 'g1', 'svi'] as const) {
    for (const prefiks of indeks.prefiksiGrupe(grupa, prag)) {
      const trenutno = brojaci.preostalo.get(prefiks);
      if (trenutno) smanji(trenutno, prag);
    }
  }
}

function uskladiSIndeksom(
  brojaci: BrojaciSigurnostiPartije,
  indeks: IndeksSigurnostiPocetnika,
  iskoristene: ReadonlySet<string>,
): void {
  brojaci.verzijaRjecnika = indeks.verzijaRjecnika;
  brojaci.vidjeneGrupe = new Set();
  brojaci.preostalo = kopirajPocetno(indeks);
  for (const grupa of iskoristene) primijeniGrupu(brojaci, indeks, grupa);
}

/**
 * Eksplicitni lifecycle brojača po partiji.
 * `destroy` mora ići na završetak, prekid i gašenje kontrolera.
 */
export class UpraviteljBrojacaSigurnosti {
  private readonly poPartiji = new Map<string, BrojaciSigurnostiPartije>();

  create(partijaId: string, indeks: IndeksSigurnostiPocetnika): BrojaciSigurnostiPartije {
    const brojaci: BrojaciSigurnostiPartije = {
      partijaId,
      verzijaRjecnika: indeks.verzijaRjecnika,
      vidjeneGrupe: new Set(),
      preostalo: kopirajPocetno(indeks),
    };
    this.poPartiji.set(partijaId, brojaci);
    return brojaci;
  }

  update(
    partijaId: string,
    indeks: IndeksSigurnostiPocetnika,
    iskoristene: ReadonlySet<string>,
  ): BrojaciSigurnostiPartije | undefined {
    const brojaci = this.poPartiji.get(partijaId);
    // Nakon destroy zakasnjeli update ne smije ponovno stvoriti brojače završene partije.
    if (!brojaci) return undefined;
    if (brojaci.verzijaRjecnika !== indeks.verzijaRjecnika) {
      uskladiSIndeksom(brojaci, indeks, iskoristene);
      return brojaci;
    }
    for (const grupa of iskoristene) primijeniGrupu(brojaci, indeks, grupa);
    return brojaci;
  }

  destroy(partijaId: string): void {
    this.poPartiji.delete(partijaId);
  }

  unistiSve(): void {
    this.poPartiji.clear();
  }

  dohvati(partijaId: string): BrojaciSigurnostiPartije | undefined {
    return this.poPartiji.get(partijaId);
  }

  brojAktivnih(): number {
    return this.poPartiji.size;
  }
}

export function preostaloNaPrefiksu(
  brojaci: BrojaciSigurnostiPartije,
  prefiks: string,
): BrojNastavaka {
  return brojaci.preostalo.get(prefiks) ?? PRAZAN_BROJ;
}

/**
 * Broj preostalih grupa na završetku kandidata nakon što bi kandidat potrošio svoje grupe.
 * Već potrošene grupe se ne oduzimaju ponovno. Ista grupa na `prvaDva === zadnjaDva`
 * oduzima se točno jednom.
 */
export function preostaloNakon(
  brojaci: BrojaciSigurnostiPartije,
  indeks: IndeksSigurnostiPocetnika,
  rijec: string,
  iskoristene: ReadonlySet<string>,
): BrojNastavaka {
  const kraj = indeks.zadnjaDvaZa(rijec);
  const trenutno = preostaloNaPrefiksu(brojaci, kraj);
  const rezultat: BrojNastavaka = { ...trenutno };
  const vidjene = new Set<string>();
  for (const grupa of indeks.grupeZa(rijec)) {
    if (vidjene.has(grupa)) continue;
    vidjene.add(grupa);
    if (iskoristene.has(grupa) || brojaci.vidjeneGrupe.has(grupa)) continue;
    if (indeks.doprinosi(grupa, kraj, 'g100')) smanji(rezultat, 'g100');
    if (indeks.doprinosi(grupa, kraj, 'g10')) smanji(rezultat, 'g10');
    if (indeks.doprinosi(grupa, kraj, 'g1')) smanji(rezultat, 'g1');
    if (indeks.doprinosi(grupa, kraj, 'svi')) smanji(rezultat, 'svi');
  }
  return rezultat;
}

/** Pomoć za testove i fallback kad zapis još nije u indeksu. */
export function oblikIzRjecnika(
  rijec: string,
  grupe: readonly string[],
  frekvencija: number,
): OblikZaIndeksSigurnosti {
  return {
    rijec,
    prvaDva: prvaDva(rijec),
    zadnjaDva: zadnjaDva(rijec),
    grupe,
    frekvencija,
  };
}
