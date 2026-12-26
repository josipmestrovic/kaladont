import {
  POVEZNICA_IZAZOVI,
  POVEZNICA_LJESTVICE,
  POVEZNICA_POCETNA,
  poveznicaJavnogProfila,
} from './konstante.js';
import { oblikPoBroju, oblikRijeci } from './gramatika.js';
import type {
  KontekstDijeljenjaPartije,
  RazdobljeDijeljenjaLjestvice,
  UlazDijeljenjaDnevnogIzazova,
  UlazDijeljenjaIzazovaPojedinacno,
  UlazDijeljenjaIzazovaUkupno,
  UlazDijeljenjaLjestvice,
  UlazDijeljenjaPartije,
  UlazDijeljenjaDostignuca,
  UlazDijeljenjaKolekcije,
  UlazDijeljenjaProfila,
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
    `Završio sam Izazov ${ulaz.varijanta} na kaladont.hr`,
    POVEZNICA_IZAZOVI,
  ]);
}

export function tekstDijeljenjaDnevnogIzazova(ulaz: UlazDijeljenjaDnevnogIzazova): string {
  return spojiRedove([
    `Odigrao sam Izazov dana: ${ulaz.razina} · ${ulaz.format} · ${ulaz.varijanta}`,
    'Izazovi me',
    POVEZNICA_IZAZOVI,
  ]);
}

function tekstJavnihIgara(broj: number): string | null {
  if (broj <= 0) return null;
  const oblik = oblikPoBroju(broj, 'javna igra', 'javne igre', 'javnih igara');
  return `${broj} ${oblik}`;
}

/** Registrirani dijele javni URL prikazanog profila; gost samo sažetak i naslovnicu. */
export function tekstDijeljenjaDostignuca(ulaz: UlazDijeljenjaDostignuca): string {
  const razina = Number.isFinite(ulaz.razina) ? Math.max(0, Math.floor(ulaz.razina)) : 0;
  const maksimum = Number.isFinite(ulaz.maksimalnaRazina) ? Math.max(1, Math.floor(ulaz.maksimalnaRazina)) : 1;
  const naziv = ulaz.naziv.trim() || 'Dostignuće';
  const sazetak = `${naziv} · ${razina}/${maksimum}★`;
  if (!ulaz.javniIgracId) {
    return spojiRedove(['Kaladont — dostignuće', sazetak, POVEZNICA_POCETNA]);
  }
  return spojiRedove(['Kaladont — dostignuće', sazetak, poveznicaJavnogProfila(ulaz.javniIgracId)]);
}

/** Registrirani dijele javni URL profila; gost samo sažetak i naslovnicu. */
export function tekstDijeljenjaKolekcije(ulaz: UlazDijeljenjaKolekcije): string {
  const broj = Number.isFinite(ulaz.brojRijeci) ? Math.max(0, Math.floor(ulaz.brojRijeci)) : 0;
  const razina = ulaz.razina.trim() || 'Početnik';
  const sazetak = `${razina} · ${broj} ${oblikRijeci(broj)}`;
  if (!ulaz.javniIgracId) {
    return spojiRedove(['Kaladont — kolekcija', sazetak, POVEZNICA_POCETNA]);
  }
  return spojiRedove(['Kaladont — kolekcija', sazetak, poveznicaJavnogProfila(ulaz.javniIgracId)]);
}

/** Registrirani dijele javni URL; gost samo sažetak i naslovnicu. */
export function tekstDijeljenjaProfila(ulaz: UlazDijeljenjaProfila): string {
  const razina = Number.isFinite(ulaz.razina) ? Math.max(1, Math.floor(ulaz.razina)) : 1;
  if (!ulaz.javniIgracId) {
    const igre = tekstJavnihIgara(Math.max(0, Math.floor(ulaz.odigraneJavne)));
    return spojiRedove([
      'Kaladont — igram kao gost',
      igre ? `LVL ${razina} · ${igre}` : `LVL ${razina}`,
      POVEZNICA_POCETNA,
    ]);
  }
  const nadimak = ulaz.nadimak.trim() || 'Igrač';
  const rang = ulaz.rang.trim() || 'Piskaralo';
  return spojiRedove([
    'Kaladont — profil igrača',
    `${nadimak} · LVL ${razina} · ${rang}`,
    poveznicaJavnogProfila(ulaz.javniIgracId),
  ]);
}
