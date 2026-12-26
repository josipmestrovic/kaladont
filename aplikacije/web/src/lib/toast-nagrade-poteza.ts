/**
 * Kontrola prikaza toast-a nagrade tijekom partije (#189, #349):
 * odgoda dok traje mobilni fokus, trajanje od stvarnog prikaza, pauza pri ponovnom fokusu
 * ili kritičnoj obavijesti. Uzastopni prihvati se batchaju. Dedup po dogadajId traje cijelu partiju.
 */
import {
  filtrirajSadrzajToastaNagrade,
  spojiSadrzajToastaNagrade,
  spojiUzastopneNagradePoteza,
  toastImaTrajnuNagradu,
  toastJeSamoRijec,
  toastNagradeSmijeBitVidljiv,
  trajanjeToastaNagrade,
  TRAJANJE_TOASTA_NAGRADE_MS,
  TRAJANJE_TOASTA_TIPKANJA_MS,
  type SadrzajToastaNagrade,
} from 'zajednicko';
import type { FeedbackPrihvacenogPoteza } from './feedback-prihvacenog-poteza.js';
import { trebamJednokratniEfekt } from './verzija-stanja-partije.js';

export type StanjeKontroleraToastaNagrade = {
  sadrzaj: SadrzajToastaNagrade | null;
  dogadajId: string | null;
  /** True dok toast postoji, ali ne smije biti na ekranu zbog mobilnog fokusa. */
  sakrivenZbogFokusa: boolean;
  /** True dok toast postoji, ali kritična obavijest ima prednost. */
  sakrivenZbogKriticne: boolean;
  /** Epoch ms isteka vidljivog prikaza; null dok je sakriven ili prazan. */
  istekMs: number | null;
  /** Preostalo ms kad je toast pauziran ulaskom u fokus ili kritičnu obavijest. */
  pauziranoPreostaloMs: number | null;
  /** True ako je sadržaj dodan/osvježen dok je fokus bio aktivan → puno trajanje po izlasku. */
  osvjezenTijekomFokusa: boolean;
};

export function praznoStanjeToastaNagrade(): StanjeKontroleraToastaNagrade {
  return {
    sadrzaj: null,
    dogadajId: null,
    sakrivenZbogFokusa: false,
    sakrivenZbogKriticne: false,
    istekMs: null,
    pauziranoPreostaloMs: null,
    osvjezenTijekomFokusa: false,
  };
}

function toastJeSakriven(stanje: StanjeKontroleraToastaNagrade): boolean {
  return stanje.sakrivenZbogFokusa || stanje.sakrivenZbogKriticne;
}

/** Je li toast trenutačno prikazan na ekranu. */
export function toastNagradeJeVidljiv(stanje: StanjeKontroleraToastaNagrade): boolean {
  return Boolean(stanje.sadrzaj && !toastJeSakriven(stanje));
}

