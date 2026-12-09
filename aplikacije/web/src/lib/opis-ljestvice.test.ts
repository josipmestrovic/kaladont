import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  BROJ_AKTIVNIH_IZAZOVA,
  MAKSIMALNO_NAJOPASNIJIH_RIJECI,
  METRIKE_LJESTVICA,
  METRIKE_NAPRETKA_LJESTVICA,
  PRAG_ELIMINACIJA_NAJOPASNIJIH,
  RAZDOBLJA_LJESTVICA,
  minimumIgaraZaMetriku,
  minimumPrihvacenihPotezaZaRazdoblje,
} from 'zajednicko';
import { opisLjestvice, opisNajopasnijihRijeci, type OpisLjestvice } from './opis-ljestvice.js';

function spoji(opis: OpisLjestvice): string {
  return [...opis.sazetak, opis.uvjeti ?? '', ...opis.detalji].join(' ');
}

describe('opis ljestvice', () => {
  it('ne upisuje brojke u tekstualne literale', () => {
    const izvor = readFileSync(fileURLToPath(new URL('./opis-ljestvice.ts', import.meta.url)), 'utf8');
    const bezKomentara = izvor.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    const literali = bezKomentara.match(/(['"`])(?:\\.|(?!\1)[\s\S])*?\1/g) ?? [];
    for (const literal of literali) {
      expect(literal, literal).not.toMatch(/\d/);
    }
  });

  it('svaka metrika ima sažetak od najviše tri rečenice', () => {
    for (const metrika of METRIKE_LJESTVICA) {
      const opis = opisLjestvice(metrika, 'dnevno');
      expect(opis.sazetak.length, metrika).toBeGreaterThan(0);
      expect(opis.sazetak.length, metrika).toBeLessThanOrEqual(3);
    }
    const rijeci = opisNajopasnijihRijeci();
    expect(rijeci.sazetak.length).toBeGreaterThan(0);
    expect(rijeci.sazetak.length).toBeLessThanOrEqual(3);
  });

  it('brojeve praga slaže iz helpera i mijenja ih s razdobljem', () => {
    const dnevno = opisLjestvice('prosjek_bodova', 'dnevno');
    const tjedno = opisLjestvice('prosjek_bodova', 'tjedno');
    expect(spoji(dnevno)).toContain(String(minimumIgaraZaMetriku('prosjek_bodova', 'dnevno')));
    expect(spoji(tjedno)).toContain(String(minimumIgaraZaMetriku('prosjek_bodova', 'tjedno')));
    expect(spoji(dnevno)).not.toBe(spoji(tjedno));

    const brzi = opisLjestvice('najbrzi_igraci', 'dnevno');
    const tekstBrzih = spoji(brzi);
    expect(tekstBrzih).toContain(String(minimumIgaraZaMetriku('najbrzi_igraci', 'dnevno')));
    expect(tekstBrzih).toContain(String(minimumPrihvacenihPotezaZaRazdoblje('dnevno')));
    expect(tekstBrzih).toMatch(/igra/i);
    expect(tekstBrzih).toMatch(/potez/i);
    expect(spoji(opisLjestvice('najbrzi_igraci', 'tjedno'))).toContain(
      String(minimumPrihvacenihPotezaZaRazdoblje('tjedno')),
    );
  });

  it('rečenica praga najbržih igrača nema dupli naziv poteza', () => {
    const dnevnoIgre = minimumIgaraZaMetriku('najbrzi_igraci', 'dnevno');
    const dnevnoPotezi = minimumPrihvacenihPotezaZaRazdoblje('dnevno');
    expect(opisLjestvice('najbrzi_igraci', 'dnevno').uvjeti).toBe(
      `Za ulazak treba najmanje ${dnevnoIgre} završenih Brzih igara. Uz to treba najmanje ${dnevnoPotezi} prihvaćenih poteza.`,
    );
    const tjednoIgre = minimumIgaraZaMetriku('najbrzi_igraci', 'tjedno');
    const tjednoPotezi = minimumPrihvacenihPotezaZaRazdoblje('tjedno');
    expect(opisLjestvice('najbrzi_igraci', 'tjedno').uvjeti).toBe(
      `Za ulazak treba najmanje ${tjednoIgre} završenih Brzih igara. Uz to treba najmanje ${tjednoPotezi} prihvaćenih poteza.`,
    );
  });

  it('niz pobjeda ni u jednom razdoblju ne traži pet ni deset igara', () => {
    for (const razdoblje of RAZDOBLJA_LJESTVICA) {
      const tekst = spoji(opisLjestvice('niz_pobjeda', razdoblje));
      expect(tekst, razdoblje).toContain(String(minimumIgaraZaMetriku('niz_pobjeda', razdoblje)));
      expect(tekst, razdoblje).not.toMatch(/\b5\b|\b10\b/);
      expect(tekst).toMatch(/pobjed/i);
    }
  });

  it('napredak nema prag igara, a izazivači koriste broj aktivnih izazova', () => {
    for (const metrika of METRIKE_NAPRETKA_LJESTVICA) {
      const opis = opisLjestvice(metrika, 'godisnje');
      expect(opis.uvjeti).toBe('Nema vremenskog filtera ni minimalnog broja igara.');
      expect(spoji(opis)).not.toMatch(/za ulazak treba/i);
    }
    expect(spoji(opisLjestvice('izazovi', 'dnevno'))).toContain(String(BROJ_AKTIVNIH_IZAZOVA));
  });

  it('najopasnije riječi koriste prag i gornju granicu', () => {
    const tekst = spoji(opisNajopasnijihRijeci());
    expect(tekst).toContain(String(PRAG_ELIMINACIJA_NAJOPASNIJIH));
    expect(tekst).toContain(String(MAKSIMALNO_NAJOPASNIJIH_RIJECI));
    expect(tekst).toMatch(/botov/i);
    expect(tekst).toMatch(/privatn/i);
  });
});
