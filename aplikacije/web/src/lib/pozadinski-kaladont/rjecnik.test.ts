import { describe, expect, it } from 'vitest';
import { grafemi, jeDopustenOblikRijeci, prvaDva, zadnjaDva } from 'zajednicko';
import { ocistiSlijepeUlice } from './graf-fonda.js';
import { izgradiIndeks } from './indeks-rijeci.js';
import {
  BROJ_MRTVIH_RIJECI,
  MRTVA_SLOVA,
  MRTVE_PO_POCETKU,
  MRTVE_RIJECI,
} from './mrtve-rijeci.js';
import { BROJ_RIJECI_U_FONDU, POSEDNA_RIJEC_KALADONT, POZADINSKI_FOND } from './rjecnik.js';

describe('pozadinski rječnik', () => {
  it('ima 1000–1500 običnih riječi za kontinuirano igranje', () => {
    expect(BROJ_RIJECI_U_FONDU).toBeGreaterThanOrEqual(1000);
    expect(BROJ_RIJECI_U_FONDU).toBeLessThanOrEqual(1500);
    expect(BROJ_RIJECI_U_FONDU).toBe(POZADINSKI_FOND.length);
  });

  it('normalizira i dopušta samo hrvatske grafeme', () => {
    for (const stavka of POZADINSKI_FOND) {
      expect(stavka.rijec).toBe(stavka.rijec.normalize('NFC').toLowerCase());
      expect(jeDopustenOblikRijeci(stavka.rijec)).toBe(true);
      expect(grafemi(stavka.rijec).length).toBeGreaterThanOrEqual(2);
      expect(stavka.grupe.length).toBeGreaterThan(0);
    }
  });

  it('nema duplikata u običnom fondu', () => {
    const rijeci = POZADINSKI_FOND.map((s) => s.rijec);
    expect(new Set(rijeci).size).toBe(rijeci.length);
  });

  it('ne sadrži posebnu riječ kaladont u običnom ni mrtvom fondu', () => {
    expect(POZADINSKI_FOND.some((s) => s.rijec === POSEDNA_RIJEC_KALADONT)).toBe(false);
    expect(MRTVE_RIJECI.some((s) => s.rijec === POSEDNA_RIJEC_KALADONT)).toBe(false);
  });

  it('nema preklapanja običnog i mrtvog fonda', () => {
    const obicne = new Set(POZADINSKI_FOND.map((s) => s.rijec));
    for (const stavka of MRTVE_RIJECI) {
      expect(obicne.has(stavka.rijec)).toBe(false);
    }
  });

  it('svaka obična riječ ima barem jedan običan nastavak', () => {
    const rijeci = POZADINSKI_FOND.map((s) => s.rijec);
    expect(ocistiSlijepeUlice(rijeci)).toHaveLength(rijeci.length);
    const poPocetku = new Map<string, string[]>();
    for (const rijec of rijeci) {
      const kljuc = prvaDva(rijec);
      const lista = poPocetku.get(kljuc);
      if (lista) lista.push(rijec);
      else poPocetku.set(kljuc, [rijec]);
    }
    for (const rijec of rijeci) {
      const nastavci = (poPocetku.get(zadnjaDva(rijec)) ?? []).filter((k) => k !== rijec);
      expect(nastavci.length).toBeGreaterThan(0);
    }
  });

  it('postoje obične riječi koje završavaju na ka i koje počinju na ka', () => {
    expect(POZADINSKI_FOND.some((s) => zadnjaDva(s.rijec) === 'ka')).toBe(true);
    expect(POZADINSKI_FOND.some((s) => prvaDva(s.rijec) === 'ka')).toBe(true);
  });

  it('indeksira sve riječi po početnim grafemima', () => {
    const indeks = izgradiIndeks(POZADINSKI_FOND);
    expect(indeks.sve.length).toBe(POZADINSKI_FOND.length);

    for (const stavka of indeks.sve) {
      expect(stavka.pocetak).toBe(prvaDva(stavka.rijec));
      expect(stavka.nastavak).toBe(zadnjaDva(stavka.rijec));
      const lista = indeks.poPocetku.get(stavka.pocetak) ?? [];
      expect(lista.some((x) => x.rijec === stavka.rijec)).toBe(true);
    }
  });

  it('obrađuje digrafe i iznimke kroz zajedničke funkcije', () => {
    expect(grafemi('njiva')[0]).toBe('nj');
    expect(prvaDva('njiva')).toBe('nji');
    expect(grafemi('ljubav')[0]).toBe('lj');
    expect(grafemi('džep')[0]).toBe('dž');
    expect(prvaDva('injekcija')).toBe('in');
  });

  it('mrtve riječi imaju mrtav završetak i dostižan prefiks', () => {
    expect(BROJ_MRTVIH_RIJECI).toBe(MRTVE_RIJECI.length);
    expect(MRTVE_RIJECI.length).toBeGreaterThan(10);
    const mrtvaSlova = new Set(MRTVA_SLOVA);
    const obicniZavrseci = new Set(POZADINSKI_FOND.map((s) => zadnjaDva(s.rijec)));
    for (const stavka of MRTVE_RIJECI) {
      expect(stavka.prvaDva).toBe(prvaDva(stavka.rijec));
      expect(stavka.zadnjaDva).toBe(zadnjaDva(stavka.rijec));
      expect(mrtvaSlova.has(stavka.zadnjaDva)).toBe(true);
      expect(obicniZavrseci.has(stavka.prvaDva)).toBe(true);
      expect(POZADINSKI_FOND.some((s) => prvaDva(s.rijec) === stavka.zadnjaDva)).toBe(false);
      const lista = MRTVE_PO_POCETKU.get(stavka.prvaDva) ?? [];
      expect(lista.some((x) => x.rijec === stavka.rijec)).toBe(true);
    }
  });
});
