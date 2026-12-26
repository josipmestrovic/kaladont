import { prvaDva, zadnjaDva } from 'zajednicko';
import {
  dohvatiIndeks,
  type IndeksiranaRijec,
  type IndeksPozadinskihRijeci,
} from './indeks-rijeci.js';
import { MRTVE_PO_POCETKU, type MrtvaPozadinskaRijec } from './mrtve-rijeci.js';
import { POSEDNA_RIJEC_KALADONT } from './rjecnik.js';

export type SlucajniBroj = () => number;
export type VrstaZavrsetka = 'kaladont' | 'mrtva_rijec' | null;

export interface StanjePozadinskePartije {
  idPartije: number;
  posljednjaRijec: string | null;
  iskoristeneRijeci: Set<string>;
  iskoristeneGrupe: Set<string>;
  brojPoteza: number;
  brojObicnih: number;
  zavrsena: boolean;
}

export interface StanjeKolonePozadine {
  stanjePartije: StanjePozadinskePartije;
  zadnjiZavrseci: string[];
  zadnjaVrstaZavrsetka: VrstaZavrsetka;
}

export interface PotezPozadine {
  rijec: string;
  pocetak: string;
  nastavak: string;
  posebnaRijec: boolean;
  vrstaZavrsetka: VrstaZavrsetka;
  idPartije: number;
  brojPoteza: number;
  zavrsavaPartiju: boolean;
}

export interface OpcijeSimulatora {
  indeks?: IndeksPozadinskihRijeci;
  mrtvePoPocetku?: ReadonlyMap<string, readonly MrtvaPozadinskaRijec[]>;
  slucajniBroj?: SlucajniBroj;
  maksimalnaDuljinaRijeci?: number;
  kolona?: StanjeKolonePozadine;
}

const MIN_OBICNIH_PRIJE_ZAVRSETKA = 2;
const COOLDOWN_ZAVRSETAKA = 8;

function zadaniSlucajni(): number {
  return Math.random();
}

function odaberi<T>(lista: readonly T[], slucajniBroj: SlucajniBroj): T | null {
  if (lista.length === 0) return null;
  const indeks = Math.floor(slucajniBroj() * lista.length);
  return lista[Math.min(indeks, lista.length - 1)] ?? null;
}

function imaSlobodnuGrupu(rijec: IndeksiranaRijec, iskoristeneGrupe: ReadonlySet<string>): boolean {
  return rijec.grupe.every((grupa) => !iskoristeneGrupe.has(grupa));
}

function oslobodiPotroseno(stanje: StanjePozadinskePartije): void {
  const zadnja = stanje.posljednjaRijec;
  stanje.iskoristeneRijeci.clear();
  stanje.iskoristeneGrupe.clear();
  if (zadnja) {
    stanje.iskoristeneRijeci.add(zadnja);
    stanje.iskoristeneGrupe.add(`oblika:${zadnja}`);
  }
}

function oznaciPotrosnju(
  stanje: StanjePozadinskePartije,
  rijec: { rijec: string; grupe: readonly string[] },
): void {
  stanje.iskoristeneRijeci.add(rijec.rijec);
  for (const grupa of rijec.grupe) stanje.iskoristeneGrupe.add(grupa);
}

function kandidatiZaNastavak(
  indeks: IndeksPozadinskihRijeci,
  nastavak: string,
  stanje: StanjePozadinskePartije,
  maksimalnaDuljinaRijeci?: number,
): IndeksiranaRijec[] {
  const baza = indeks.poPocetku.get(nastavak) ?? [];
  return baza.filter((kandidat) => {
    if (stanje.iskoristeneRijeci.has(kandidat.rijec)) return false;
    if (!imaSlobodnuGrupu(kandidat, stanje.iskoristeneGrupe)) return false;
    if (maksimalnaDuljinaRijeci !== undefined && kandidat.brojGrafema > maksimalnaDuljinaRijeci) {
      return false;
    }
    return true;
  });
}

