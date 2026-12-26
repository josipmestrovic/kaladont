import { describe, expect, it } from 'vitest';
import type { PozicijaNaLjestvici } from 'zajednicko';
import { praznoStanjeLjestvice } from './ljestvice-prazno-stanje.js';

function pozicija(dijelovi: Partial<PozicijaNaLjestvici> & Pick<PozicijaNaLjestvici, 'status'>): PozicijaNaLjestvici {
  return {
    mjesto: null,
    odigraneIgre: 0,
    minimumIgara: 10,
    nedostajeIgara: 10,
    ...dijelovi,
  };
}

describe('prazno stanje ljestvice', () => {
  it('za nula igara traži stvarni minimum mjesečne ljestvice', () => {
    expect(
      praznoStanjeLjestvice(pozicija({ status: 'nije_igrano' }), 'prosjek_bodova', 'mjesecno')?.naslov,
    ).toBe('Odigraj 10 Brzih igara da uđeš na mjesečnu ljestvicu');
  });

  it('za djelomičan napredak koristi preostali broj, ne izmišljenih 10', () => {
    expect(
      praznoStanjeLjestvice(
        pozicija({ status: 'nedovoljan_broj_igara', odigraneIgre: 7, nedostajeIgara: 3 }),
        'prosjek_bodova',
        'mjesecno',
      )?.naslov,
    ).toBe('Odigraj još 3 Brze igre da uđeš na mjesečnu ljestvicu');
  });

  it('za svih vremena i niz pobjeda koristi API minimum', () => {
    expect(
      praznoStanjeLjestvice(
        pozicija({ status: 'nije_igrano', minimumIgara: 10, nedostajeIgara: 10 }),
        'prosjek_bodova',
        'svih_vremena',
      )?.naslov,
    ).toBe('Odigraj 10 Brzih igara da uđeš na ljestvicu svih vremena');
    expect(
      praznoStanjeLjestvice(
        pozicija({ status: 'nije_igrano', minimumIgara: 1, nedostajeIgara: 1 }),
        'niz_pobjeda',
        'mjesecno',
      )?.naslov,
    ).toBe('Odigraj 1 Brzu igru da uđeš na mjesečnu ljestvicu');
  });

  it('za brzinu koristi preostale prihvaćene poteze', () => {
    expect(
      praznoStanjeLjestvice(
        pozicija({
          status: 'nedovoljan_broj_poteza',
          odigraneIgre: 10,
          nedostajeIgara: 0,
          nedostajePoteza: 4,
          minimumPoteza: 20,
          prihvaceniPotezi: 16,
        }),
        'najbrzi_igraci',
        'mjesecno',
      ),
    ).toEqual({
      naslov: 'Odigraj još 4 prihvaćena poteza da uđeš na mjesečnu ljestvicu',
      ctaBrzaIgra: true,
    });
  });
});
