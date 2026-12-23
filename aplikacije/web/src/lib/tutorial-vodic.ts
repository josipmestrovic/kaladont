import type { TutorialKorak, TutorialPauzaRazlog } from 'zajednicko';

export type UlazKorakaTutoriala = {
  kontekst: string | null | undefined;
  pauza: TutorialPauzaRazlog | null | undefined;
  eliminacijaVidljiva: boolean;
  partijaZavrsena: boolean;
  razumioAvatar: boolean;
  razumioUnos: boolean;
  razumioIspadanje: boolean;
};

export function odrediKorakTutoriala(ulaz: UlazKorakaTutoriala): TutorialKorak | null {
  if (ulaz.kontekst !== 'tutorial') return null;
  if (ulaz.pauza === 'ispadanje' || (ulaz.eliminacijaVidljiva && !ulaz.razumioIspadanje && !ulaz.partijaZavrsena)) {
    return 'ispadanje';
  }
  if (ulaz.eliminacijaVidljiva && !ulaz.razumioIspadanje) return 'ispadanje';
  if (ulaz.partijaZavrsena) return 'zavrsetak';
  if (ulaz.pauza === 'cestitka') return 'cestitka';
  if (ulaz.pauza === 'prilika') return 'prilika';
  if (ulaz.pauza === 'uvod' || !ulaz.razumioAvatar || !ulaz.razumioUnos) {
    if (!ulaz.razumioAvatar) return 'avatar';
    if (!ulaz.razumioUnos) return 'unos';
  }
  return null;
}
