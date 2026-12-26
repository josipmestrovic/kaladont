import { describe, expect, it } from 'vitest';
import { iskustvoClanaNakonPartije, iskustvoVezeNakonDnevnogCilja, konacnoIskustvoZaVezu, zapamtiIskustvoVeze } from '../src/igra/iskustvo-veze.js';

describe('iskustvo na vezi', () => {
  it('upisuje ukupno iskustvo na živu vezu', () => {
    const veza = { data: { iskustvoUkupno: 0 } };
    zapamtiIskustvoVeze(veza, 840);
    expect(veza.data.iskustvoUkupno).toBe(840);
  });

  it('ne dira vezu kad ukupno nije broj', () => {
    const veza = { data: { iskustvoUkupno: 12 } };
    zapamtiIskustvoVeze(veza, undefined);
    zapamtiIskustvoVeze(null, 40);
    expect(veza.data.iskustvoUkupno).toBe(12);
  });

  it('misijski zbroj ima prednost pred zbrojem riječi i dodatkom', () => {
    expect(konacnoIskustvoZaVezu(1200, 400, 200)).toBe(1200);
    expect(konacnoIskustvoZaVezu(undefined, 400, 200)).toBe(600);
    expect(konacnoIskustvoZaVezu(undefined, undefined, 200)).toBeUndefined();
  });

  it('lobby uzima iskustvo aktivne veze i ne dira člana bez nje', () => {
    expect(iskustvoClanaNakonPartije(100, 840)).toBe(840);
    expect(iskustvoClanaNakonPartije(840, undefined)).toBe(840);
  });

  it('nakon dnevnog cilja uzima ukupni XP iz baze, ne snimku s početka partije', () => {
    expect(iskustvoVezeNakonDnevnogCilja(1050, 1280)).toBe(1280);
    expect(iskustvoVezeNakonDnevnogCilja(undefined, 1280)).toBe(1280);
    expect(iskustvoVezeNakonDnevnogCilja(1050, undefined)).toBe(1050);
  });
});
