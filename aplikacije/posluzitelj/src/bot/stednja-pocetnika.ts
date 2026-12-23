/**
 * Početnik štedi čovjeka (#317): nakon uobičajenog odabira validira nastavke
 * i odbija mrtvo slovo, premalo nastavaka i rijetke nastavke.
 * Kad je sljedeći drugi bot, Početnik igra kao Iskusni.
 */
import { RIJECI_KALADONT, zadnjaDva, type VrstaRijeci } from 'zajednicko';
import { sljedeciAktivniIza } from '../igra/odluke-pravila.js';
import type { KonfiguracijaBota } from './konfiguracija-bota.js';
import { POLUGE_PROFILA_BOTA, razrijesiProfilBota } from './profili-bota.js';
import type { OdlukaBota } from './odabir-rijeci.js';

/** Najmanje ovoliko igrivih nastavaka da riječ nije „preuska” za početnika. */
export const MIN_NASTAVAKA_STEDNJE = 3;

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
