/**
 * Kontrola prikaza toast-a nagrade tijekom partije (#189):
 * odgoda dok traje mobilni fokus, 5 s od stvarnog prikaza, pauza pri ponovnom fokusu.
 * Dedup po dogadajId (trebamJednokratniEfekt) traje cijelu partiju, i nakon isteka prikaza.
 */
import {
  filtrirajSadrzajToastaNagrade,
  spojiSadrzajToastaNagrade,
  toastImaTrajnuNagradu,
  toastNagradeSmijeBitVidljiv,
  TRAJANJE_TOASTA_NAGRADE_MS,
  type SadrzajToastaNagrade,
} from 'zajednicko';
import type { FeedbackPrihvacenogPoteza } from './feedback-prihvacenog-poteza.js';
import { trebamJednokratniEfekt } from './verzija-stanja-partije.js';

export type StanjeKontroleraToastaNagrade = {
  sadrzaj: SadrzajToastaNagrade | null;
  dogadajId: string | null;
  /** True dok toast postoji, ali ne smije biti na ekranu zbog mobilnog fokusa. */
  sakrivenZbogFokusa: boolean;
  /** Epoch ms isteka vidljivog prikaza; null dok je sakriven ili prazan. */
  istekMs: number | null;
  /** Preostalo ms kad je toast pauziran ulaskom u fokus. */
  pauziranoPreostaloMs: number | null;
  /** True ako je sadržaj dodan/osvježen dok je fokus bio aktivan → punih 5 s po izlasku. */
  osvjezenTijekomFokusa: boolean;
};

export function praznoStanjeToastaNagrade(): StanjeKontroleraToastaNagrade {
  return {
    sadrzaj: null,
    dogadajId: null,
    sakrivenZbogFokusa: false,
    istekMs: null,
    pauziranoPreostaloMs: null,
    osvjezenTijekomFokusa: false,
  };
}

/** Je li toast trenutačno prikazan na ekranu. */
export function toastNagradeJeVidljiv(stanje: StanjeKontroleraToastaNagrade): boolean {
  return Boolean(stanje.sadrzaj && !stanje.sakrivenZbogFokusa);
}

/**
 * C07: tijekom potiskivanja samo zabilježi dogadajId (dedup), bez sadržaja/timera.
 * Vraća postojeće stanje nepromijenjeno (pozivatelj ne enqueuea toast).
 */
export function zabiljeziDogadajToastaBezPrikaza(
  feedback: FeedbackPrihvacenogPoteza | null,
  vidjeniDogadaji: Set<string>,
): boolean {
  if (!feedback) return false;
  return trebamJednokratniEfekt(vidjeniDogadaji, feedback.dogadajId);
}

/**
 * Prijavi feedback iz jednog autoritativnog poteza.
 * Isti dogadajId u istoj partiji (vidjeni set) ne prikazuje se ponovno niti produljuje trajanje.
 */
export function prijaviFeedbackToastaNagrade(
  stanje: StanjeKontroleraToastaNagrade,
  feedback: FeedbackPrihvacenogPoteza | null,
  uMobilnomFokusu: boolean,
  sadaMs: number,
  vidjeniDogadaji: Set<string>,
  trajanjeMs = TRAJANJE_TOASTA_NAGRADE_MS,
): StanjeKontroleraToastaNagrade {
  if (!feedback) return stanje;
  if (!trebamJednokratniEfekt(vidjeniDogadaji, feedback.dogadajId)) {
    return stanje;
  }

  if (!toastNagradeSmijeBitVidljiv(uMobilnomFokusu)) {
    return {
      sadrzaj: feedback.sadrzaj,
      dogadajId: feedback.dogadajId,
      sakrivenZbogFokusa: true,
      istekMs: null,
      pauziranoPreostaloMs: null,
      osvjezenTijekomFokusa: true,
    };
  }

  return {
    sadrzaj: feedback.sadrzaj,
    dogadajId: feedback.dogadajId,
    sakrivenZbogFokusa: false,
    istekMs: sadaMs + trajanjeMs,
    pauziranoPreostaloMs: null,
    osvjezenTijekomFokusa: false,
  };
}

