/**
 * Kontrola prikaza toast-a nagrade tijekom partije (#189):
 * odgoda dok traje mobilni fokus, 5 s od stvarnog prikaza, pauza pri ponovnom fokusu.
 * Novi potez zamjenjuje stari sadržaj; isti potez spaja kasne događaje (kolekcija).
 */
import {
  spojiSadrzajToastaNagrade,
  toastNagradeSmijeBitVidljiv,
  TRAJANJE_TOASTA_NAGRADE_MS,
  type SadrzajToastaNagrade,
} from 'zajednicko';

export type StanjeKontroleraToastaNagrade = {
  sadrzaj: SadrzajToastaNagrade | null;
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

export function prijaviSadrzajToastaNagrade(
  stanje: StanjeKontroleraToastaNagrade,
  sadrzaj: SadrzajToastaNagrade | null,
  uMobilnomFokusu: boolean,
  sadaMs: number,
  opcije?: { noviPotez?: boolean; trajanjeMs?: number },
): StanjeKontroleraToastaNagrade {
  if (!sadrzaj) return stanje;
  const trajanjeMs = opcije?.trajanjeMs ?? TRAJANJE_TOASTA_NAGRADE_MS;
  const baza = opcije?.noviPotez ? null : stanje.sadrzaj;
  const spojeno = spojiSadrzajToastaNagrade(baza, sadrzaj);
  if (!spojeno) return opcije?.noviPotez ? praznoStanjeToastaNagrade() : stanje;

  if (!toastNagradeSmijeBitVidljiv(uMobilnomFokusu)) {
    return {
      sadrzaj: spojeno,
      sakrivenZbogFokusa: true,
      istekMs: null,
      pauziranoPreostaloMs: opcije?.noviPotez ? null : stanje.pauziranoPreostaloMs,
      osvjezenTijekomFokusa: true,
    };
  }

  return {
    sadrzaj: spojeno,
    sakrivenZbogFokusa: false,
    istekMs: sadaMs + trajanjeMs,
    pauziranoPreostaloMs: null,
    osvjezenTijekomFokusa: false,
  };
}

/** Ulazak u mobilni fokus: sakrij toast i zapamti preostalo vrijeme. */
export function pauzirajToastNagradeZaFokus(
  stanje: StanjeKontroleraToastaNagrade,
  sadaMs: number,
): StanjeKontroleraToastaNagrade {
  if (!stanje.sadrzaj || stanje.sakrivenZbogFokusa) return stanje;
  const preostalo =
    stanje.istekMs != null ? Math.max(0, stanje.istekMs - sadaMs) : 0;
  if (preostalo <= 0) return praznoStanjeToastaNagrade();
  return {
    sadrzaj: stanje.sadrzaj,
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
