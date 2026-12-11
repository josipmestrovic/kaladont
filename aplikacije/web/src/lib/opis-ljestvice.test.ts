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
    const izvor = readFileSync(
      fileURLToPath(new URL('./opis-ljestvice.ts', import.meta.url)),
      'utf8',
    );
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

  it('brojeve praga i razdoblje slaže iz helpera', () => {
    const dnevno = opisLjestvice('prosjek_bodova', 'dnevno');
    const tjedno = opisLjestvice('prosjek_bodova', 'tjedno');
    const mjesecno = opisLjestvice('prosjek_bodova', 'mjesecno');
    expect(spoji(dnevno)).toContain('u tekućem danu');
    expect(spoji(tjedno)).toContain('u tekućem tjednu');
    expect(spoji(mjesecno)).toContain('u tekućem mjesecu');
    expect(spoji(opisLjestvice('prosjek_bodova', 'godisnje'))).toContain('u tekućoj godini');
    expect(spoji(dnevno)).toContain(String(minimumIgaraZaMetriku('prosjek_bodova', 'dnevno')));
    expect(spoji(tjedno)).toContain(String(minimumIgaraZaMetriku('prosjek_bodova', 'tjedno')));
    expect(spoji(dnevno)).not.toBe(spoji(tjedno));

    const brziDnevno = opisLjestvice('najbrzi_igraci', 'dnevno');
    const brziTjedno = opisLjestvice('najbrzi_igraci', 'tjedno');
    expect(spoji(brziDnevno)).toContain('u tekućem danu');
    expect(spoji(brziTjedno)).toContain('u tekućem tjednu');
    expect(spoji(brziDnevno)).toContain(String(minimumIgaraZaMetriku('najbrzi_igraci', 'dnevno')));
    expect(spoji(brziTjedno)).toContain(String(minimumIgaraZaMetriku('najbrzi_igraci', 'tjedno')));
    expect(spoji(brziDnevno)).toContain(String(minimumPrihvacenihPotezaZaRazdoblje('dnevno')));
    expect(spoji(brziTjedno)).toContain(String(minimumPrihvacenihPotezaZaRazdoblje('tjedno')));
    expect(spoji(brziDnevno)).toContain('Brzih igara');
    expect(spoji(brziDnevno)).toContain('poteza');
    expect(spoji(brziDnevno)).not.toBe(spoji(brziTjedno));
    expect(brziDnevno.detalji).toEqual([]);
  });

  it('rečenica praga najbržih igrača broji igre i prihvaćene poteze', () => {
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
      const opis = opisLjestvice('niz_pobjeda', razdoblje);
      const tekst = spoji(opis);
      expect(tekst, razdoblje).toContain(String(minimumIgaraZaMetriku('niz_pobjeda', razdoblje)));
      expect(tekst, razdoblje).not.toMatch(/\b5\b|\b10\b/);
      expect(opis.uvjeti).toMatch(/pobjed/i);
      expect(opis.detalji, razdoblje).toEqual([]);
    }
    expect(opisLjestvice('niz_pobjeda', 'tjedno').uvjeti).toBe(
      'Za ulazak treba najmanje 1 završenu Brzu igru i barem jednu pobjedu.',
    );
  });

  it('napredak nema prag igara', () => {
    expect(opisLjestvice('iskustvo', 'godisnje').sazetak).toEqual(['Rangira se ukupni XP.']);
    expect(opisLjestvice('iskustvo', 'godisnje').uvjeti).toBe(
      'Nema posebnih uvjeta. Ostvari 1 XP i pojavit ćeš se na listi.',
    );
    expect(opisLjestvice('kolekcija', 'godisnje').uvjeti).toBe(
      'Dodaj 1 riječ u kolekciju i bit ćeš na ljestvici.',
    );
    expect(opisLjestvice('izazovi', 'godisnje').sazetak).toEqual([
      'Rangira se broj različitih uspješno završenih izazova.',
    ]);
    expect(opisLjestvice('izazovi', 'godisnje').uvjeti).toBe('Dovoljno je pobjediti u 1 izazovu.');
    expect(opisLjestvice('dostignuca', 'godisnje').uvjeti).toBeNull();
    for (const metrika of METRIKE_NAPRETKA_LJESTVICA) {
      const opis = opisLjestvice(metrika, 'godisnje');
      expect(spoji(opis), metrika).not.toMatch(/za ulazak treba/i);
      expect(opis.detalji, metrika).toEqual([]);
    }
    expect(spoji(opisLjestvice('izazovi', 'dnevno'))).not.toContain(String(BROJ_AKTIVNIH_IZAZOVA));
  });

  it('najopasnije riječi koriste prag i gornju granicu', () => {
    const tekst = spoji(opisNajopasnijihRijeci());
    expect(tekst).toContain(String(PRAG_ELIMINACIJA_NAJOPASNIJIH));
    expect(tekst).toContain(String(MAKSIMALNO_NAJOPASNIJIH_RIJECI));
    expect(tekst).toMatch(/botov/i);
    expect(tekst).toMatch(/privatn/i);
  });
});
