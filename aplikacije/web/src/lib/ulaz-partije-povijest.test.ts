import { afterEach, describe, expect, it } from 'vitest';
import { izvuciPartijaIdIzPutanje } from './politika-povratka.js';
import {
  azurirajUlazPartijePriNavigaciji,
  jeUlazPartijePopstate,
  ocistiUlazPartijePopstate,
  oznaciUlazPartijePopstate,
  potrosiUlazPartijePopstate,
  resetirajUlazPartijePopstateZaTestove,
} from './ulaz-partije-povijest.js';

afterEach(() => {
  resetirajUlazPartijePopstateZaTestove();
});

describe('ulaz partije povijest (#208 D)', () => {
  it('bilježi i jednokratno troši popstate ulazak', () => {
    expect(jeUlazPartijePopstate('p1')).toBe(false);
    oznaciUlazPartijePopstate('p1');
    expect(jeUlazPartijePopstate('p1')).toBe(true);
    expect(jeUlazPartijePopstate('p2')).toBe(false);
    expect(potrosiUlazPartijePopstate('p1')).toBe(true);
    expect(jeUlazPartijePopstate('p1')).toBe(false);
    expect(potrosiUlazPartijePopstate('p1')).toBe(false);
  });

  it('cross-route dopušteni popstate postavlja marku', () => {
    azurirajUlazPartijePriNavigaciji({
      tip: 'popstate',
      fromPathname: '/obavijesti',
      toPathname: '/partija/p1',
      dopustiPopstatePartiju: true,
      izvuciPartijaId: izvuciPartijaIdIzPutanje,
    });
    expect(jeUlazPartijePopstate('p1')).toBe(true);
  });

  it('same-URL shallow popstate ne postavlja marku', () => {
    azurirajUlazPartijePriNavigaciji({
      tip: 'popstate',
      fromPathname: '/partija/p1',
      toPathname: '/partija/p1',
      dopustiPopstatePartiju: true,
      izvuciPartijaId: izvuciPartijaIdIzPutanje,
    });
    expect(jeUlazPartijePopstate('p1')).toBe(false);
  });

  it('non-popstate cold-open čisti staru marku', () => {
    oznaciUlazPartijePopstate('p1');
    azurirajUlazPartijePriNavigaciji({
      tip: 'goto',
      fromPathname: '/',
      toPathname: '/partija/p1',
      dopustiPopstatePartiju: false,
      izvuciPartijaId: izvuciPartijaIdIzPutanje,
    });
    expect(jeUlazPartijePopstate('p1')).toBe(false);
  });

  it('napuštanje partije čisti marku', () => {
    oznaciUlazPartijePopstate('p1');
    azurirajUlazPartijePriNavigaciji({
      tip: 'link',
      fromPathname: '/partija/p1',
      toPathname: '/',
      dopustiPopstatePartiju: false,
      izvuciPartijaId: izvuciPartijaIdIzPutanje,
    });
    expect(jeUlazPartijePopstate('p1')).toBe(false);
  });

  it('ocistiUlazPartijePopstate briše aktivnu marku', () => {
    oznaciUlazPartijePopstate('p1');
    ocistiUlazPartijePopstate();
    expect(jeUlazPartijePopstate('p1')).toBe(false);
  });
});