function trajanjeZaSadrzaj(
  sadrzaj: SadrzajToastaNagrade | null,
  zadano?: number,
): number {
  return zadano ?? trajanjeToastaNagrade(sadrzaj);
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

function sakrijToast(
  stanje: StanjeKontroleraToastaNagrade,
  sadaMs: number,
  razlog: 'fokus' | 'kriticna',
): StanjeKontroleraToastaNagrade {
  if (!stanje.sadrzaj) return stanje;
  if (razlog === 'fokus' && toastImaTrajnuNagradu(stanje.sadrzaj)) return stanje;
  if (toastJeSakriven(stanje) && (razlog === 'fokus' ? stanje.sakrivenZbogFokusa : stanje.sakrivenZbogKriticne)) {
    return stanje;
  }
  const preostalo =
    stanje.pauziranoPreostaloMs ??
    (stanje.istekMs != null ? Math.max(0, stanje.istekMs - sadaMs) : 0);
  if (preostalo <= 0 && toastNagradeJeVidljiv(stanje)) return praznoStanjeToastaNagrade();
  return {
    ...stanje,
    sakrivenZbogFokusa: razlog === 'fokus' ? true : stanje.sakrivenZbogFokusa,
    sakrivenZbogKriticne: razlog === 'kriticna' ? true : stanje.sakrivenZbogKriticne,
    istekMs: null,
    pauziranoPreostaloMs: preostalo,
    osvjezenTijekomFokusa: false,
  };
}

/**
 * Prijavi feedback iz jednog autoritativnog poteza.
 * Isti dogadajId u istoj partiji (vidjeni set) ne prikazuje se ponovno niti produljuje trajanje.
 * Novi događaj dok je toast vidljiv ili sakriven batcha sadržaj.
 */
export function prijaviFeedbackToastaNagrade(
  stanje: StanjeKontroleraToastaNagrade,
  feedback: FeedbackPrihvacenogPoteza | null,
  uMobilnomFokusu: boolean,
  sadaMs: number,
  vidjeniDogadaji: Set<string>,
  trajanjeMs?: number,
  kriticnaAktivna = false,
): StanjeKontroleraToastaNagrade {
  if (!feedback) return stanje;
  if (!trebamJednokratniEfekt(vidjeniDogadaji, feedback.dogadajId)) {
    return stanje;
  }

  const bazaSadrzaj = stanje.sadrzaj;
  const spojeno = bazaSadrzaj
    ? spojiUzastopneNagradePoteza(bazaSadrzaj, feedback.sadrzaj)
    : feedback.sadrzaj;
  if (!spojeno) return stanje;
  const trajanje = trajanjeZaSadrzaj(spojeno, trajanjeMs);

  if (kriticnaAktivna || !toastNagradeSmijeBitVidljiv(uMobilnomFokusu)) {
    return {
      sadrzaj: spojeno,
      dogadajId: feedback.dogadajId,
      sakrivenZbogFokusa: !toastNagradeSmijeBitVidljiv(uMobilnomFokusu),
      sakrivenZbogKriticne: kriticnaAktivna,
      istekMs: null,
      pauziranoPreostaloMs: null,
      osvjezenTijekomFokusa: true,
    };
  }

  return {
    sadrzaj: spojeno,
    dogadajId: feedback.dogadajId,
    sakrivenZbogFokusa: false,
    sakrivenZbogKriticne: false,
    istekMs: sadaMs + trajanje,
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
  trajanjeMs?: number,
  kriticnaAktivna = false,
): StanjeKontroleraToastaNagrade {
  if (!sadrzaj || sadrzaj.retci.length === 0) return stanje;
  const baza = stanje.sadrzaj;
  const spojeno = spojiSadrzajToastaNagrade(baza, sadrzaj);
  if (!spojeno) return stanje;
  const trajanje = trajanjeZaSadrzaj(spojeno, trajanjeMs);
  if (kriticnaAktivna) {
    return {
      sadrzaj: spojeno,
      dogadajId,
      sakrivenZbogFokusa: false,
      sakrivenZbogKriticne: true,
      istekMs: null,
      pauziranoPreostaloMs: trajanje,
      osvjezenTijekomFokusa: true,
    };
  }
  return {
    sadrzaj: spojeno,
    dogadajId,
    sakrivenZbogFokusa: false,
    sakrivenZbogKriticne: false,
    istekMs: sadaMs + trajanje,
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
  return sakrijToast(stanje, sadaMs, 'fokus');
}

/** Kritična obavijest sakrije nagradu i pauzira timer. */
export function pauzirajToastNagradeZaKriticnu(
  stanje: StanjeKontroleraToastaNagrade,
  sadaMs: number,
): StanjeKontroleraToastaNagrade {
  return sakrijToast(stanje, sadaMs, 'kriticna');
}

function nastaviSakriveniToast(
  stanje: StanjeKontroleraToastaNagrade,
  sadaMs: number,
  trajanjeMs: number | undefined,
  razlog: 'fokus' | 'kriticna',
): StanjeKontroleraToastaNagrade {
  if (!stanje.sadrzaj) return stanje;
  if (razlog === 'fokus' && !stanje.sakrivenZbogFokusa) return stanje;
  if (razlog === 'kriticna' && !stanje.sakrivenZbogKriticne) return stanje;

  const sljedece: StanjeKontroleraToastaNagrade = {
    ...stanje,
    sakrivenZbogFokusa: razlog === 'fokus' ? false : stanje.sakrivenZbogFokusa,
    sakrivenZbogKriticne: razlog === 'kriticna' ? false : stanje.sakrivenZbogKriticne,
  };
  if (sljedece.sakrivenZbogFokusa || sljedece.sakrivenZbogKriticne) {
    return sljedece;
  }

  const puno = trajanjeZaSadrzaj(stanje.sadrzaj, trajanjeMs);
  const trajanje = stanje.osvjezenTijekomFokusa
    ? puno
    : Math.max(0, stanje.pauziranoPreostaloMs ?? puno);
  if (trajanje <= 0) return praznoStanjeToastaNagrade();

  return {
    ...sljedece,
    istekMs: sadaMs + trajanje,
    pauziranoPreostaloMs: null,
    osvjezenTijekomFokusa: false,
  };
}

/** Izlazak iz mobilnog fokusa: prikaži sakriveni toast. */
export function nastaviToastNagradeNakonFokusa(
  stanje: StanjeKontroleraToastaNagrade,
  sadaMs: number,
  trajanjeMs?: number,
): StanjeKontroleraToastaNagrade {
  return nastaviSakriveniToast(stanje, sadaMs, trajanjeMs, 'fokus');
}

export function nastaviToastNagradeNakonKriticne(
  stanje: StanjeKontroleraToastaNagrade,
  sadaMs: number,
  trajanjeMs?: number,
): StanjeKontroleraToastaNagrade {
  return nastaviSakriveniToast(stanje, sadaMs, trajanjeMs, 'kriticna');
}

export function istekToastaNagrade(
  stanje: StanjeKontroleraToastaNagrade,
  sadaMs: number,
): StanjeKontroleraToastaNagrade {
  if (toastJeSakriven(stanje) || stanje.istekMs == null) return stanje;
  if (sadaMs < stanje.istekMs) return stanje;
  return praznoStanjeToastaNagrade();
}

/**
 * Kad lokalni igrač ponovno tipka, toast samo riječi ne smije visjeti preko unosa.
 * Celebracije (kaladont / eliminacija / pobjeda) ostaju do svog isteka.
 */
export function skratiToastNagradeZaTipkanje(
  stanje: StanjeKontroleraToastaNagrade,
  sadaMs: number,
  najviseMs = TRAJANJE_TOASTA_TIPKANJA_MS,
): StanjeKontroleraToastaNagrade {
  if (!toastNagradeJeVidljiv(stanje) || !stanje.sadrzaj || stanje.istekMs == null) return stanje;
  if (!toastJeSamoRijec(stanje.sadrzaj)) return stanje;
  const preostalo = stanje.istekMs - sadaMs;
  if (preostalo <= najviseMs) return stanje;
  return { ...stanje, istekMs: sadaMs + najviseMs };
}

export function zatvoriToastNagrade(): StanjeKontroleraToastaNagrade {
  return praznoStanjeToastaNagrade();
}

export { TRAJANJE_TOASTA_NAGRADE_MS };
