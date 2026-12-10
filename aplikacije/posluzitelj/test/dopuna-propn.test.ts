import { describe, expect, it } from 'vitest';
import { PRAG_PUNOG_RJECNIKA } from '../src/operacije/rjecnik-bootstrap.js';
import {
  OZNAKA_DOPUNE_PROPN,
  PRAG_ZA_DOPUNU_PROPN,
  odlukaDopunePropn,
} from '../../../skripte/uvoz-rjecnika/src/odluka-dopune.js';
import { spojiVlastitoIme, trebaAzurirati } from '../../../skripte/uvoz-rjecnika/src/spoji-vlastito-ime.js';
import { uTransakcijiRezerviraneVeze } from '../../../skripte/uvoz-rjecnika/src/transakcija-rezervirane-veze.js';
import type { ReservedSql } from 'postgres';

describe('odluka dopune PROPN', () => {
  it('prag je isti kao bootstrap punog rječnika', () => {
    expect(PRAG_ZA_DOPUNU_PROPN).toBe(PRAG_PUNOG_RJECNIKA);
    expect(OZNAKA_DOPUNE_PROPN).toBe('propn_hrlex_1_3');
  });

  it('ispod milijun riječi preskače iako oznake nema', () => {
    expect(odlukaDopunePropn({ brojRijeci: PRAG_ZA_DOPUNU_PROPN - 1, oznakaPostoji: false })).toBe('preskoci');
  });

  it('oznaka postoji pa preskače i pun rječnik', () => {
    expect(odlukaDopunePropn({ brojRijeci: 1_612_921, oznakaPostoji: true })).toBe('preskoci');
  });

  it('pola upisano, oznake nema → nastavi', () => {
    expect(odlukaDopunePropn({ brojRijeci: 1_210_654, oznakaPostoji: false })).toBe('pokreni');
  });

  it('puna produkcijska baza bez oznake jednom se pokrene', () => {
    expect(odlukaDopunePropn({ brojRijeci: 1_612_921, oznakaPostoji: false })).toBe('pokreni');
  });
});

describe('spoj vlastitog imena u postojeći redak', () => {
  it('dodaje samo vrstu i PROPN grupe, a ručne grupe ostaju', () => {
    const spojeno = spojiVlastitoIme(
      {
        vrste: ['imenica'],
        grupe: ['imenica:zagreb'],
        rucnoDodaneGrupe: ['imenica:rucno'],
      },
      {
        vrste: ['imenica', 'vlastito_ime'],
        grupe: ['imenica:zagreb', 'vlastito_ime:zagreb', 'glagol:zagrebati'],
      },
    );
    expect(spojeno.vrste).toEqual(['imenica', 'vlastito_ime']);
    expect(spojeno.grupe).toEqual(['imenica:rucno', 'imenica:zagreb', 'vlastito_ime:zagreb']);
    expect(trebaAzurirati(
      { vrste: ['imenica'], grupe: ['imenica:zagreb'] },
      spojeno,
    )).toBe(true);
  });

  it('već spojeni redak se ne ažurira', () => {
    const postojeci = {
      vrste: ['imenica', 'vlastito_ime'],
      grupe: ['imenica:zagreb', 'vlastito_ime:zagreb'],
    };
    const spojeno = spojiVlastitoIme(postojeci, {
      vrste: ['vlastito_ime'],
      grupe: ['vlastito_ime:zagreb'],
    });
    expect(trebaAzurirati(postojeci, spojeno)).toBe(false);
  });
});

describe('transakcija rezervirane veze', () => {
  function laznaVeza() {
    const naredbe: string[] = [];
    const veza = (async () => []) as unknown as ReservedSql;
    veza.unsafe = (async (upit: string) => {
      naredbe.push(upit);
      return [];
    }) as ReservedSql['unsafe'];
    return { veza, naredbe };
  }

  it('na uspjehu šalje BEGIN pa COMMIT i ne traži begin()', async () => {
    const { veza, naredbe } = laznaVeza();
    const rezultat = await uTransakcijiRezerviraneVeze(veza, async () => 'gotovo');
    expect(rezultat).toBe('gotovo');
    expect(naredbe).toEqual(['BEGIN', 'COMMIT']);
    expect('begin' in veza).toBe(false);
  });

  it('na grešci radi ROLLBACK i ne šalje COMMIT', async () => {
    const { veza, naredbe } = laznaVeza();
    await expect(uTransakcijiRezerviraneVeze(veza, async () => {
      throw new Error('chunk');
    })).rejects.toThrow('chunk');
    expect(naredbe).toEqual(['BEGIN', 'ROLLBACK']);
  });
});
