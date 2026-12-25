/**
 * Početnik štedi čovjeka (#317): nakon uobičajenog odabira validira nastavke
 * i odbija mrtvo slovo, premalo nastavaka i rijetke nastavke.
 * Kad je sljedeći drugi bot, Početnik igra kao Iskusni.
 */
import { RIJECI_KALADONT, zadnjaDva, type PravilnikPartije, type ProfilBotaIzazova, type VrstaRijeci } from 'zajednicko';
import { odrediMetuPosebneRijeci, sljedeciAktivniIza } from '../igra/odluke-pravila.js';
import type { KonfiguracijaBota } from './konfiguracija-bota.js';
import { POLUGE_PROFILA_BOTA, razrijesiProfilBota } from './profili-bota.js';
import { kategorijaRijeci, type OdlukaBota, type Rng } from './odabir-rijeci.js';
import {
  preostaloNakon,
  type BrojaciSigurnostiPartije,
  type IndeksSigurnostiPocetnika,
  type PragSigurnosti,
} from './indeks-sigurnosti-pocetnika.js';

/** Najmanje ovoliko igrivih nastavaka da riječ nije „preuska” za početnika. */
export const MIN_NASTAVAKA_STEDNJE = 3;

/** Ljestvica 1–10: 5→3→1 po pragu 100/10/1, zatim bilo koji legalni nastavak. Korak 11 je predaja. */
export const LJESTVICA_SIGURNOSTI_POCETNIKA: ReadonlyArray<{ min: number; prag: PragSigurnosti }> = [
  { min: 5, prag: 'g100' },
  { min: 3, prag: 'g100' },
  { min: 1, prag: 'g100' },
  { min: 5, prag: 'g10' },
  { min: 3, prag: 'g10' },
  { min: 1, prag: 'g10' },
  { min: 5, prag: 'g1' },
  { min: 3, prag: 'g1' },
  { min: 1, prag: 'g1' },
  { min: 1, prag: 'svi' },
];

export interface SudionikZaStednju {
  igracId: string;
  upravljac: 'covjek' | 'bot';
  aktivan: boolean;
}

export interface RjecnikZaStednju {
  igriviKandidati(
    dvaGrafema: string,
    iskoristeneGrupe: ReadonlySet<string>,
    dopusteneVrste?: ReadonlySet<VrstaRijeci>,
  ): Iterable<string>;
  grupeZa(rijec: string): readonly string[];
  frekvencijaZa(rijec: string): number | null;
}

export function jePocetnikPartije(
  profileId: ProfilBotaIzazova | 'prilagodeno' | null | undefined,
  konfig: KonfiguracijaBota,
): boolean {
  if (profileId === 'pocetnik') return true;
  if (profileId === 'iskusni' || profileId === 'majstor' || profileId === 'velemajstor' || profileId === 'prilagodeno') {
    return false;
  }
  return jeKonfiguracijaPocetnika(konfig);
}

export function autorZadnjeRijeciJeCovjek(ulaz: {
  zadnjaRijecIgracId?: string | null;
  zadnjaRijecVrsta?: 'rijec' | 'sustav_rijec' | null;
  sudionici: readonly SudionikZaStednju[];
}): boolean {
  if (ulaz.zadnjaRijecVrsta === 'sustav_rijec') return false;
  if (!ulaz.zadnjaRijecIgracId) return false;
  return ulaz.sudionici.find((s) => s.igracId === ulaz.zadnjaRijecIgracId)?.upravljac === 'covjek';
}

export function kaLanacIzbacujeCovjeka(ulaz: {
  pravilnik: PravilnikPartije;
  trenutniId: string;
  sudionici: readonly SudionikZaStednju[];
}): boolean {
  const poredak = ulaz.sudionici.map((s) => s.igracId);
  const aktivni = new Set(ulaz.sudionici.filter((s) => s.aktivan).map((s) => s.igracId));
  const sljedeciBot = sljedeciAktivniIza(poredak, aktivni, ulaz.trenutniId);
  if (!sljedeciBot) return false;
  const meta = odrediMetuPosebneRijeci({
    pravilnik: ulaz.pravilnik,
    autorPrethodneRijeci: ulaz.trenutniId,
    sayerId: sljedeciBot,
    poredak,
    aktivni,
  });
  if (!meta.zrtvaId) return false;
  return ulaz.sudionici.find((s) => s.igracId === meta.zrtvaId)?.upravljac === 'covjek';
}

