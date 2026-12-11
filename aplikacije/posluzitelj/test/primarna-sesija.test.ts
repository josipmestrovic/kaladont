import { describe, expect, it } from 'vitest';
import {
  odrediPrimarnuSesiju,
  opisSesijaZaLog,
  trebaObrisatiKolacicOdjave,
  trebaUklonitiDrugiSesijskiKolacic,
} from '../src/racuni/primarna-sesija.js';

const gost = { token: 'gost.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', vrsta: 'gost' };
const racun = { token: 'sesija.bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', vrsta: 'registriran' };

describe('primarna sesija', () => {
  it('uzima Bearer i ignorira drugi kolačić', () => {
    expect(odrediPrimarnuSesiju([gost, racun], gost.token)).toBe(gost);
  });

  it('ne pada na kolačić kad je Bearer prisutan, ali nije razriješen', () => {
    expect(odrediPrimarnuSesiju([racun], gost.token)).toBeNull();
  });

  it('bez Bearera uzima jedini kolačić', () => {
    expect(odrediPrimarnuSesiju([racun], null)).toBe(racun);
  });

  it('bez Bearera ne pogađa kad nema točno jednu sesiju', () => {
    expect(odrediPrimarnuSesiju([], null)).toBeNull();
    expect(odrediPrimarnuSesiju([gost, racun], null)).toBeNull();
  });

  it('uklanja samo kolačić koji nije primarna sesija', () => {
    expect(trebaUklonitiDrugiSesijskiKolacic(racun.token, gost.token)).toBe(true);
    expect(trebaUklonitiDrugiSesijskiKolacic(gost.token, gost.token)).toBe(false);
    expect(trebaUklonitiDrugiSesijskiKolacic(null, gost.token)).toBe(false);
    expect(trebaUklonitiDrugiSesijskiKolacic('', gost.token)).toBe(false);
  });

  it('odjava briše kolačić samo kad je to opozvana sesija', () => {
    expect(trebaObrisatiKolacicOdjave(gost.token, gost.token)).toBe(true);
    expect(trebaObrisatiKolacicOdjave(gost.token, racun.token)).toBe(false);
    expect(trebaObrisatiKolacicOdjave(null, racun.token)).toBe(false);
  });

  it('log ne sadrži tokene', () => {
    const opis = opisSesijaZaLog([gost, racun], gost.token, racun.token);
    expect(opis).toEqual({
      brojSesija: 2,
      vrste: ['gost', 'registriran'],
      izvori: ['bearer', 'kolacic'],
      imaBearer: true,
      imaKolacic: true,
    });
    expect(JSON.stringify(opis)).not.toContain(gost.token);
    expect(JSON.stringify(opis)).not.toContain(racun.token);
  });
});
