import { describe, expect, it } from 'vitest';
import type { AgregatLevelaIzazovaDto, StavkaKatalogaIzazovaDto } from 'zajednicko';
import {
  ariaTekstNapretkaFormata,
  ariaTekstNapretkaLevela,
  tekstSljedecegUnlocka,
  tekstZvjezdicaIzazivaca,
  trebaPocniOvdje,
} from './izazov-mapa.js';

const level: AgregatLevelaIzazovaDto = {
  level: 1,
  naziv: 'Početnik',
  profileId: 'pocetnik',
  zavrseno: 7,
  ukupno: 15,
  status: 'dostupan',
  formati: [],
};

describe('izazov mapa', () => {
  it('aria tekstovi i zvjezdice', () => {
    expect(ariaTekstNapretkaLevela(level)).toBe('7 od 15 izazova na razini Početnik');
    expect(ariaTekstNapretkaFormata('Dvoboj', 3, 5)).toBe('3 od 5 izazova u formatu Dvoboj');
    expect(tekstZvjezdicaIzazivaca(2)).toBe('★★☆☆☆');
    expect(trebaPocniOvdje(0, 'IZ-L1-DV-01')).toBe(true);
    expect(trebaPocniOvdje(1, 'IZ-L1-DV-01')).toBe(false);
  });

  it('sljedeći unlock za zaključani finale', () => {
    const katalog = [
      {
        id: 'IZ-L1-DV-05',
        level: 1,
        format: 'DV',
        redoslijedUFormatu: 5,
        status: 'zakljucan',
        razlogZakljucavanja: { vrsta: 'prethodni_izazovi_formata', nedostaje: ['IZ-L1-DV-03', 'IZ-L1-DV-04'] },
      },
    ] as StavkaKatalogaIzazovaDto[];
    expect(tekstSljedecegUnlocka(katalog, level)).toBe(
      'Sljedeće: završni izazov formata Dvoboj (još 2)',
    );
  });
});