function ponderKandidata(rijec: string, frekvencijaZa: (rijec: string) => number | null): number {
  return 1 + Math.log1p(Math.max(0, frekvencijaZa(rijec) ?? 0));
}

function izaberiPonderiranogKandidata(
  kandidati: readonly string[],
  frekvencijaZa: (rijec: string) => number | null,
  rng: Rng,
): string {
  const ponderi = kandidati.map((rijec) => ponderKandidata(rijec, frekvencijaZa));
  let preostalo = rng() * ponderi.reduce((zbroj, p) => zbroj + p, 0);
  for (let i = 0; i < kandidati.length; i += 1) {
    preostalo -= ponderi[i]!;
    if (preostalo < 0) return kandidati[i]!;
  }
  return kandidati[kandidati.length - 1]!;
}

export function rijecProlaziKorakSigurnosti(
  rijec: string,
  korak: { min: number; prag: PragSigurnosti },
  indeks: IndeksSigurnostiPocetnika,
  brojaci: BrojaciSigurnostiPartije,
  iskoristene: ReadonlySet<string>,
): boolean {
  if (RIJECI_KALADONT.has(rijec)) return false;
  return preostaloNakon(brojaci, indeks, rijec, iskoristene)[korak.prag] >= korak.min;
}

export function odaberiSigurnuRijecZaCovjeka(ulaz: {
  odluka: OdlukaBota;
  kandidati: readonly string[];
  indeks: IndeksSigurnostiPocetnika;
  brojaci: BrojaciSigurnostiPartije;
  iskoristene: ReadonlySet<string>;
  frekvencijaZa: (rijec: string) => number | null;
  konfig: KonfiguracijaBota;
  rng: Rng;
}): OdlukaBota {
  const trenutna = ulaz.odluka.vrsta === 'rijec' ? ulaz.odluka.rijec : null;
  for (const korak of LJESTVICA_SIGURNOSTI_POCETNIKA) {
    if (
      trenutna
      && !RIJECI_KALADONT.has(trenutna)
      && rijecProlaziKorakSigurnosti(trenutna, korak, ulaz.indeks, ulaz.brojaci, ulaz.iskoristene)
    ) {
      return ulaz.odluka;
    }
    const sigurni = ulaz.kandidati.filter((rijec) =>
      rijecProlaziKorakSigurnosti(rijec, korak, ulaz.indeks, ulaz.brojaci, ulaz.iskoristene),
    );
    if (sigurni.length === 0) continue;
    const rijec = izaberiPonderiranogKandidata(sigurni, ulaz.frekvencijaZa, ulaz.rng);
    return {
      vrsta: 'rijec',
      rijec,
      kategorija: kategorijaRijeci(ulaz.frekvencijaZa(rijec), ulaz.konfig),
    };
  }
  return { vrsta: 'odustani', razlog: 'nema_rijeci' };
}

export function filtrirajKaLanacZaBota(ulaz: {
  odluka: OdlukaBota;
  kandidati: readonly string[];
  indeks: IndeksSigurnostiPocetnika;
  pravilnik: PravilnikPartije;
  trenutniId: string;
  sudionici: readonly SudionikZaStednju[];
  frekvencijaZa: (rijec: string) => number | null;
  konfig: KonfiguracijaBota;
  rng: Rng;
}): OdlukaBota {
  const lanacOpasan = kaLanacIzbacujeCovjeka({
    pravilnik: ulaz.pravilnik,
    trenutniId: ulaz.trenutniId,
    sudionici: ulaz.sudionici,
  });
  if (!lanacOpasan) return ulaz.odluka;
  const ostavljaKa = (rijec: string) => ulaz.indeks.zadnjaDvaZa(rijec) === 'ka' || zadnjaDva(rijec) === 'ka';
  if (ulaz.odluka.vrsta === 'rijec' && !ostavljaKa(ulaz.odluka.rijec)) return ulaz.odluka;
  const sigurni = ulaz.kandidati.filter((rijec) => !ostavljaKa(rijec) && !RIJECI_KALADONT.has(rijec));
  if (sigurni.length === 0) return { vrsta: 'odustani', razlog: 'nema_rijeci' };
  const rijec = izaberiPonderiranogKandidata(sigurni, ulaz.frekvencijaZa, ulaz.rng);
  return {
    vrsta: 'rijec',
    rijec,
    kategorija: kategorijaRijeci(ulaz.frekvencijaZa(rijec), ulaz.konfig),
  };
}

