import { describe, expect, it } from 'vitest';
import { odrediKorakTutoriala, type UlazKorakaTutoriala } from './tutorial-vodic.js';

const baza: UlazKorakaTutoriala = {
  kontekst: 'tutorial',
  mojIgracId: 'ja',
  naPotezuId: 'ja',
  zadnjaRijecIgracId: null,
  zadnjaRijec: 'suh',
  igraci: [
    { igracId: 'ja', nadimak: 'Gost' },
    { igracId: 'b1', nadimak: 'BOTINI' },
    { igracId: 'b2', nadimak: 'BOTULJAK' },
  ],
  prihvaceniPoteziIgraca: 0,
  eliminacijaVidljiva: false,
  partijaZavrsena: false,
  razumioAvatar: false,
  razumioUnos: false,
  razumioBota1: false,
  razumioBota2: false,
  razumioSamostalno: false,
  razumioIspadanje: false,
  rijecBota1: null,
  rijecBota2: null,
};

describe('koraci tutorial vodilje', () => {
  it('kreće od avatara pa unosa', () => {
    expect(odrediKorakTutoriala(baza)).toBe('avatar');
    expect(odrediKorakTutoriala({ ...baza, razumioAvatar: true })).toBe('unos');
  });

  it('nakon unosa čeka potez bota 1 pa bota 2', () => {
    const nakonUnosa = { ...baza, razumioAvatar: true, razumioUnos: true, prihvaceniPoteziIgraca: 1 };
    expect(odrediKorakTutoriala({
      ...nakonUnosa,
      rijecBota1: 'uho',
      zadnjaRijecIgracId: 'b1',
      zadnjaRijec: 'uho',
      naPotezuId: 'b2',
    })).toBe('bot1');
    expect(odrediKorakTutoriala({
      ...nakonUnosa,
      rijecBota1: 'uho',
      rijecBota2: 'orah',
      zadnjaRijecIgracId: 'b2',
      zadnjaRijec: 'orah',
      naPotezuId: 'ja',
    })).toBe('bot1');
    expect(odrediKorakTutoriala({
      ...nakonUnosa,
      razumioBota1: true,
      rijecBota1: 'uho',
      rijecBota2: 'orah',
      zadnjaRijecIgracId: 'b2',
      zadnjaRijec: 'orah',
      naPotezuId: 'ja',
    })).toBe('bot2');
  });

  it('kad igrač ponovno dođe na red, javlja samostalni nastavak', () => {
    expect(odrediKorakTutoriala({
      ...baza,
      razumioAvatar: true,
      razumioUnos: true,
      razumioBota1: true,
      razumioBota2: true,
      prihvaceniPoteziIgraca: 1,
      naPotezuId: 'ja',
    })).toBe('samostalno');
  });

  it('ispadanje i završetak imaju prednost', () => {
    expect(odrediKorakTutoriala({ ...baza, eliminacijaVidljiva: true })).toBe('ispadanje');
    expect(odrediKorakTutoriala({ ...baza, partijaZavrsena: true })).toBe('zavrsetak');
    expect(odrediKorakTutoriala({ ...baza, kontekst: 'trening' })).toBe(null);
  });
});
