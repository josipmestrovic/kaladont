import type { NagradaZaRijec, OtkljucavanjeRijeci } from './protokol.js';

/** Trajanje prikaza toast-a od trenutka stvarne vidljivosti (#189). */
export const TRAJANJE_TOASTA_NAGRADE_MS = 5_000;

type Duljina = NonNullable<NagradaZaRijec['duljina']>;
type Rijetkost = NonNullable<NagradaZaRijec['rijetkost']>;

const PRIDJEV_DULJINE: Record<Duljina, string> = {
  duga: 'dugu',
  srednje_duga: 'srednje dugu',
  jako_duga: 'jako dugu',
};

const PRIDJEV_RIJETKOSTI: Record<Rijetkost, string> = {
  rijetka: 'rijetku',
  srednje_rijetka: 'srednje rijetku',
  jako_rijetka: 'jako rijetku',
};

/** Kolekcija je istaknuta; kategorija (duga/rijetka) je sporedni redak. */
export type VrstaRetkaToastaNagrade = 'kolekcija' | 'kategorija';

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
};

/** Toast na mobitelu ne smije biti vidljiv dok traje mobilni fokus. */
export function toastNagradeSmijeBitVidljiv(uMobilnomFokusu: boolean): boolean {
  return !uMobilnomFokusu;
}

function tekstBravo(duljina: Duljina | null, rijetkost: Rijetkost | null): string | null {
  const dijelovi: string[] = [];
  if (duljina) dijelovi.push(PRIDJEV_DULJINE[duljina]);
  if (rijetkost) dijelovi.push(PRIDJEV_RIJETKOSTI[rijetkost]);
  if (dijelovi.length === 0) return null;
  return `Bravo! Odigrao si ${dijelovi.join(' i ')} riječ!`;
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

/** Spoji retke bez duplikata (po tekstu), kolekcija ispred kategorije. */
export function spojiRetkeToastaNagrade(
  ...izvori: ReadonlyArray<readonly RedakToastaNagrade[] | null | undefined>
): RedakToastaNagrade[] {
  const poTekstu = new Map<string, RedakToastaNagrade>();
  for (const izvor of izvori) {
    if (!izvor) continue;
    for (const redak of izvor) {
      if (!redak.tekst || poTekstu.has(redak.tekst)) continue;
      poTekstu.set(redak.tekst, redak);
    }
  }
  const svi = [...poTekstu.values()];
  return [
    ...svi.filter((redak) => redak.vrsta === 'kolekcija'),
    ...svi.filter((redak) => redak.vrsta === 'kategorija'),
  ];
}

/**
 * Sastavi toast za dugu/rijetku i stvarno novu riječ u kolekciji.
 * Kategoriju uzima iz `nagrada` i/ili `otkljucavanje` (robusnije od jednog izvora).
 */
export function sastaviToastNagradePoteza(ulaz: UlazToastaNagrade): SadrzajToastaNagrade | null {
  const duljina = ulaz.nagrada?.duljina ?? ulaz.otkljucavanje?.dugaKategorija ?? null;
  const rijetkost = ulaz.nagrada?.rijetkost ?? ulaz.otkljucavanje?.rijetkaKategorija ?? null;
  const bravo = tekstBravo(duljina, rijetkost);
  const kolekcija = ulaz.otkljucavanje ? tekstKolekcije(ulaz.otkljucavanje) : null;

  const retci = spojiRetkeToastaNagrade([
    ...(kolekcija ? [{ vrsta: 'kolekcija' as const, tekst: kolekcija }] : []),
    ...(bravo ? [{ vrsta: 'kategorija' as const, tekst: bravo }] : []),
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