function mrtviKandidati(
  mrtvePoPocetku: ReadonlyMap<string, readonly MrtvaPozadinskaRijec[]>,
  nastavak: string,
  stanje: StanjePozadinskePartije,
  cooldown: readonly string[],
): MrtvaPozadinskaRijec[] {
  const baza = mrtvePoPocetku.get(nastavak) ?? [];
  return baza.filter(
    (kandidat) =>
      !stanje.iskoristeneRijeci.has(kandidat.rijec) && !cooldown.includes(kandidat.rijec),
  );
}

function sansaZavrsetka(brojPoteza: number, zadnjaVrsta: VrstaZavrsetka): number {
  if (brojPoteza < MIN_OBICNIH_PRIJE_ZAVRSETKA) return 0;
  const baza = Math.min(0.34, 0.08 + (brojPoteza - MIN_OBICNIH_PRIJE_ZAVRSETKA) * 0.04);
  if (zadnjaVrsta === 'kaladont') return Math.min(0.42, baza + 0.08);
  if (zadnjaVrsta === 'mrtva_rijec') return Math.max(0.06, baza - 0.08);
  return baza;
}

function izgradiPotez(
  stanje: StanjePozadinskePartije,
  rijec: string,
  vrstaZavrsetka: VrstaZavrsetka,
): PotezPozadine {
  return {
    rijec,
    pocetak: prvaDva(rijec),
    nastavak: zadnjaDva(rijec),
    posebnaRijec: vrstaZavrsetka === 'kaladont',
    vrstaZavrsetka,
    idPartije: stanje.idPartije,
    brojPoteza: stanje.brojPoteza,
    zavrsavaPartiju: vrstaZavrsetka !== null,
  };
}

function zapamtiZavrsetak(kolona: StanjeKolonePozadine | undefined, rijec: string, vrsta: VrstaZavrsetka): void {
  if (!kolona || vrsta === null) return;
  kolona.zadnjiZavrseci = [...kolona.zadnjiZavrseci, rijec].slice(-COOLDOWN_ZAVRSETAKA);
  kolona.zadnjaVrstaZavrsetka = vrsta;
}

function odigrajZavrsnu(
  stanje: StanjePozadinskePartije,
  rijec: string,
  vrsta: Exclude<VrstaZavrsetka, null>,
  kolona?: StanjeKolonePozadine,
): PotezPozadine {
  stanje.brojPoteza += 1;
  stanje.posljednjaRijec = rijec;
  stanje.iskoristeneRijeci.add(rijec);
  stanje.zavrsena = true;
  zapamtiZavrsetak(kolona, rijec, vrsta);
  return izgradiPotez(stanje, rijec, vrsta);
}

function imaDvaUzastopnaObicna(
  indeks: IndeksPozadinskihRijeci,
  kandidat: IndeksiranaRijec,
  maksimalnaDuljinaRijeci?: number,
): boolean {
  if (kandidat.nastavak === 'ka') return false;
  const prvi = kandidatiZaNastavak(
    indeks,
    kandidat.nastavak,
    {
      idPartije: 0,
      posljednjaRijec: kandidat.rijec,
      iskoristeneRijeci: new Set([kandidat.rijec]),
      iskoristeneGrupe: new Set(kandidat.grupe),
      brojPoteza: 1,
      brojObicnih: 1,
      zavrsena: false,
    },
    maksimalnaDuljinaRijeci,
  );
  return prvi.some((sljedeci) => {
    if (sljedeci.nastavak === 'ka') {
      const drugi = (indeks.poPocetku.get('ka') ?? []).filter(
        (k) => k.rijec !== kandidat.rijec && k.rijec !== sljedeci.rijec,
      );
      return drugi.length > 0;
    }
    const drugi = (indeks.poPocetku.get(sljedeci.nastavak) ?? []).filter(
      (k) => k.rijec !== kandidat.rijec && k.rijec !== sljedeci.rijec,
    );
    return drugi.length > 0;
  });
}

