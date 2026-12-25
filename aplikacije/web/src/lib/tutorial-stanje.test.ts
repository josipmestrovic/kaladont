import { describe, expect, it } from 'vitest';
import {
  jePutanjaPrivatneSobe,
  oznaciTutorialOdradenim,
  trebaPrikazatiTutorialGate,
  trebaPreskocitiTutorialZbogPutanje,
  trebaSsrTutorialGate,
  tutorialOdradenIzPohrane,
  uskladiTutorialSaPostojecimIgracem,
  jeCrawlerKorisnickiAgent,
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
      imaPostojeciGostToken: false,
    })).toBe(true);
  });

  it('odrađeni tutorial i postojeći gost skrivaju gate, nova sesija ga ne skriva', () => {
    expect(trebaPrikazatiTutorialGate({
      putanja: '/', tutorialOdraden: true, imaPostojeciGostToken: false,
    })).toBe(false);
    expect(trebaPrikazatiTutorialGate({
      putanja: '/', tutorialOdraden: false, imaPostojeciGostToken: false,
    })).toBe(true);
    expect(trebaPrikazatiTutorialGate({
      putanja: '/', tutorialOdraden: false, imaPostojeciGostToken: true,
    })).toBe(false);
  });

  it('direktan link privatne sobe nije gate naslovnice', () => {
    expect(jePutanjaPrivatneSobe('/soba/ABC234')).toBe(true);
    expect(jePutanjaPrivatneSobe('/soba/kreiraj')).toBe(false);
    expect(trebaPrikazatiTutorialGate({
      putanja: '/soba/ABC234',
      tutorialOdraden: false,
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

  it('postojeća sesija prije pravila migrira se jednom, nova registracija ostavlja tutorial', () => {
    const postojeca = pohrana({ kaladont_sesijski_token: 'sesija.abc' });
    uskladiTutorialSaPostojecimIgracem(postojeca);
    expect(tutorialOdradenIzPohrane(postojeca)).toBe(true);

    const nova = pohrana({
      kaladont_tutorial_migracija_v1: '1',
      kaladont_tutorial_sesija_migracija_v1: '1',
    });
    uskladiTutorialSaPostojecimIgracem(nova);
    nova.setItem('kaladont_sesijski_token', 'sesija.nova');
    uskladiTutorialSaPostojecimIgracem(nova);
    expect(tutorialOdradenIzPohrane(nova)).toBe(false);
  });

  it('odjava ostavlja tutorial odrađenim', () => {
    const nakonOdjave = pohrana({ kaladont_tutorial_odraden: '1' });
    uskladiTutorialSaPostojecimIgracem(nakonOdjave);
    expect(tutorialOdradenIzPohrane(nakonOdjave)).toBe(true);
  });

  it('SSR gate vrijedi za novog igrača, ne za crawlere ni kolačić odrađenog tutoriala', () => {
    expect(jeCrawlerKorisnickiAgent('Mozilla/5.0 (compatible; Googlebot/2.1)')).toBe(true);
    expect(jeCrawlerKorisnickiAgent('Mozilla/5.0 (compatible; bingbot/2.0)')).toBe(true);
    expect(jeCrawlerKorisnickiAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0')).toBe(false);
    expect(trebaSsrTutorialGate({
      putanja: '/',
      userAgent: 'Mozilla/5.0',
      tutorialOdradenKolacic: false,
    })).toBe(true);
    expect(trebaSsrTutorialGate({
      putanja: '/',
      userAgent: 'Googlebot/2.1',
      tutorialOdradenKolacic: false,
    })).toBe(false);
    expect(trebaSsrTutorialGate({
      putanja: '/',
      userAgent: 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
      tutorialOdradenKolacic: false,
    })).toBe(false);
    expect(trebaSsrTutorialGate({
      putanja: '/',
      userAgent: 'Mozilla/5.0',
      tutorialOdradenKolacic: true,
    })).toBe(false);
  });

  it('privatna soba označava tutorial odrađenim', () => {
    const p = pohrana();
    expect(trebaPreskocitiTutorialZbogPutanje('/soba/XYZ789', p)).toBe(true);
    expect(p.mapa.get('kaladont_tutorial_odraden')).toBe('1');
    oznaciTutorialOdradenim(p);
    expect(tutorialOdradenIzPohrane(p)).toBe(true);
  });
});
