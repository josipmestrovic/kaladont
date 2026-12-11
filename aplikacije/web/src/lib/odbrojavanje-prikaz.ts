/**
 * Prijelazni prikaz odbrojavanja + SFX gate (#177).
 * Odvojeno: stvarno preostaloMs, prikazana sekunda (non-increasing), evidencija zvukova.
 * Komponente samo prikazuju; ne odlučuju o ishodu igre.
 */

import type { FazaOdbrojavanja } from './dijagnostika-odbrojavanja.js';
import {
  dohvatiPomakSataMs,
  osigurajSidroSesije,
  preostaloDoIso,
  sekundaPrijelaza,
  uskladiPrikazanuSekundu,
  type SidroSata,
} from './klijentski-sat.js';

/** Zakazan ≠ odsviran — otkazani budući tick smije se ponovno rezervirati. */
export type StanjeOdbrojavanjeTicka = 'zakazan' | 'nastupio' | 'otkazan';

/** Dopušteno kašnjenje početka aktualne sekunde (ms) — ne replayaj prethodnu. */
export const TOLERANCIJA_KASNJENJA_TICKA_MS = 150;

type EvidencijaTicka = {
  stanje: 'zakazan' | 'nastupio';
  /** Vlasnik rasporeda; null = immediate/poll potvrda. */
  generacija: number | null;
};

const stanjaTickova = new Map<string, EvidencijaTicka>();
const odsviranaUpozorenja = new Set<string>();

export function kljucOdbrojavanjeTicka(ulaz: {
  partijaId: string;
  faza: FazaOdbrojavanja | string;
  deadlineIso: string;
  sekunda: number;
}): string {
  return `${ulaz.partijaId}|${ulaz.faza}|${ulaz.deadlineIso}|${ulaz.sekunda}`;
}

export function kljucPredIstek(ulaz: { partijaId: string; turnToken: string }): string {
  return `${ulaz.partijaId}|${ulaz.turnToken}|pred-istek`;
}

export function stanjeOdbrojavanjeTicka(kljuc: string): StanjeOdbrojavanjeTicka | null {
  return stanjaTickova.get(kljuc)?.stanje ?? null;
}

export function generacijaOdbrojavanjeTicka(kljuc: string): number | null {
  return stanjaTickova.get(kljuc)?.generacija ?? null;
}

/**
 * Rezerviraj tick za zakazivanje uz generaciju vlasnika.
 * False ako je već zakazan ili nastupio.
 */
export function rezervirajOdbrojavanjeTick(kljuc: string, generacija: number): boolean {
  if (!kljuc) return false;
  const s = stanjaTickova.get(kljuc);
  if (s?.stanje === 'zakazan' || s?.stanje === 'nastupio') return false;
  stanjaTickova.set(kljuc, { stanje: 'zakazan', generacija });
  return true;
}

/**
 * Potroši ključ kao nastupio.
 * Ako je `generacija` dana, stari callback ne smije potvrditi tuđi raspored.
 */
export function potvrdiOdbrojavanjeTick(kljuc: string, generacija?: number): void {
  if (!kljuc) return;
  const s = stanjaTickova.get(kljuc);
  if (s) {
    if (
      generacija !== undefined &&
      s.generacija !== null &&
      s.generacija !== generacija
    ) {
      return;
    }
    stanjaTickova.set(kljuc, { stanje: 'nastupio', generacija: s.generacija });
    return;
  }
  stanjaTickova.set(kljuc, { stanje: 'nastupio', generacija: generacija ?? null });
}

/**
 * Otkazi zakazani tick (stop prije when). Briše ključ da se smije ponovno zakazati.
 * Stari asinkroni callback s drugom generacijom ne diraj.
 */
export function oslobodiOdbrojavanjeTick(kljuc: string, generacija?: number): void {
  if (!kljuc) return;
  const s = stanjaTickova.get(kljuc);
  if (!s || s.stanje !== 'zakazan') return;
  if (
    generacija !== undefined &&
    s.generacija !== null &&
    s.generacija !== generacija
  ) {
    return;
  }
  stanjaTickova.delete(kljuc);
}

/**
 * Immediate/poll put: potroši ključ kao `nastupio` ako nije već zakazan/odsviran.
 * Dijeli dedupe s Web Audio rezervacijom.
 */
export function smijePustitiOdbrojavanjeTick(kljuc: string): boolean {
  if (!kljuc) return false;
  const s = stanjaTickova.get(kljuc);
  if (s?.stanje === 'zakazan' || s?.stanje === 'nastupio') return false;
  stanjaTickova.set(kljuc, { stanje: 'nastupio', generacija: null });
  return true;
}

