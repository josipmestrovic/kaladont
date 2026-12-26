/**
 * Brojač stvarnih igara u browser sesiji kartice (#323).
 * `sessionStorage` ostaje lokalno; Umami ne dobiva `partijaId` ni drugi PII.
 * Sve operacije pohrane idu kroz try/catch (private/incognito, blokirani storage).
 */

import { zabiljeziUmamiDogadjaj } from './umami.js';

export type KontekstStvarneIgre = 'javna' | 'privatna' | 'trening' | 'izazov';
export type RedniIgreSesije = '1' | '2' | '3plus';
export type KantaTrajanjaLijevka = '0-30' | '31-60' | '61-180' | '181-600' | '601plus';
export type KantaOdTutoriala = KantaTrajanjaLijevka | 'nepoznato';

export const KLJUC_SESIJA_POCETAK_MS = 'kaladont_sesija_pocetak_ms';
export const KLJUC_SESIJA_BROJ_IGARA = 'kaladont_sesija_broj_igara';
export const KLJUC_SESIJA_ZADNJA_IGRA = 'kaladont_sesija_zadnja_igra';
export const KLJUC_TUTORIAL_PRVA_IGRA = 'kaladont_tutorial_prva_igra';
export const KLJUC_TUTORIAL_ZAVRSEN_MS = 'kaladont_tutorial_zavrsen_ms';

const memorija = new Map<string, string>();

export function citajSesijskuVrijednost(kljuc: string): string | null {
  if (typeof sessionStorage !== 'undefined') {
    try {
      const vrijednost = sessionStorage.getItem(kljuc);
      if (vrijednost != null) return vrijednost;
    } catch {
      // private/incognito ili blokirani storage — pad na memoriju
    }
  }
  return memorija.get(kljuc) ?? null;
}

export function zapisiSesijskuVrijednost(kljuc: string, vrijednost: string): void {
  memorija.set(kljuc, vrijednost);
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(kljuc, vrijednost);
  } catch {
    // private/incognito ili blokirani storage — memorija i dalje vrijedi u kartici
  }
}

export function jeKontekstStvarneIgre(
  kontekst: string | null | undefined,
): kontekst is KontekstStvarneIgre {
  return kontekst === 'javna'
    || kontekst === 'privatna'
    || kontekst === 'trening'
    || kontekst === 'izazov';
}

/**
 * Stvarni početak igre: ne Client Ready `priprema` (Trening/Izazov/Tutorial),
 * koja se može otkazati prije odbrojavanja.
 */
export function jePotvrdjeniPocetakStvarneIgre(ulaz: {
  kontekst: string | null | undefined;
  fazaPocetka?: string | null;
  pocetakIso?: string | null;
}): boolean {
  if (!jeKontekstStvarneIgre(ulaz.kontekst)) return false;
  if (ulaz.fazaPocetka === 'priprema') return false;
  if (
    !ulaz.pocetakIso
    && (ulaz.kontekst === 'trening' || ulaz.kontekst === 'izazov')
  ) {
    return false;
  }
  return true;
}

export function redniIzBrojaIgara(broj: number): RedniIgreSesije {
  if (broj <= 1) return '1';
  if (broj === 2) return '2';
  return '3plus';
}

/** Kante trajanja lijevka; granice 30/31, 60/61, 180/181, 600/601. */
export function kantaTrajanjaLijevka(sekunde: number): KantaTrajanjaLijevka {
  const s = Number.isFinite(sekunde) ? Math.max(0, Math.round(sekunde)) : 0;
  if (s <= 30) return '0-30';
  if (s <= 60) return '31-60';
  if (s <= 180) return '61-180';
  if (s <= 600) return '181-600';
  return '601plus';
}

function sekundeOdKljuca(kljuc: string, sadaMs: number): number | null {
  const sirovo = citajSesijskuVrijednost(kljuc);
  if (sirovo == null) return null;
  const pocetak = Number.parseInt(sirovo, 10);
  if (!Number.isFinite(pocetak)) return null;
  return Math.max(0, Math.round((sadaMs - pocetak) / 1000));
}

/** Prvi ulaz u karticu; kasniji pozivi ne prepisuju početak. */
export function oznaciPocetakSesijeAkoTreba(sadaMs = Date.now()): void {
  if (citajSesijskuVrijednost(KLJUC_SESIJA_POCETAK_MS)) return;
  zapisiSesijskuVrijednost(KLJUC_SESIJA_POCETAK_MS, String(sadaMs));
}

/**
 * Pripremi payload za `igra-zapoceta`.
 * Vraća `null` za tutorial, nepoznati kontekst, prazan id ili ponovljeni `partijaId`
 * (reconnect / ponovni `partija:pocetak` iste partije).
 */
