/**
 * Mali kontrolirani rječnik za testove - digrafi, iznimke, mrtvi parovi, lanci,
 * leksemske grupe (ADR-013). Testovi ne ovise o pravom hrLexu (testiranje.md).
 */
import { prvaDva } from '../src/grafemi.js';
import type { RjecnikSucelje } from '../src/pravila.js';

export const RIJECNIK_TEST: readonly string[] = [
  'kaladont',
  'konj',
  'kralj',
  'aljkavost',
  'ulje',
  'ljepota',
  'bedž',
  'džamija',
  'ljubav',
  'njegovatelj',
  'njegovatelja',
  'njegovateljica',
  'njegovateljice',
  'njegovateljici',
  'injekcija',
  'konjunkcija',
  'uš',
  'šarena',
  'narukvica',
  'cadenica',
  'antena',
  'novak',
  'kutija',
  'jabuka',
  'akacija',
  'jastuk',
  'kula',
  'lava',
  'vatra',
  'raketa',
  'tava',
  'vaza',
  'zavjesa',
  'sat',
  'ana',
  'ane',
  'ivan',
  'ivana',
  'ivanu',
];

/** Obitelji oblika za testove leksemskih grupa (RS-28/RS-29). */
const OBITELJI: Record<string, readonly string[]> = {
  dobar: ['pridjev:dobar:poz'],
  dobra: ['pridjev:dobar:poz'],
  // Višekategorijski oblik: pridjev + prilog + imenica (RS-29)
  dobro: ['pridjev:dobar:poz', 'prilog:dobro:poz', 'imenica:dobro'],
  bolji: ['pridjev:dobar:komp'],
  najbolji: ['pridjev:dobar:sup'],
  pisati: ['glagol:pisati'],
  napisati: ['glagol:napisati'],
  ana: ['vlastito_ime:ana'],
  ane: ['vlastito_ime:ana'],
  ivan: ['vlastito_ime:ivan'],
  ivana: ['vlastito_ime:ivan', 'vlastito_ime:ivana'],
  ivanu: ['vlastito_ime:ivan', 'vlastito_ime:ivana'],
  // #199: muški/ženski oblici + padeži — zajednička leksemska grupa
  njegovatelj: ['imenica:njegovatelj'],
  njegovatelja: ['imenica:njegovatelj'],
  njegovateljica: ['imenica:njegovateljica', 'imenica:njegovatelj'],
  njegovateljice: ['imenica:njegovateljica', 'imenica:njegovatelj'],
  njegovateljici: ['imenica:njegovateljica', 'imenica:njegovatelj'],
};

/** Riječ -> grupe: obitelji gore, sve ostalo vlastita jednočlana grupa. */
export const GRUPE_TEST: ReadonlyMap<string, readonly string[]> = new Map([
  ...RIJECNIK_TEST.map((rijec): [string, readonly string[]] => [rijec, [`test:${rijec}`]]),
  ...Object.entries(OBITELJI),
]);

export function stvoriTestniRjecnik(): RjecnikSucelje {
  const jeIgriva = (rijec: string, iskoristene: ReadonlySet<string>): boolean =>
    (GRUPE_TEST.get(rijec) ?? []).every((grupa) => !iskoristene.has(grupa));

  return {
    jePostojecaRijec: (rijec) => GRUPE_TEST.has(rijec),
    jeVlastitoIme: () => false,
    grupeZa: (rijec) => GRUPE_TEST.get(rijec) ?? [],
      vrsteZa: () => ['imenica'],
    postojeRijeciNa: (dvaGrafema) => [...GRUPE_TEST.keys()].some((rijec) => prvaDva(rijec) === dvaGrafema),
    imaSlobodnuRijecNa: (dvaGrafema, iskoristene) =>
      [...GRUPE_TEST.keys()].some((rijec) => prvaDva(rijec) === dvaGrafema && jeIgriva(rijec, iskoristene)),
    nasumicnaPocetnaRijec: (iskoristene) => {
      const rijec = [...GRUPE_TEST.keys()].find((kandidat) => jeIgriva(kandidat, iskoristene));
      return rijec ? { rijec, izvor: 'sigurni_skup' } : null;
    },
  };
}