export function jeKonfiguracijaPocetnika(konfig: KonfiguracijaBota): boolean {
  const p = POLUGE_PROFILA_BOTA.pocetnik;
  return (
    konfig.vjerojatnostAgresivnosti === p.vjerojatnostAgresivnosti
    && konfig.vjerojatnostShielda === p.vjerojatnostShielda
    && konfig.prioritetPoolova === p.prioritetPoolova
    && konfig.vjerojatnostNeznanjaUMalomSkupu === p.vjerojatnostNeznanjaUMalomSkupu
    && konfig.maksimalnoOpcijaMalogSkupa === p.maksimalnoOpcijaMalogSkupa
  );
}

export function sljedeciAktivniSudionik(
  sudionici: readonly SudionikZaStednju[],
  trenutniId: string | null,
): SudionikZaStednju | null {
  if (!trenutniId) return null;
  const poredak = sudionici.map((s) => s.igracId);
  const aktivni = new Set(sudionici.filter((s) => s.aktivan).map((s) => s.igracId));
  const id = sljedeciAktivniIza(poredak, aktivni, trenutniId);
  if (!id) return null;
  return sudionici.find((s) => s.igracId === id) ?? null;
}

function potroseneNakon(rijec: string, iskoristene: ReadonlySet<string>, grupeZa: (rijec: string) => readonly string[]): Set<string> {
  const skup = new Set(iskoristene);
  if (RIJECI_KALADONT.has(rijec)) return skup;
  for (const grupa of grupeZa(rijec)) skup.add(grupa);
  return skup;
}

export function nastavciRijeci(
  rijec: string,
  rjecnik: RjecnikZaStednju,
  iskoristene: ReadonlySet<string>,
  dopusteneVrste?: ReadonlySet<VrstaRijeci>,
): string[] {
  const nakon = potroseneNakon(rijec, iskoristene, (r) => rjecnik.grupeZa(r));
  return [...rjecnik.igriviKandidati(zadnjaDva(rijec), nakon, dopusteneVrste)];
}

export function rijecStediIgraca(
  rijec: string,
  rjecnik: RjecnikZaStednju,
  iskoristene: ReadonlySet<string>,
  konfig: KonfiguracijaBota,
  dopusteneVrste?: ReadonlySet<VrstaRijeci>,
): boolean {
  if (RIJECI_KALADONT.has(rijec)) return false;
  const nastavci = nastavciRijeci(rijec, rjecnik, iskoristene, dopusteneVrste);
  if (nastavci.length === 0) return false;
  if (nastavci.length < MIN_NASTAVAKA_STEDNJE) return false;
  const prag = konfig.pragFrekvencije.srednja;
  return nastavci.some((n) => (rjecnik.frekvencijaZa(n) ?? 0) >= prag);
}

export function konfiguracijaZaPotezPocetnika(
  baza: KonfiguracijaBota,
  sljedeciJeCovjek: boolean,
): KonfiguracijaBota {
  if (sljedeciJeCovjek) return baza;
  return razrijesiProfilBota('iskusni', baza).konfiguracija;
}

