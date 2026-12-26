import {
  jeVremenskaMetrika,
  type MetrikaLjestvice,
  type PozicijaNaLjestvici,
  type RazdobljeLjestvice,
} from 'zajednicko';
import { oblikPoBroju } from './dijeljenje/gramatika.js';

const ULAZ_NA_LJESTVICU: Record<RazdobljeLjestvice, string> = {
  dnevno: 'dnevnu ljestvicu',
  tjedno: 'tjednu ljestvicu',
  mjesecno: 'mjesečnu ljestvicu',
  godisnje: 'godišnju ljestvicu',
  svih_vremena: 'ljestvicu svih vremena',
};

function brzihIgaraZaOdigrati(broj: number): string {
  return `${broj} ${oblikPoBroju(broj, 'Brzu igru', 'Brze igre', 'Brzih igara')}`;
}

function prihvacenihPoteza(broj: number): string {
  return `${broj} ${oblikPoBroju(broj, 'prihvaćeni potez', 'prihvaćena poteza', 'prihvaćenih poteza')}`;
}

export interface PraznoStanjeLjestvice {
  naslov: string;
  ctaBrzaIgra: boolean;
}

/** Motivacijski empty state iz stvarnog statusa API-ja, bez izmišljenih brojeva. */
export function praznoStanjeLjestvice(
  pozicija: PozicijaNaLjestvici,
  metrika: MetrikaLjestvice,
  razdoblje: RazdobljeLjestvice,
): PraznoStanjeLjestvice | null {
  const cilj = jeVremenskaMetrika(metrika) ? ULAZ_NA_LJESTVICU[razdoblje] : 'ljestvicu';

  if (pozicija.status === 'nije_igrano' || pozicija.status === 'nedovoljan_broj_igara') {
    const nedostaje = pozicija.nedostajeIgara ?? pozicija.minimumIgara;
    if (nedostaje <= 0) return null;
    const odigrane = pozicija.odigraneIgre ?? 0;
    const glagol = odigrane <= 0 ? 'Odigraj' : 'Odigraj još';
    return {
      naslov: `${glagol} ${brzihIgaraZaOdigrati(nedostaje)} da uđeš na ${cilj}`,
      ctaBrzaIgra: jeVremenskaMetrika(metrika),
    };
  }

  if (pozicija.status === 'nedovoljan_broj_poteza') {
    const nedostaje = pozicija.nedostajePoteza ?? 0;
    if (nedostaje <= 0) return null;
    return {
      naslov: `Odigraj još ${prihvacenihPoteza(nedostaje)} da uđeš na ${cilj}`,
      ctaBrzaIgra: true,
    };
  }

  return null;
}