export function smijePustitiPredIstek(ulaz: {
  partijaId: string;
  turnToken: string;
  /** Samo igrač na potezu (ili autor dokaza); false = ne troši dedupe ključ. */
  lokalniNaPotezu?: boolean;
}): boolean {
  if (!ulaz.partijaId || !ulaz.turnToken) return false;
  if (ulaz.lokalniNaPotezu === false) return false;
  const kljuc = kljucPredIstek(ulaz);
  if (odsviranaUpozorenja.has(kljuc)) return false;
  odsviranaUpozorenja.add(kljuc);
  return true;
}

/** Čisti evidenciju za jednu partiju (ili sve). Sprječava rast Map/Set-a između partija. */
export function resetirajOdbrojavanjeZvukoveZaPartiju(partijaId?: string): void {
  if (!partijaId) {
    stanjaTickova.clear();
    odsviranaUpozorenja.clear();
    return;
  }
  const pref = `${partijaId}|`;
  for (const k of [...stanjaTickova.keys()]) {
    if (k.startsWith(pref)) stanjaTickova.delete(k);
  }
  for (const k of [...odsviranaUpozorenja]) {
    if (k.startsWith(pref)) odsviranaUpozorenja.delete(k);
  }
}

export function resetirajOdbrojavanjeZvukoveZaTestove(): void {
  stanjaTickova.clear();
  odsviranaUpozorenja.clear();
}

export function brojEvidencijeZvukovaZaTestove(): {
  tickovi: number;
  upozorenja: number;
} {
  return { tickovi: stanjaTickova.size, upozorenja: odsviranaUpozorenja.size };
}

/**
 * delayMs = boundary − sada.
 * ≥0 → budućnost; (−tolerancija…0) → late aktualne sekunde; inače propušteno.
 */
export function klasificirajKasnenjeTicka(
  delayMs: number,
  tolerancijaMs = TOLERANCIJA_KASNJENJA_TICKA_MS,
): 'buducnost' | 'late_ok' | 'propusteno' {
  if (delayMs >= 0) return 'buducnost';
  if (delayMs >= -tolerancijaMs) return 'late_ok';
  return 'propusteno';
}

export type PrijelazniTick = {
  /** Stvarno preostalo (ms) prema zajedničkom satu. */
  preostaloMs: number;
  /** Izračunata sekunda (ceil); null = rok istekao. */
  izracunata: number | null;
  /** Non-increasing prikaz unutar faze — za UI. */
  prikazana: number | null;
};

export function izracunajPrijelazniTick(ulaz: {
  deadlineIso: string;
  maxSek: number;
  prikazana: number | null;
  /** Ako izostane, koristi sesijsko sidro. */
  sidro?: SidroSata;
  sadaMonotonicMs: number;
  pomakSataMs?: number;
}): PrijelazniTick {
  const sidro = ulaz.sidro ?? osigurajSidroSesije();
  const pomakSataMs = ulaz.pomakSataMs ?? dohvatiPomakSataMs();
  const preostaloMs = preostaloDoIso({
    istekIso: ulaz.deadlineIso,
    pomakSataMs,
    sadaMonotonicMs: ulaz.sadaMonotonicMs,
    bazaMonotonicMs: sidro.bazaMonotonicMs,
    bazaWallMs: sidro.bazaWallMs,
  });
  const izracunata = sekundaPrijelaza(preostaloMs, ulaz.maxSek);
  const prikazana = uskladiPrikazanuSekundu({ izracunata, prikazana: ulaz.prikazana });
  return { preostaloMs, izracunata, prikazana };
}

/** Lokalni UI rok (nije serverski ISO) — bez pomaka sata. */
export function izracunajLokalniPrijelazniTick(ulaz: {
  rokWallMs: number;
  maxSek: number;
  prikazana: number | null;
  sadaWallMs: number;
}): PrijelazniTick {
  const preostaloMs = Math.max(0, ulaz.rokWallMs - ulaz.sadaWallMs);
  const izracunata = sekundaPrijelaza(preostaloMs, ulaz.maxSek);
  const prikazana = uskladiPrikazanuSekundu({ izracunata, prikazana: ulaz.prikazana });
  return { preostaloMs, izracunata, prikazana };
}

/** Sesijsko sidro (ne novo sidro po komponenti). */
export function novoSidroOdbrojavanja(): SidroSata {
  return osigurajSidroSesije();
}
