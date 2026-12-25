import type { ModPartije } from 'zajednicko';
import { putanjaJavnogReda } from './igraj-rute.js';

export type FormatBrzeIgre = 'dvoboj' | 'troboj';

export const OPCIJE_BRZE_IGRE: readonly {
  format: FormatBrzeIgre;
  mod: ModPartije;
  naziv: string;
  opis: string;
  ikona: string;
  testId: string;
}[] = [
  {
    format: 'dvoboj',
    mod: 'dva_igraca',
    naziv: '2 igrača (Dvoboj)',
    opis: 'Klasična pravila, 30 s po potezu.',
    ikona: '/ikone/17-soba-2-igraca.webp',
    testId: 'popup-brza-igra-dvoboj',
  },
  {
    format: 'troboj',
    mod: 'tri_igraca',
    naziv: '3 igrača (Troboj)',
    opis: 'Klasična pravila, 30 s po potezu.',
    ikona: '/ikone/format-troboj-tri-nasmijana-igraca.webp',
    testId: 'popup-brza-igra-troboj',
  },
];

export function putanjaZaFormatBrzeIgre(format: FormatBrzeIgre): string {
  const opcija = OPCIJE_BRZE_IGRE.find((stavka) => stavka.format === format);
  if (!opcija) return putanjaJavnogReda('tri_igraca', 'klasicni');
  return putanjaJavnogReda(opcija.mod, 'klasicni');
}
