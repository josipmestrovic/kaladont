import type {
  AgregatLevelaIzazovaDto,
  FormatIzazova,
  IdIzazova,
  StavkaKatalogaIzazovaDto,
} from 'zajednicko';
import { NAZIVI_FORMATA_IZAZOVA, NAZIVI_LEVELA_IZAZOVA } from 'zajednicko';

export function ariaTekstNapretkaLevela(level: AgregatLevelaIzazovaDto): string {
  return `${level.zavrseno} od ${level.ukupno} izazova na razini ${level.naziv}`;
}

export function ariaTekstNapretkaFormata(naziv: string, zavrseno: number, ukupno: number): string {
  return `${zavrseno} od ${ukupno} izazova u formatu ${naziv}`;
}

export function postotakNapretka(zavrseno: number, ukupno: number): number {
  if (ukupno <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((zavrseno / ukupno) * 100)));
}

export function tekstZvjezdicaIzazivaca(zvjezdice: number): string {
  const n = Math.max(0, Math.min(5, Math.floor(zvjezdice)));
  return `${'★'.repeat(n)}${'☆'.repeat(5 - n)}`;
}

export function trebaPocniOvdje(
  zavrsenoUkupno: number,
  challengeId: IdIzazova,
): boolean {
  return zavrsenoUkupno === 0 && challengeId === 'IZ-L1-DV-01';
}

export function tekstSljedecegUnlocka(
  katalog: readonly StavkaKatalogaIzazovaDto[],
  level: AgregatLevelaIzazovaDto,
): string | null {
  if (level.status === 'zakljucan') return null;
  if (level.status === 'zavrsen') {
    const sljedeci = (level.level + 1) as 2 | 3 | 4 | 5;
    if (sljedeci <= 4) {
      return `Sljedeće: razina ${NAZIVI_LEVELA_IZAZOVA[sljedeci as 1 | 2 | 3 | 4]}`;
    }
    return null;
  }

  for (const format of ['DV', 'TR', 'CE'] as FormatIzazova[]) {
    const finale = katalog.find(
      (s) => s.level === level.level && s.format === format && s.redoslijedUFormatu === 5,
    );
    if (finale?.status === 'zakljucan') {
      const nedostaje = finale.razlogZakljucavanja?.vrsta === 'prethodni_izazovi_formata'
        ? finale.razlogZakljucavanja.nedostaje.length
        : 0;
      if (nedostaje > 0) {
        return `Sljedeće: završni izazov formata ${NAZIVI_FORMATA_IZAZOVA[format]} (još ${nedostaje})`;
      }
    }
  }

  const preostalo = level.ukupno - level.zavrseno;
  if (preostalo > 0 && level.level < 4) {
    return `Još ${preostalo} izazova do razine ${NAZIVI_LEVELA_IZAZOVA[(level.level + 1) as 2 | 3 | 4]}`;
  }
  return null;
}