export function stvoriStanjePartije(idPartije: number): StanjePozadinskePartije {
  return {
    idPartije,
    posljednjaRijec: null,
    iskoristeneRijeci: new Set(),
    iskoristeneGrupe: new Set(),
    brojPoteza: 0,
    brojObicnih: 0,
    zavrsena: false,
  };
}

export function stvoriStanjeKolone(idPartije: number): StanjeKolonePozadine {
  return {
    stanjePartije: stvoriStanjePartije(idPartije),
    zadnjiZavrseci: [],
    zadnjaVrstaZavrsetka: null,
  };
}

export function odaberiPocetnuRijec(opcije: OpcijeSimulatora = {}): IndeksiranaRijec | null {
  const indeks = opcije.indeks ?? dohvatiIndeks();
  const slucajniBroj = opcije.slucajniBroj ?? zadaniSlucajni;
  const maksimalnaDuljinaRijeci = opcije.maksimalnaDuljinaRijeci;
  const mrtve = new Set(
    [...(opcije.mrtvePoPocetku ?? MRTVE_PO_POCETKU).values()].flat().map((s) => s.rijec),
  );

  const kandidati = indeks.sve.filter((k) => {
    if (k.nastavak === 'ka') return false;
    if (mrtve.has(k.rijec)) return false;
    if (k.rijec === POSEDNA_RIJEC_KALADONT) return false;
    if (maksimalnaDuljinaRijeci !== undefined && k.brojGrafema > maksimalnaDuljinaRijeci) {
      return false;
    }
    return imaDvaUzastopnaObicna(indeks, k, maksimalnaDuljinaRijeci);
  });

  return odaberi(kandidati, slucajniBroj);
}

export function odigrajPocetniPotez(
  stanje: StanjePozadinskePartije,
  opcije: OpcijeSimulatora = {},
): PotezPozadine | null {
  if (stanje.zavrsena || stanje.posljednjaRijec !== null) return null;
  const pocetna = odaberiPocetnuRijec(opcije);
  if (!pocetna) {
    stanje.zavrsena = true;
    return null;
  }

  stanje.brojPoteza += 1;
  stanje.brojObicnih += 1;
  stanje.posljednjaRijec = pocetna.rijec;
  oznaciPotrosnju(stanje, pocetna);
  return izgradiPotez(stanje, pocetna.rijec, null);
}

function preferiraniObicni(
  kandidati: readonly IndeksiranaRijec[],
  mrtvePoPocetku: ReadonlyMap<string, readonly MrtvaPozadinskaRijec[]>,
  brojPoteza: number,
): IndeksiranaRijec[] {
  if (brojPoteza < MIN_OBICNIH_PRIJE_ZAVRSETKA) {
    const bezKa = kandidati.filter((k) => k.nastavak !== 'ka');
    return bezKa.length > 0 ? bezKa : [...kandidati];
  }
  const doKa = kandidati.filter((k) => k.nastavak === 'ka');
  if (doKa.length > 0 && brojPoteza >= 3) return doKa;
  const vodeci = kandidati.filter(
    (k) => k.nastavak === 'ka' || (mrtvePoPocetku.get(k.nastavak) ?? []).length > 0,
  );
  if (vodeci.length > 0 && brojPoteza >= 5) return vodeci;
  return [...kandidati];
}

