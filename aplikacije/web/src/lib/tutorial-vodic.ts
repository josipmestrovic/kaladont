import type { TutorialKorak } from 'zajednicko';

export type UlazKorakaTutoriala = {
  kontekst: string | null | undefined;
  mojIgracId: string | null;
  naPotezuId: string | null;
  zadnjaRijecIgracId: string | null;
  zadnjaRijec: string | null;
  igraci: readonly { igracId: string; nadimak: string }[];
  prihvaceniPoteziIgraca: number;
  eliminacijaVidljiva: boolean;
  partijaZavrsena: boolean;
  razumioAvatar: boolean;
  razumioUnos: boolean;
  razumioBota1: boolean;
  razumioBota2: boolean;
  razumioSamostalno: boolean;
  razumioIspadanje: boolean;
  /** Zapamćeni potez bota 1 — ostaje i kad bot 2 već odigra. */
  rijecBota1: string | null;
  rijecBota2: string | null;
};

export function odrediKorakTutoriala(ulaz: UlazKorakaTutoriala): TutorialKorak | null {
  if (ulaz.kontekst !== 'tutorial') return null;
  if (ulaz.partijaZavrsena) return 'zavrsetak';
  if (ulaz.eliminacijaVidljiva && !ulaz.razumioIspadanje) return 'ispadanje';
  if (!ulaz.razumioAvatar) return 'avatar';
  if (!ulaz.razumioUnos) return 'unos';

  const botovi = ulaz.igraci.filter((i) => i.igracId !== ulaz.mojIgracId);
  const bot1 = botovi[0];
  const bot2 = botovi[1];
  if (bot1 && ulaz.rijecBota1 && !ulaz.razumioBota1) {
    return 'bot1';
  }
  if (ulaz.razumioBota1 && bot2 && ulaz.rijecBota2 && !ulaz.razumioBota2) {
    return 'bot2';
  }
  if (
    ulaz.razumioBota2
    && ulaz.naPotezuId === ulaz.mojIgracId
    && ulaz.prihvaceniPoteziIgraca >= 1
    && !ulaz.razumioSamostalno
  ) {
    return 'samostalno';
  }
  return null;
}
