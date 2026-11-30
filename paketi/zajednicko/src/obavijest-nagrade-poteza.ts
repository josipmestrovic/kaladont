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

export type SadrzajToastaNagrade = {
  retci: string[];
};

export type UlazToastaNagrade = {
  nagrada?: Pick<NagradaZaRijec, 'duljina' | 'rijetkost'> | null;
  otkljucavanje?: Pick<OtkljucavanjeRijeci, 'novaOsnovnaRijec' | 'oblik' | 'osnovneRijeci'> | null;
};

/** Toast na mobitelu ne smije biti vidljiv dok traje mobilni fokus. */
export function toastNagradeSmijeBitVidljiv(uMobilnomFokusu: boolean): boolean {
  return !uMobilnomFokusu;
}

function tekstBravo(nagrada: Pick<NagradaZaRijec, 'duljina' | 'rijetkost'>): string | null {
  const dijelovi: string[] = [];
  if (nagrada.duljina) dijelovi.push(PRIDJEV_DULJINE[nagrada.duljina]);
  if (nagrada.rijetkost) dijelovi.push(PRIDJEV_RIJETKOSTI[nagrada.rijetkost]);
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

/** Spoji retke bez duplikata, zadrži redoslijed. */
export function spojiRetkeToastaNagrade(
  ...izvori: ReadonlyArray<readonly string[] | null | undefined>
): string[] {
  const rezultat: string[] = [];
  for (const izvor of izvori) {
    if (!izvor) continue;
    for (const redak of izvor) {
      if (!redak || rezultat.includes(redak)) continue;
      rezultat.push(redak);
    }
  }
  return rezultat;
}

/**
 * Sastavi toast samo za dugu/rijetku nagradu i stvarno novu riječ u kolekciji.
 * XP i dostignuća namjerno nisu dio ovog feedbacka (#189).
 */
export function sastaviToastNagradePoteza(ulaz: UlazToastaNagrade): SadrzajToastaNagrade | null {
  const retci = spojiRetkeToastaNagrade(
    ulaz.nagrada ? [tekstBravo(ulaz.nagrada)].filter((x): x is string => Boolean(x)) : null,
    ulaz.otkljucavanje ? [tekstKolekcije(ulaz.otkljucavanje)].filter((x): x is string => Boolean(x)) : null,
  );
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