export function primijeniStednjuPocetnika(ulaz: {
  odluka: OdlukaBota;
  kandidati: readonly string[];
  rjecnik: RjecnikZaStednju;
  iskoristene: ReadonlySet<string>;
  konfig: KonfiguracijaBota;
  dopusteneVrste?: ReadonlySet<VrstaRijeci>;
  zabraniKaladont: boolean;
}): OdlukaBota {
  const { odluka, rjecnik, iskoristene, konfig, dopusteneVrste } = ulaz;
  if (odluka.vrsta === 'odustani') {
    const zamjena = odaberiSigurnuZamjenu(ulaz.kandidati, rjecnik, iskoristene, konfig, dopusteneVrste, ulaz.zabraniKaladont);
    return zamjena ?? odluka;
  }
  if (ulaz.zabraniKaladont && RIJECI_KALADONT.has(odluka.rijec)) {
    const zamjena = odaberiSigurnuZamjenu(ulaz.kandidati, rjecnik, iskoristene, konfig, dopusteneVrste, true);
    return zamjena ?? { vrsta: 'odustani', razlog: 'nema_rijeci' };
  }
  if (rijecStediIgraca(odluka.rijec, rjecnik, iskoristene, konfig, dopusteneVrste)) {
    return odluka;
  }
  const zamjena = odaberiSigurnuZamjenu(ulaz.kandidati, rjecnik, iskoristene, konfig, dopusteneVrste, ulaz.zabraniKaladont);
  return zamjena ?? odluka;
}

function odaberiSigurnuZamjenu(
  kandidati: readonly string[],
  rjecnik: RjecnikZaStednju,
  iskoristene: ReadonlySet<string>,
  konfig: KonfiguracijaBota,
  dopusteneVrste: ReadonlySet<VrstaRijeci> | undefined,
  zabraniKaladont: boolean,
): OdlukaBota | null {
  let najbolja: { rijec: string; nastavaka: number } | null = null;
  for (const rijec of kandidati) {
    if (zabraniKaladont && RIJECI_KALADONT.has(rijec)) continue;
    if (!rijecStediIgraca(rijec, rjecnik, iskoristene, konfig, dopusteneVrste)) continue;
    const n = nastavciRijeci(rijec, rjecnik, iskoristene, dopusteneVrste).length;
    if (!najbolja || n > najbolja.nastavaka) najbolja = { rijec, nastavaka: n };
  }
  if (najbolja) return { vrsta: 'rijec', rijec: najbolja.rijec, kategorija: 'uobicajena' };

  // Nema idealne riječi: uzmi onu s najviše nastavaka koja nije mrtva i nije kaladont.
  for (const rijec of kandidati) {
    if (zabraniKaladont && RIJECI_KALADONT.has(rijec)) continue;
    if (RIJECI_KALADONT.has(rijec)) continue;
    const n = nastavciRijeci(rijec, rjecnik, iskoristene, dopusteneVrste).length;
    if (n === 0) continue;
    if (!najbolja || n > najbolja.nastavaka) najbolja = { rijec, nastavaka: n };
  }
  return najbolja ? { vrsta: 'rijec', rijec: najbolja.rijec, kategorija: 'srednja' } : null;
}

/** Tutorial: bot nikad ne smije ostaviti čovjeka bez nastavka niti odigrati kaladont protiv njega. */
export function sprijeciIzbacivanjeCovjeka(ulaz: {
  odluka: OdlukaBota;
  kandidati: readonly string[];
  rjecnik: RjecnikZaStednju;
  iskoristene: ReadonlySet<string>;
  dopusteneVrste?: ReadonlySet<VrstaRijeci>;
}): OdlukaBota {
  const { odluka, rjecnik, iskoristene, dopusteneVrste } = ulaz;
  const sigurna = (rijec: string) =>
    !RIJECI_KALADONT.has(rijec) && nastavciRijeci(rijec, rjecnik, iskoristene, dopusteneVrste).length > 0;

  if (odluka.vrsta === 'rijec' && sigurna(odluka.rijec)) return odluka;

  let najbolja: { rijec: string; n: number } | null = null;
  for (const rijec of ulaz.kandidati) {
    if (!sigurna(rijec)) continue;
    const n = nastavciRijeci(rijec, rjecnik, iskoristene, dopusteneVrste).length;
    if (!najbolja || n > najbolja.n) najbolja = { rijec, n };
  }
  if (najbolja) return { vrsta: 'rijec', rijec: najbolja.rijec, kategorija: 'uobicajena' };
  return { vrsta: 'odustani', razlog: 'nema_rijeci' };
}