export function odigrajSljedeciPotez(
  stanje: StanjePozadinskePartije,
  opcije: OpcijeSimulatora = {},
): PotezPozadine | null {
  if (stanje.zavrsena) return null;
  if (stanje.posljednjaRijec === null) return odigrajPocetniPotez(stanje, opcije);

  const indeks = opcije.indeks ?? dohvatiIndeks();
  const slucajniBroj = opcije.slucajniBroj ?? zadaniSlucajni;
  const maksimalnaDuljinaRijeci = opcije.maksimalnaDuljinaRijeci;
  const mrtvePoPocetku = opcije.mrtvePoPocetku ?? MRTVE_PO_POCETKU;
  const kolona = opcije.kolona;
  const cooldown = kolona?.zadnjiZavrseci ?? [];
  const nastavak = zadnjaDva(stanje.posljednjaRijec);
  const pragDosegnut = stanje.brojObicnih >= MIN_OBICNIH_PRIJE_ZAVRSETKA;
  let obicni = kandidatiZaNastavak(indeks, nastavak, stanje, maksimalnaDuljinaRijeci);
  if (obicni.length === 0) {
    oslobodiPotroseno(stanje);
    obicni = kandidatiZaNastavak(indeks, nastavak, stanje, maksimalnaDuljinaRijeci);
  }
  const mrtvi = pragDosegnut ? mrtviKandidati(mrtvePoPocetku, nastavak, stanje, cooldown) : [];

  if (nastavak === 'ka' && pragDosegnut) {
    const zadnjiJeKaladont = kolona?.zadnjaVrstaZavrsetka === 'kaladont';
    const imaAlternativu = obicni.length > 0 || mrtvi.length > 0;
    if (!(zadnjiJeKaladont && imaAlternativu && slucajniBroj() < 0.85)) {
      return odigrajZavrsnu(stanje, POSEDNA_RIJEC_KALADONT, 'kaladont', kolona);
    }
  }

  if (
    pragDosegnut &&
    mrtvi.length > 0 &&
    slucajniBroj() < sansaZavrsetka(stanje.brojPoteza, kolona?.zadnjaVrstaZavrsetka ?? null)
  ) {
    const izborMrtve = odaberi(mrtvi, slucajniBroj);
    if (izborMrtve) return odigrajZavrsnu(stanje, izborMrtve.rijec, 'mrtva_rijec', kolona);
  }

  if (nastavak === 'ka' && pragDosegnut && obicni.length === 0) {
    return odigrajZavrsnu(stanje, POSEDNA_RIJEC_KALADONT, 'kaladont', kolona);
  }

  const izbor = odaberi(preferiraniObicni(obicni, mrtvePoPocetku, stanje.brojPoteza), slucajniBroj);
  if (!izbor) {
    stanje.zavrsena = true;
    return null;
  }

  stanje.brojPoteza += 1;
  stanje.brojObicnih += 1;
  stanje.posljednjaRijec = izbor.rijec;
  oznaciPotrosnju(stanje, izbor);
  return izgradiPotez(stanje, izbor.rijec, null);
}

export function generirajPocetnePoteze(
  broj: number,
  opcije: OpcijeSimulatora = {},
  idPartije = 1,
): { stanje: StanjePozadinskePartije; potezi: PotezPozadine[]; kolona: StanjeKolonePozadine } {
  const kolona = opcije.kolona ?? stvoriStanjeKolone(idPartije);
  kolona.stanjePartije = stvoriStanjePartije(idPartije);
  const potezi: PotezPozadine[] = [];
  for (let i = 0; i < broj; i += 1) {
    if (kolona.stanjePartije.zavrsena) {
      kolona.stanjePartije = stvoriStanjePartije(idPartije + (i + 1) * 2);
    }
    const potez = odigrajSljedeciPotez(kolona.stanjePartije, { ...opcije, kolona });
    if (!potez) break;
    potezi.push(potez);
  }
  return { stanje: kolona.stanjePartije, potezi, kolona };
}

/** Deterministički generator iz cijelog broja (za testove). */
export function stvoriGeneratorIzSeeda(seed: number): SlucajniBroj {
  let stanje = seed >>> 0;
  return () => {
    stanje = (1664525 * stanje + 1013904223) >>> 0;
    return stanje / 0x100000000;
  };
}
