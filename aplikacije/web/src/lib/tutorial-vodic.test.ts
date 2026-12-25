import { describe, expect, it } from 'vitest';
import { odrediKorakTutoriala, tutorialRijecZakljucanaUUnosu, type UlazKorakaTutoriala } from './tutorial-vodic.js';

const baza: UlazKorakaTutoriala = {
  kontekst: 'tutorial',
  pauza: 'uvod',
  eliminacijaVidljiva: false,
  partijaZavrsena: false,
  razumioAvatar: false,
  razumioUnos: false,
  razumioPredaju: false,
  razumioIspadanje: false,
};

describe('koraci tutorial vodilje', () => {
  it('kreće od avatara pa unosa i crvene tipke dok traje uvodna pauza', () => {
    expect(odrediKorakTutoriala(baza)).toBe('avatar');
    expect(odrediKorakTutoriala({ ...baza, razumioAvatar: true })).toBe('unos');
    expect(odrediKorakTutoriala({ ...baza, razumioAvatar: true, razumioUnos: true })).toBe('predaja');
  });

  it('nakon prve riječi prikazuje čestitku', () => {
    expect(odrediKorakTutoriala({
      ...baza,
      pauza: 'cestitka',
      razumioAvatar: true,
      razumioUnos: true,
      razumioPredaju: true,
    })).toBe('cestitka');
  });

  it('u samostalnom dijelu nudi vođenu priliku izbacivanja', () => {
    expect(odrediKorakTutoriala({
      ...baza,
      pauza: 'prilika',
      razumioAvatar: true,
      razumioUnos: true,
      razumioPredaju: true,
    })).toBe('prilika');
  });

  it('ispadanje ima prednost, a završetak dolazi nakon objašnjenja', () => {
    expect(odrediKorakTutoriala({ ...baza, pauza: 'ispadanje', eliminacijaVidljiva: true })).toBe('ispadanje');
    expect(odrediKorakTutoriala({
      ...baza,
      pauza: 'ispadanje',
      eliminacijaVidljiva: false,
      razumioIspadanje: true,
      razumioAvatar: true,
      razumioUnos: true,
      razumioPredaju: true,
    })).toBe('ispadanje');
    expect(odrediKorakTutoriala({
      ...baza,
      pauza: 'uvod',
      razumioAvatar: true,
      razumioUnos: true,
      razumioPredaju: true,
    })).toBe('predaja');
    expect(odrediKorakTutoriala({
      ...baza,
      pauza: null,
      eliminacijaVidljiva: true,
      razumioIspadanje: false,
      razumioAvatar: true,
      razumioUnos: true,
      razumioPredaju: true,
      partijaZavrsena: true,
    })).toBe('ispadanje');
    expect(odrediKorakTutoriala({
      ...baza,
      pauza: null,
      eliminacijaVidljiva: true,
      razumioIspadanje: true,
      razumioAvatar: true,
      razumioUnos: true,
      razumioPredaju: true,
      partijaZavrsena: true,
    })).toBe('zavrsetak');
    expect(odrediKorakTutoriala({ ...baza, kontekst: 'trening' })).toBe(null);
  });

  it('dok traje pauza ispadanja unos drži igračevu odigranu riječ', () => {
    expect(tutorialRijecZakljucanaUUnosu({
      kontekst: 'tutorial',
      pauza: 'ispadanje',
      zadnjaRijec: 'megabajt',
      zadnjaRijecIgracId: 'covjek',
      mojIgracId: 'covjek',
    })).toBe('megabajt');
    expect(tutorialRijecZakljucanaUUnosu({
      kontekst: 'tutorial',
      pauza: null,
      zadnjaRijec: 'megabajt',
      zadnjaRijecIgracId: 'covjek',
      mojIgracId: 'covjek',
    })).toBe(null);
  });
});
