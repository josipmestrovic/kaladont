import { describe, expect, it } from 'vitest';
import {
  brojDostiznihMrtvihPrefiksa,
  dostizneMrtveRijeci,
  ocistiSlijepeUlice,
} from './graf-fonda.js';

describe('graf pozadinskog fonda', () => {
  it('izbacuje slijepu ulicu i lančano riječ koja ostane bez nastavka', () => {
    const ocisceno = ocistiSlijepeUlice(['tava', 'vatra', 'raketa', 'jastuk']);
    expect(ocisceno).not.toContain('jastuk');
    expect(ocisceno).toContain('tava');
    expect(ocisceno).toContain('raketa');
  });

  it('zadržava ciklus s barem jednim nastavkom', () => {
    const ocisceno = ocistiSlijepeUlice(['tava', 'vatra', 'raketa']);
    expect(ocisceno.sort()).toEqual(['raketa', 'tava', 'vatra'].sort());
  });

  it('nakon reza ponovno čisti slijepe ulice', () => {
    const puni = ocistiSlijepeUlice(['tava', 'vatra', 'raketa']);
    const rez = puni.filter((rijec) => rijec !== 'raketa');
    const ponovo = ocistiSlijepeUlice(rez);
    expect(ponovo).not.toContain('vatra');
  });

  it('računa dostižne mrtve riječi i prefikse iz finalnog fonda', () => {
    const obicne = ['kafi', 'fina', 'nalaz'];
    const mrtve = [
      { rijec: 'film', prvaDva: 'fi' },
      { rijec: 'dokument', prvaDva: 'do' },
      { rijec: 'bajt', prvaDva: 'ba' },
    ];
    expect(dostizneMrtveRijeci(obicne, mrtve).map((s) => s.rijec)).toEqual(['film']);
    expect(brojDostiznihMrtvihPrefiksa(obicne, mrtve)).toBe(1);
  });
});
