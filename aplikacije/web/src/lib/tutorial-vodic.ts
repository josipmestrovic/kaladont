import type { TutorialKorak, TutorialPauzaRazlog } from 'zajednicko';

export type UlazKorakaTutoriala = {
  kontekst: string | null | undefined;
  pauza: TutorialPauzaRazlog | null | undefined;
  eliminacijaVidljiva: boolean;
  partijaZavrsena: boolean;
  razumioAvatar: boolean;
  razumioUnos: boolean;
  razumioPredaju: boolean;
  razumioIspadanje: boolean;
};

/** Dok traje pauza nakon igračeve riječi, unos drži tu riječ umjesto sljedećeg prefiksa. */
export function tutorialRijecZakljucanaUUnosu(ulaz: {
  kontekst: string | null | undefined;
  pauza: TutorialPauzaRazlog | null | undefined;
  zadnjaRijec: string | null | undefined;
  zadnjaRijecIgracId: string | null | undefined;
  mojIgracId: string | null | undefined;
}): string | null {
  if (ulaz.kontekst !== 'tutorial') return null;
  if (ulaz.pauza !== 'ispadanje' && ulaz.pauza !== 'cestitka') return null;
  if (!ulaz.zadnjaRijec || !ulaz.mojIgracId || ulaz.zadnjaRijecIgracId !== ulaz.mojIgracId) return null;
  return ulaz.zadnjaRijec;
}

export function odrediKorakTutoriala(ulaz: UlazKorakaTutoriala): TutorialKorak | null {
  if (ulaz.kontekst !== 'tutorial') return null;
  // Pauza na poslužitelju drži popup dok `tutorial:nastavi` stvarno ne nastavi partiju.
  if (ulaz.pauza === 'ispadanje') return 'ispadanje';
  if (ulaz.eliminacijaVidljiva && !ulaz.razumioIspadanje) return 'ispadanje';
  if (ulaz.partijaZavrsena) return 'zavrsetak';
  if (ulaz.pauza === 'cestitka') return 'cestitka';
  if (ulaz.pauza === 'prilika') return 'prilika';
  if (ulaz.pauza === 'uvod') {
    if (!ulaz.razumioAvatar) return 'avatar';
    if (!ulaz.razumioUnos) return 'unos';
    return 'predaja';
  }
  if (!ulaz.razumioAvatar || !ulaz.razumioUnos || !ulaz.razumioPredaju) {
    if (!ulaz.razumioAvatar) return 'avatar';
    if (!ulaz.razumioUnos) return 'unos';
    if (!ulaz.razumioPredaju) return 'predaja';
  }
  return null;
}
