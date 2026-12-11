import { afterEach, describe, expect, it } from 'vitest';
import {
  jeDijalogZauzeteSobeOtvoren,
  obavijestOZauzetojSobi,
  potvrdiIzlazakIzZauzeteSobe,
  pretplatiDijalogZauzeteSobe,
  zabiljeziNastavakNakonSobe,
  zatvoriDijalogZauzeteSobe,
} from './zauzeta-privatna-soba.js';

describe('zauzeta privatna soba', () => {
  afterEach(() => {
    zatvoriDijalogZauzeteSobe();
  });

  it('potvrda izlazi jednom i nastavlja prvotnu akciju jednom', () => {
    const trag: string[] = [];
    zabiljeziNastavakNakonSobe(() => {
      trag.push('akcija');
    });
    obavijestOZauzetojSobi();
    expect(jeDijalogZauzeteSobeOtvoren()).toBe(true);

    potvrdiIzlazakIzZauzeteSobe(() => {
      trag.push('izlazak');
    });
    potvrdiIzlazakIzZauzeteSobe(() => {
      trag.push('drugi');
    });

    expect(trag).toEqual(['izlazak', 'akcija']);
    expect(jeDijalogZauzeteSobeOtvoren()).toBe(false);
  });

  it('odustajanje ne pokreće akciju', () => {
    let pokrenuto = 0;
    const osvjezenja: boolean[] = [];
    const odjava = pretplatiDijalogZauzeteSobe(() => {
      osvjezenja.push(jeDijalogZauzeteSobeOtvoren());
    });
    zabiljeziNastavakNakonSobe(() => {
      pokrenuto += 1;
    });
    obavijestOZauzetojSobi();
    zatvoriDijalogZauzeteSobe();
    odjava();
    expect(pokrenuto).toBe(0);
    expect(osvjezenja).toEqual([true, false]);
  });
});
