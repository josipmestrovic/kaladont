import type { StavkaIskustva } from './iskustvo.js';
import { RIJECI_KALADONT } from './pravila.js';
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

/** Kaladont istaknut; kolekcija zatim; kategorija i običan potez sporedni. */
export type VrstaRetkaToastaNagrade = 'kaladont' | 'kolekcija' | 'kategorija' | 'potez';

export type RedakToastaNagrade = {
  vrsta: VrstaRetkaToastaNagrade;
  tekst: string;
};

export type SadrzajToastaNagrade = {
  retci: RedakToastaNagrade[];
};

export type UlazToastaNagrade = {
  /** Prihvaćena riječ — za detekciju kaladont/kalodont. */
  rijec?: string | null;
  /** U `dokazi_nastavak` riječ kaladont nije posebna (kao i XP/efekt). */
  pravila?: string | null;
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

export function xpKaladontaIzStavki(stavke: readonly StavkaIskustva[] | null | undefined): number {
  if (!stavke?.length) return 0;
  return stavke
    .filter((stavka) => stavka.vrsta === 'kaladont')
    .reduce((zbroj, stavka) => zbroj + stavka.iskustvo, 0);
}

/** Kaladont/kalodont — poseban toast; u dokazi_nastavak nije poseban. */
export function jeKaladontZaToast(ulaz: Pick<UlazToastaNagrade, 'rijec' | 'pravila' | 'stavke'>): boolean {
  if (ulaz.pravila === 'dokazi_nastavak') return false;
  if (xpKaladontaIzStavki(ulaz.stavke) > 0) return true;
  if (!ulaz.rijec) return false;
  return RIJECI_KALADONT.has(ulaz.rijec.normalize('NFC').toLocaleLowerCase('hr-HR'));
}

function tekstKaladonta(xpKaladont: number): string {
  if (xpKaladont > 0) {
    return `BRAVO! ODIGRAO SI KALADONT! +${xpKaladont} XP`;
  }
  return 'BRAVO! ODIGRAO SI KALADONT!';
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

const REDOSLIJED_VRSTE: readonly VrstaRetkaToastaNagrade[] = [
  'kaladont',
  'kolekcija',
  'kategorija',
  'potez',
];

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
 * - kaladont/kalodont: BRAVO! ODIGRAO SI KALADONT! +XP (ne „jako rijetka”)
 * - kolekcija (ako nova) istaknuto
 * - ako duga/rijetka: Bravo + XP kategorije (bez „Prihvaćena riječ”)
 * - inače: Prihvaćena riječ +XP poteza
 */
export function sastaviToastNagradePoteza(ulaz: UlazToastaNagrade): SadrzajToastaNagrade | null {
  const xpKaladont = xpKaladontaIzStavki(ulaz.stavke);
  const kaladont = jeKaladontZaToast(ulaz) ? tekstKaladonta(xpKaladont) : null;

  const duljina = ulaz.nagrada?.duljina ?? ulaz.otkljucavanje?.dugaKategorija ?? null;
  const rijetkost = ulaz.nagrada?.rijetkost ?? ulaz.otkljucavanje?.rijetkaKategorija ?? null;
  const xpKategorije = xpKategorijeIzStavki(ulaz.stavke);
  const xpPoteza = xpPotezaIzStavki(ulaz.stavke);
  const imaKategoriju = Boolean(duljina || rijetkost);

  const kolekcija = ulaz.otkljucavanje ? tekstKolekcije(ulaz.otkljucavanje) : null;
  // Kaladont zamjenjuje kategoriju/potez — inače bi „jako rijetka” prepisala posebni toast.
  const kategorija =
    kaladont
      ? null
      : imaKategoriju
        ? tekstBravo(duljina, rijetkost, xpKategorije)
        : xpKategorije > 0
          ? `Bravo! Posebna riječ donijela ti je +${xpKategorije} XP`
          : null;
  const potez = kaladont || kategorija ? null : tekstPoteza(xpPoteza);

  const retci = spojiRetkeToastaNagrade([
    ...(kaladont ? [{ vrsta: 'kaladont' as const, tekst: kaladont }] : []),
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
