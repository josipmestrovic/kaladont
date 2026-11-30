import type { StavkaIskustva } from './iskustvo.js';
import type { NagradaZaRijec, OtkljucavanjeRijeci } from './protokol.js';

/** Trajanje prikaza toast-a od trenutka stvarne vidljivosti (#189). */
export const TRAJANJE_TOASTA_NAGRADE_MS = 5_000;

type Duljina = NonNullable<NagradaZaRijec['duljina']>;
type Rijetkost = NonNullable<NagradaZaRijec['rijetkost']>;

const PRIDJEV_DULJINE: Record<Duljina, string> = {
  duga: 'duga',
  srednje_duga: 'srednje duga',
  jako_duga: 'jako duga',
};

const PRIDJEV_RIJETKOSTI: Record<Rijetkost, string> = {
  rijetka: 'rijetka',
  srednje_rijetka: 'srednje rijetka',
  jako_rijetka: 'jako rijetka',
};

/** Kolekcija istaknuta; kategorija i običan potez sporedni (osim kad su sami). */
export type VrstaRetkaToastaNagrade = 'kolekcija' | 'kategorija' | 'potez';

export type RedakToastaNagrade = {
  vrsta: VrstaRetkaToastaNagrade;
  tekst: string;
};

export type SadrzajToastaNagrade = {
  retci: RedakToastaNagrade[];
};

export type UlazToastaNagrade = {
  nagrada?: Pick<NagradaZaRijec, 'duljina' | 'rijetkost'> | null;
  otkljucavanje?: Pick<
    OtkljucavanjeRijeci,
    'novaOsnovnaRijec' | 'oblik' | 'osnovneRijeci' | 'dugaKategorija' | 'rijetkaKategorija'
  > | null;
  stavke?: readonly StavkaIskustva[] | null;
};

/** Toast na mobitelu ne smije biti vidljiv dok traje mobilni fokus. */
export function toastNagradeSmijeBitVidljiv(uMobilnomFokusu: boolean): boolean {
  return !uMobilnomFokusu;
}

export function xpPotezaIzStavki(stavke: readonly StavkaIskustva[] | null | undefined): number {
  if (!stavke?.length) return 0;
  return stavke
    .filter((stavka) => stavka.vrsta === 'potezi')
    .reduce((zbroj, stavka) => zbroj + stavka.iskustvo, 0);
}

export function xpKategorijeIzStavki(stavke: readonly StavkaIskustva[] | null | undefined): number {
  if (!stavke?.length) return 0;
  return stavke
    .filter((stavka) => stavka.vrsta === 'duge_rijeci' || stavka.vrsta === 'rijetke_rijeci')
    .reduce((zbroj, stavka) => zbroj + stavka.iskustvo, 0);
}

function tekstBravo(
  duljina: Duljina | null,
  rijetkost: Rijetkost | null,
  xpKategorije: number,
): string | null {
  const dijelovi: string[] = [];
  if (duljina) dijelovi.push(PRIDJEV_DULJINE[duljina]);
  if (rijetkost) dijelovi.push(PRIDJEV_RIJETKOSTI[rijetkost]);
  if (dijelovi.length === 0) return null;
  const opis = dijelovi.join(' i ');
  if (xpKategorije > 0) {
    return `Bravo! Odigrana ${opis} riječ donijela ti je +${xpKategorije} XP`;
  }
  return `Bravo! Odigrana ${opis} riječ!`;
}

function tekstKolekcije(
  otkljucavanje: Pick<OtkljucavanjeRijeci, 'novaOsnovnaRijec' | 'oblik' | 'osnovneRijeci'>,
): string | null {
  if (!otkljucavanje.novaOsnovnaRijec) return null;
  const rijec =
    otkljucavanje.osnovneRijeci.find((stavka) => stavka.trim().length > 0) ??
    otkljucavanje.oblik;
  if (!rijec) return null;
  return `Riječ ‘${rijec}’ dodana je u tvoju kolekciju!`;
}

function tekstPoteza(xpPoteza: number): string | null {
  if (xpPoteza <= 0) return null;
  return `Prihvaćena riječ +${xpPoteza} XP`;
}

const REDOSLIJED_VRSTE: readonly VrstaRetkaToastaNagrade[] = ['kolekcija', 'kategorija', 'potez'];

/** Spoji retke; ista vrsta se zamjenjuje (ne gomila), redoslijed fiksiran. */
export function spojiRetkeToastaNagrade(
  ...izvori: ReadonlyArray<readonly RedakToastaNagrade[] | null | undefined>
): RedakToastaNagrade[] {
  const poVrsti = new Map<VrstaRetkaToastaNagrade, RedakToastaNagrade>();
  for (const izvor of izvori) {
    if (!izvor) continue;
    for (const redak of izvor) {
      if (!redak.tekst) continue;
      poVrsti.set(redak.vrsta, redak);
    }
  }
  return REDOSLIJED_VRSTE.flatMap((vrsta) => {
    const redak = poVrsti.get(vrsta);
    return redak ? [redak] : [];
  });
}

/**
 * Hijerarhija (#189):
 * - kolekcija (ako nova) istaknuto
 * - ako duga/rijetka: Bravo + XP kategorije (bez „Prihvaćena riječ”)
 * - inače: Prihvaćena riječ +XP poteza
 */
export function sastaviToastNagradePoteza(ulaz: UlazToastaNagrade): SadrzajToastaNagrade | null {
  const duljina = ulaz.nagrada?.duljina ?? ulaz.otkljucavanje?.dugaKategorija ?? null;
  const rijetkost = ulaz.nagrada?.rijetkost ?? ulaz.otkljucavanje?.rijetkaKategorija ?? null;
  const xpKategorije = xpKategorijeIzStavki(ulaz.stavke);
  const xpPoteza = xpPotezaIzStavki(ulaz.stavke);
  const imaKategoriju = Boolean(duljina || rijetkost);

  const kolekcija = ulaz.otkljucavanje ? tekstKolekcije(ulaz.otkljucavanje) : null;
  const kategorija = imaKategoriju
    ? tekstBravo(duljina, rijetkost, xpKategorije)
    : xpKategorije > 0
      ? `Bravo! Posebna riječ donijela ti je +${xpKategorije} XP`
      : null;
  const potez = kategorija ? null : tekstPoteza(xpPoteza);

  const retci = spojiRetkeToastaNagrade([
    ...(kolekcija ? [{ vrsta: 'kolekcija' as const, tekst: kolekcija }] : []),
    ...(kategorija ? [{ vrsta: 'kategorija' as const, tekst: kategorija }] : []),
    ...(potez ? [{ vrsta: 'potez' as const, tekst: potez }] : []),
  ]);
  if (retci.length === 0) return null;
  return { retci };
}

export function spojiSadrzajToastaNagrade(
  postojeći: SadrzajToastaNagrade | null,
  novi: SadrzajToastaNagrade | null,
): SadrzajToastaNagrade | null {
  const retci = spojiRetkeToastaNagrade(postojeći?.retci, novi?.retci);
  return retci.length > 0 ? { retci } : null;
}
