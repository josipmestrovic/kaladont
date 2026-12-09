import { afterEach, describe, expect, it } from 'vitest';
import {
  dohvatiGlobalnuOstvarenost,
  postaviCacheGlobalneOstvarenostiZaTest,
  postotakZaPrikazKartice,
  resetirajCacheGlobalneOstvarenostiZaTest,
  type SnimkaGlobalneOstvarenosti,
} from '../src/dostignuca/globalna-ostvarenost.js';

describe('postotakZaPrikazKartice', () => {
  const snimka: SnimkaGlobalneOstvarenosti = {
    nazivnik: 100,
    poDostignucu: new Map([
      ['zagrijan', [null, 40, 20, 10, 5, 1]],
    ]),
    poRaziniIskustva: [null, 100],
    izracunatoU: Date.now(),
  };

  it('za zaključano vraća udio prve zvjezdice', () => {
    expect(postotakZaPrikazKartice(snimka, 'zagrijan', 0)).toBe(40);
  });

  it('za otključano vraća udio trenutne razine', () => {
    expect(postotakZaPrikazKartice(snimka, 'zagrijan', 3)).toBe(10);
  });

  it('prazan nazivnik i nepoznato dostignuće daju null', () => {
    expect(postotakZaPrikazKartice({ ...snimka, nazivnik: 0 }, 'zagrijan', 1)).toBeNull();
    expect(postotakZaPrikazKartice(snimka, 'nepostoji', 1)).toBeNull();
  });
});

describe('dohvatiGlobalnuOstvarenost — otpornost na grešku', () => {
  afterEach(() => {
    resetirajCacheGlobalneOstvarenostiZaTest();
  });

  it('pri grešci vraća posljednju valjanu snimku', async () => {
    const stara: SnimkaGlobalneOstvarenosti = {
      nazivnik: 10,
      poDostignucu: new Map([['zagrijan', [null, 50]]]),
      poRaziniIskustva: [null, 100],
      izracunatoU: Date.now() - 10 * 60 * 1000,
    };
    postaviCacheGlobalneOstvarenostiZaTest(stara);
    const rezultat = await dohvatiGlobalnuOstvarenost(async () => {
      throw new Error('agregat nedostupan');
    });
    expect(rezultat).toBe(stara);
    expect(postotakZaPrikazKartice(rezultat!, 'zagrijan', 0)).toBe(50);
  });

  it('pri grešci bez cachea vraća null (profil ne puca)', async () => {
    const rezultat = await dohvatiGlobalnuOstvarenost(async () => {
      throw new Error('agregat nedostupan');
    });
    expect(rezultat).toBeNull();
  });
});