export function pripremiDogadjajIgreZapocete(ulaz: {
  partijaId: string;
  kontekst: string | null | undefined;
  sadaMs?: number;
}): {
  kontekst: KontekstStvarneIgre;
  redni: RedniIgreSesije;
  do_prve_s?: KantaTrajanjaLijevka;
} | null {
  if (!ulaz.partijaId || !jeKontekstStvarneIgre(ulaz.kontekst)) return null;
  if (citajSesijskuVrijednost(KLJUC_SESIJA_ZADNJA_IGRA) === ulaz.partijaId) return null;

  const sadaMs = ulaz.sadaMs ?? Date.now();
  oznaciPocetakSesijeAkoTreba(sadaMs);
  const prethodni = Number.parseInt(citajSesijskuVrijednost(KLJUC_SESIJA_BROJ_IGARA) ?? '0', 10);
  const broj = Number.isFinite(prethodni) && prethodni > 0 ? prethodni + 1 : 1;
  zapisiSesijskuVrijednost(KLJUC_SESIJA_BROJ_IGARA, String(broj));
  zapisiSesijskuVrijednost(KLJUC_SESIJA_ZADNJA_IGRA, ulaz.partijaId);
  const redni = redniIzBrojaIgara(broj);
  if (redni !== '1') return { kontekst: ulaz.kontekst, redni };
  const sekunde = sekundeOdKljuca(KLJUC_SESIJA_POCETAK_MS, sadaMs) ?? 0;
  return { kontekst: ulaz.kontekst, redni, do_prve_s: kantaTrajanjaLijevka(sekunde) };
}

/** Lokalno vrijeme kraja tutoriala za kantu `od_tutoriala_s`; ne ide u Umami. */
export function oznaciKrajTutorialaZaLijevak(sadaMs = Date.now()): void {
  if (citajSesijskuVrijednost(KLJUC_TUTORIAL_ZAVRSEN_MS)) return;
  zapisiSesijskuVrijednost(KLJUC_TUTORIAL_ZAVRSEN_MS, String(sadaMs));
}

/**
 * Prva stvarna igra nakon tutoriala, jednom po sesiji.
 * Bez lokalnog vremena kraja tutoriala kanta je `nepoznato`.
 */
export function pripremiTutorialPrvuIgru(ulaz: {
  kontekst: string | null | undefined;
  sadaMs?: number;
}): { kontekst: KontekstStvarneIgre; od_tutoriala_s: KantaOdTutoriala } | null {
  if (!jeKontekstStvarneIgre(ulaz.kontekst)) return null;
  if (citajSesijskuVrijednost(KLJUC_TUTORIAL_PRVA_IGRA) === '1') return null;
  zapisiSesijskuVrijednost(KLJUC_TUTORIAL_PRVA_IGRA, '1');
  const sadaMs = ulaz.sadaMs ?? Date.now();
  const sekunde = sekundeOdKljuca(KLJUC_TUTORIAL_ZAVRSEN_MS, sadaMs);
  return {
    kontekst: ulaz.kontekst,
    od_tutoriala_s: sekunde == null ? 'nepoznato' : kantaTrajanjaLijevka(sekunde),
  };
}

/** Postojeći jednokratni ključ prve igre nakon tutoriala; sada uz try/catch. */
export function oznaciTutorialPrvuIgruAkoTreba(): boolean {
  if (citajSesijskuVrijednost(KLJUC_TUTORIAL_PRVA_IGRA) === '1') return false;
  zapisiSesijskuVrijednost(KLJUC_TUTORIAL_PRVA_IGRA, '1');
  return true;
}

/**
 * Umami početak stvarne igre. Smije se zvati i kad gameplay ignorira
 * `partija:pocetak` (npr. `turnToken` iz snimke tijekom Client Ready).
 * Dedup po `partijaId` sprječava drugi event za istu partiju.
 */
export function zabiljeziPocetakStvarneIgreUmami(ulaz: {
  partijaId: string;
  kontekst: string | null | undefined;
  fazaPocetka?: string | null;
  pocetakIso?: string | null;
  tutorialOdraden: boolean;
}): void {
  if (!ulaz.partijaId || !jePotvrdjeniPocetakStvarneIgre(ulaz)) return;
  const dogadajIgre = pripremiDogadjajIgreZapocete({
    partijaId: ulaz.partijaId,
    kontekst: ulaz.kontekst,
  });
  if (dogadajIgre) {
    zabiljeziUmamiDogadjaj('igra-zapoceta', dogadajIgre);
  }
  if (!ulaz.tutorialOdraden) return;
  const tutorialPrva = pripremiTutorialPrvuIgru({ kontekst: ulaz.kontekst });
  if (tutorialPrva) {
    zabiljeziUmamiDogadjaj('tutorial-prva-igra', tutorialPrva);
  }
}

/** Samo za testove: očisti memorijski fallback između slučajeva. */
export function resetirajMemorijuSesijeIgaraZaTest(): void {
  memorija.clear();
}
