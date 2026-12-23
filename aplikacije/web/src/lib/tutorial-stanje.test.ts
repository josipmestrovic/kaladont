import { describe, expect, it } from 'vitest';
import {
  jePutanjaPrivatneSobe,
  oznaciTutorialOdradenim,
  trebaPrikazatiTutorialGate,
  trebaPreskocitiTutorialZbogPutanje,
  tutorialOdradenIzPohrane,
  uskladiTutorialSaPostojecimIgracem,
} from './tutorial-stanje.js';

function pohrana(pocetno: Record<string, string> = {}) {
  const mapa = new Map(Object.entries(pocetno));
  return {
    getItem: (k: string) => mapa.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mapa.set(k, v);
    },
    mapa,
  };
}

describe('tutorial gate', () => {
  it('novi gost na naslovnici vidi gate', () => {
    expect(trebaPrikazatiTutorialGate({
      putanja: '/',
      tutorialOdraden: false,
      imaSesijskiToken: false,
      imaPostojeciGostToken: false,
    })).toBe(true);
  });

  it('odrađeni tutorial, sesija i postojeći gost skrivaju gate', () => {
    expect(trebaPrikazatiTutorialGate({
      putanja: '/', tutorialOdraden: true, imaSesijskiToken: false, imaPostojeciGostToken: false,
    })).toBe(false);
    expect(trebaPrikazatiTutorialGate({
      putanja: '/', tutorialOdraden: false, imaSesijskiToken: true, imaPostojeciGostToken: false,
    })).toBe(false);
    expect(trebaPrikazatiTutorialGate({
      putanja: '/', tutorialOdraden: false, imaSesijskiToken: false, imaPostojeciGostToken: true,
    })).toBe(false);
  });

  it('direktan link privatne sobe nije gate naslovnice', () => {
    expect(jePutanjaPrivatneSobe('/soba/ABC234')).toBe(true);
    expect(jePutanjaPrivatneSobe('/soba/kreiraj')).toBe(false);
    expect(trebaPrikazatiTutorialGate({
      putanja: '/soba/ABC234',
      tutorialOdraden: false,
      imaSesijskiToken: false,
      imaPostojeciGostToken: false,
    })).toBe(false);
  });

  it('postojeći gost prije gatea migrira se jednom i više ne vidi tutorial', () => {
    const p = pohrana({ kaladont_gost_token: 'gost.abc' });
    uskladiTutorialSaPostojecimIgracem(p);
    expect(tutorialOdradenIzPohrane(p)).toBe(true);
  });

  it('gost token nastao nakon migracije ne označava tutorial odrađenim', () => {
    const p = pohrana({ kaladont_tutorial_migracija_v1: '1' });
    uskladiTutorialSaPostojecimIgracem(p);
    p.setItem('kaladont_gost_token', 'gost.novi');
    uskladiTutorialSaPostojecimIgracem(p);
    expect(tutorialOdradenIzPohrane(p)).toBe(false);
  });

  it('registrirana sesija i odjava ostavljaju tutorial odrađenim', () => {
    const p = pohrana({ kaladont_sesijski_token: 'sesija.abc' });
    uskladiTutorialSaPostojecimIgracem(p);
    expect(tutorialOdradenIzPohrane(p)).toBe(true);
    const nakonOdjave = pohrana({ kaladont_tutorial_odraden: '1' });
    uskladiTutorialSaPostojecimIgracem(nakonOdjave);
    expect(tutorialOdradenIzPohrane(nakonOdjave)).toBe(true);
  });

  it('privatna soba označava tutorial odrađenim', () => {
    const p = pohrana();
    expect(trebaPreskocitiTutorialZbogPutanje('/soba/XYZ789', p)).toBe(true);
    expect(p.mapa.get('kaladont_tutorial_odraden')).toBe('1');
    oznaciTutorialOdradenim(p);
    expect(tutorialOdradenIzPohrane(p)).toBe(true);
  });
});