/**
 * Eliminacija i pobjeda ostaju vidljive i na mobitelu, gdje je fokus stalno aktivan.
 * Inače bi se pauzirale i nikad ne istekle.
 */
export function postaviSpojeniToastNagrade(
  stanje: StanjeKontroleraToastaNagrade,
  sadrzaj: SadrzajToastaNagrade | null,
  dogadajId: string,
  sadaMs: number,
  trajanjeMs = TRAJANJE_TOASTA_NAGRADE_MS,
): StanjeKontroleraToastaNagrade {
  if (!sadrzaj || sadrzaj.retci.length === 0) return stanje;
  const baza = toastNagradeJeVidljiv(stanje) ? stanje.sadrzaj : null;
  const spojeno = spojiSadrzajToastaNagrade(baza, sadrzaj);
  if (!spojeno) return stanje;
  return {
    sadrzaj: spojeno,
    dogadajId,
    sakrivenZbogFokusa: false,
    istekMs: sadaMs + trajanjeMs,
    pauziranoPreostaloMs: null,
    osvjezenTijekomFokusa: false,
  };
}

/** Ulaskom u C07 skini retke riječi. Trajna nagrada ostaje s postojećim istekom. */
export function primijeniPotiskivanjeNaToastNagrade(
  stanje: StanjeKontroleraToastaNagrade,
  potiskivanje: boolean,
): StanjeKontroleraToastaNagrade {
  if (!potiskivanje || !stanje.sadrzaj) return stanje;
  const sadrzaj = filtrirajSadrzajToastaNagrade(stanje.sadrzaj, true);
  if (!sadrzaj) return praznoStanjeToastaNagrade();
  if (sadrzaj.retci.length === stanje.sadrzaj.retci.length) return stanje;
  return { ...stanje, sadrzaj };
}

/** Ulazak u mobilni fokus: sakrij toast i zapamti preostalo vrijeme. */
export function pauzirajToastNagradeZaFokus(
  stanje: StanjeKontroleraToastaNagrade,
  sadaMs: number,
): StanjeKontroleraToastaNagrade {
  if (toastImaTrajnuNagradu(stanje.sadrzaj)) return stanje;
  if (!stanje.sadrzaj || stanje.sakrivenZbogFokusa) return stanje;
  const preostalo =
    stanje.istekMs != null ? Math.max(0, stanje.istekMs - sadaMs) : 0;
  if (preostalo <= 0) return praznoStanjeToastaNagrade();
  return {
    sadrzaj: stanje.sadrzaj,
    dogadajId: stanje.dogadajId,
    sakrivenZbogFokusa: true,
    istekMs: null,
    pauziranoPreostaloMs: preostalo,
    osvjezenTijekomFokusa: false,
  };
}

/** Izlazak iz mobilnog fokusa: prikaži sakriveni toast. */
export function nastaviToastNagradeNakonFokusa(
  stanje: StanjeKontroleraToastaNagrade,
  sadaMs: number,
  trajanjeMs = TRAJANJE_TOASTA_NAGRADE_MS,
): StanjeKontroleraToastaNagrade {
  if (!stanje.sadrzaj || !stanje.sakrivenZbogFokusa) return stanje;

  const trajanje = stanje.osvjezenTijekomFokusa
    ? trajanjeMs
    : Math.max(0, stanje.pauziranoPreostaloMs ?? trajanjeMs);
  if (trajanje <= 0) return praznoStanjeToastaNagrade();

  return {
    sadrzaj: stanje.sadrzaj,
    dogadajId: stanje.dogadajId,
    sakrivenZbogFokusa: false,
    istekMs: sadaMs + trajanje,
    pauziranoPreostaloMs: null,
    osvjezenTijekomFokusa: false,
  };
}

export function istekToastaNagrade(
  stanje: StanjeKontroleraToastaNagrade,
  sadaMs: number,
): StanjeKontroleraToastaNagrade {
  if (stanje.sakrivenZbogFokusa || stanje.istekMs == null) return stanje;
  if (sadaMs < stanje.istekMs) return stanje;
  return praznoStanjeToastaNagrade();
}
