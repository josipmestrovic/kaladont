import { describe, expect, it } from 'vitest';
import {
  izvuciPartijaIdIzPutanje,
  jeProlaznaIgracRuta,
  odlukaAplikacijskogPovratka,
  odlukaPovratka,
  strategijaPreusmjerenjaPovratka,
} from './politika-povratka.js';

describe('jeProlaznaIgracRuta', () => {
  it('označava red i zagrijavanje', () => {
    expect(jeProlaznaIgracRuta('/red')).toBe(true);
    expect(jeProlaznaIgracRuta('/zagrijavanje')).toBe(true);
    expect(jeProlaznaIgracRuta('/')).toBe(false);
    expect(jeProlaznaIgracRuta('/obavijesti')).toBe(false);
    expect(jeProlaznaIgracRuta('/partija/abc')).toBe(false);
  });
});

describe('izvuciPartijaIdIzPutanje', () => {
  it('čita id iz /partija/[id]', () => {
    expect(izvuciPartijaIdIzPutanje('/partija/abc-1')).toBe('abc-1');
    expect(izvuciPartijaIdIzPutanje('/obavijesti')).toBeNull();
  });
});

describe('odlukaPovratka (#208)', () => {
  it('namjerni goto/link dopušta prolazne i završene rute (cold-open)', () => {
    expect(
      odlukaPovratka({
        tip: 'link',
        odredistePathname: '/red',
        poznatoZavrsenaPartija: false,
        aktivnaPartijaId: null,
      }),
    ).toBe('dopusti');
    expect(
      odlukaPovratka({
        tip: 'goto',
        odredistePathname: '/partija/stara',
        poznatoZavrsenaPartija: true,
        aktivnaPartijaId: null,
      }),
    ).toBe('dopusti');
  });

  it('popstate na /red ili /zagrijavanje → naslovnica', () => {
    expect(
      odlukaPovratka({
        tip: 'popstate',
        odredistePathname: '/red',
        poznatoZavrsenaPartija: false,
        aktivnaPartijaId: null,
      }),
    ).toBe('preusmjeri_naslovnica');
    expect(
      odlukaPovratka({
        tip: 'popstate',
        odredistePathname: '/zagrijavanje',
        poznatoZavrsenaPartija: false,
        aktivnaPartijaId: null,
      }),
    ).toBe('preusmjeri_naslovnica');
  });

  it('popstate na završenu partiju → naslovnica (Obavijesti → Back)', () => {
    expect(
      odlukaPovratka({
        tip: 'popstate',
        odredistePathname: '/partija/p1',
        poznatoZavrsenaPartija: true,
        aktivnaPartijaId: null,
        izvorPathname: '/obavijesti',
      }),
    ).toBe('preusmjeri_naslovnica');
  });

  it('popstate s profila na završenu partiju ostaje na završnom ekranu', () => {
    expect(
      odlukaPovratka({
        tip: 'popstate',
        odredistePathname: '/partija/p1',
        poznatoZavrsenaPartija: true,
        aktivnaPartijaId: null,
        izvorPathname: '/profil/javni/abc',
      }),
    ).toBe('dopusti');
  });

  it('Back sa završnog ekrana ide na naslovnicu, osim u lobby iste privatne sobe', () => {
    expect(
      odlukaPovratka({
        tip: 'popstate',
        odredistePathname: '/izazovi',
        poznatoZavrsenaPartija: false,
        aktivnaPartijaId: null,
        izvorJeZavrsenaPartija: true,
      }),
    ).toBe('preusmjeri_naslovnica');
    expect(
      odlukaPovratka({
        tip: 'popstate',
        odredistePathname: '/soba/AB12CD',
        poznatoZavrsenaPartija: false,
        aktivnaPartijaId: null,
        izvorJeZavrsenaPartija: true,
        kodPrivatneSobe: 'ab12cd',
      }),
    ).toBe('dopusti');
    expect(
      odlukaPovratka({
        tip: 'popstate',
        odredistePathname: '/soba/DRUGA',
        poznatoZavrsenaPartija: false,
        aktivnaPartijaId: null,
        izvorJeZavrsenaPartija: true,
        kodPrivatneSobe: 'AB12CD',
      }),
    ).toBe('preusmjeri_naslovnica');
  });

  it('popstate na aktivnu partiju → delegiraj (fokus / potvrda)', () => {
    expect(
      odlukaPovratka({
        tip: 'popstate',
        odredistePathname: '/partija/p-live',
        poznatoZavrsenaPartija: false,
        aktivnaPartijaId: 'p-live',
      }),
    ).toBe('delegiraj_partija');
  });

  it('popstate na tuđu partiju dok je druga aktivna → naslovnica', () => {
    expect(
      odlukaPovratka({
        tip: 'popstate',
        odredistePathname: '/partija/stara',
        poznatoZavrsenaPartija: false,
        aktivnaPartijaId: 'nova',
      }),
    ).toBe('preusmjeri_naslovnica');
  });

  it('popstate na nepoznatu partiju bez aktivne → dopusti (reconnect/sync)', () => {
    expect(
      odlukaPovratka({
        tip: 'popstate',
        odredistePathname: '/partija/mozda-ziva',
        poznatoZavrsenaPartija: false,
        aktivnaPartijaId: null,
      }),
    ).toBe('dopusti');
  });

  it('običan popstate među trajnim stranicama → dopusti', () => {
    expect(
      odlukaPovratka({
        tip: 'popstate',
        odredistePathname: '/profil',
        poznatoZavrsenaPartija: false,
        aktivnaPartijaId: null,
      }),
    ).toBe('dopusti');
  });
});

describe('strategijaPreusmjerenjaPovratka (#208 prolazne)', () => {
  it('ne koristi cancel+replaceState (utrka s SK history restore)', () => {
    expect(strategijaPreusmjerenjaPovratka()).toBe('dopusti_pa_zamijeni');
    expect(strategijaPreusmjerenjaPovratka()).not.toBe('otkazi_pa_zamijeni');
  });
});

describe('odlukaAplikacijskogPovratka', () => {
  it('blokira prethodni /red i završenu partiju', () => {
    expect(
      odlukaAplikacijskogPovratka({
        prethodnaPutanja: '/red?mod=dva_igraca',
        poznatoZavrsenaPartija: () => false,
      }),
    ).toBe('naslovnica');
    expect(
      odlukaAplikacijskogPovratka({
        prethodnaPutanja: '/partija/p1',
        poznatoZavrsenaPartija: (id) => id === 'p1',
        trenutnaPutanja: '/obavijesti',
      }),
    ).toBe('naslovnica');
    expect(
      odlukaAplikacijskogPovratka({
        prethodnaPutanja: '/partija/p1',
        poznatoZavrsenaPartija: (id) => id === 'p1',
        trenutnaPutanja: '/profil',
      }),
    ).toBe('history_back');
    expect(
      odlukaAplikacijskogPovratka({
        prethodnaPutanja: '/ljestvice',
        poznatoZavrsenaPartija: () => false,
      }),
    ).toBe('history_back');
  });
});
