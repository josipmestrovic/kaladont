import {
  POVEZNICA_IZAZOVI,
  POVEZNICA_LJESTVICE,
  POVEZNICA_POCETNA,
} from './konstante.js';
import { oblikRijeci } from './gramatika.js';
import type {
  KontekstDijeljenjaPartije,
  RazdobljeDijeljenjaLjestvice,
  UlazDijeljenjaIzazovaPojedinacno,
  UlazDijeljenjaIzazovaUkupno,
  UlazDijeljenjaLjestvice,
  UlazDijeljenjaPartije,
} from './tipovi.js';

const NAZIV_KONTEKSTA: Record<KontekstDijeljenjaPartije, string> = {
  javna: 'Brza igra',
  privatna: 'Privatna soba',
  trening: 'Trening',
};

const RAZDOBLJE_U_TEKSTU: Record<RazdobljeDijeljenjaLjestvice, string> = {
  dnevno: 'danas',
  tjedno: 'ovaj tjedan',
  mjesecno: 'ovaj mjesec',
  godisnje: 'ove godine',
  svih_vremena: 'svih vremena',
};

function spojiRedove(redovi: Array<string | null | undefined>): string {
  return redovi.filter((red): red is string => red !== null && red !== undefined).join('\n');
}

function ishodPartije(ulaz: UlazDijeljenjaPartije): string {
  if (ulaz.pobjeda || ulaz.mjesto === 1) return 'pobjeda';
  if (ulaz.kontekst === 'trening' || ulaz.mod === 'dva_igraca') return 'poraz';
  return `${ulaz.mjesto}. mjesto`;
}

function detaljiPartije(ulaz: UlazDijeljenjaPartije): string {
  const dijelovi = [NAZIV_KONTEKSTA[ulaz.kontekst]];
  if (ulaz.brojRijeci !== null) {
    dijelovi.push(`${ulaz.brojRijeci} ${oblikRijeci(ulaz.brojRijeci)}`);
  }
  if (ulaz.kaladont) dijelovi.push('Kaladont!');
  return dijelovi.join(' · ');
}

export function tekstDijeljenjaPartije(ulaz: UlazDijeljenjaPartije): string {
  return spojiRedove([
    `Kaladont — ${ishodPartije(ulaz)}`,
    detaljiPartije(ulaz),
    '',
    'Izazovi me!',
    POVEZNICA_POCETNA,
  ]);
}

export function tekstDijeljenjaLjestvice(ulaz: UlazDijeljenjaLjestvice): string {
  const razdoblje = ulaz.razdoblje ? RAZDOBLJE_U_TEKSTU[ulaz.razdoblje] : null;
  const naslov = razdoblje
    ? `Kaladont — #${ulaz.mjesto} ${razdoblje}`
    : `Kaladont — #${ulaz.mjesto} · ${ulaz.nazivMetrike}`;
  const detalji = ulaz.format ? `${ulaz.nazivMetrike} · ${ulaz.format}` : ulaz.nazivMetrike;
  return spojiRedove([naslov, detalji, POVEZNICA_LJESTVICE]);
}

/** Oblik X/Y uvijek ide u genitiv množine: „Završeno 1/60 izazova”. */
export function tekstDijeljenjaIzazovaUkupno(ulaz: UlazDijeljenjaIzazovaUkupno): string {
  return spojiRedove([
    `Završeno ${ulaz.zavrseno}/${ulaz.ukupno} izazova na Kaladontu`,
    POVEZNICA_IZAZOVI,
  ]);
}

export function tekstDijeljenjaIzazovaPojedinacno(ulaz: UlazDijeljenjaIzazovaPojedinacno): string {
  return spojiRedove([
    `Riješen izazov: ${ulaz.razina} · ${ulaz.format} · ${ulaz.varijanta}`,
    POVEZNICA_IZAZOVI,
  ]);
}
