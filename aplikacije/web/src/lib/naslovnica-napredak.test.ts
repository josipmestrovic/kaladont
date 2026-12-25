import { describe, expect, it } from 'vitest';
import {
  dijeloviPravilaGostaZaPrikaz,
  dijeloviUvodaGostaBezXp,
  gostImaXp,
  normalizirajOdigraneJavne,
  prikaziRegistracijuNaZavrsetku,
  razinaRegistracijeGosta,
  tekstBlagogCtaGosta,
  tekstJakogCtaGosta,
  istaknutoPraviloGostaBezXp,
  izracunajPrikazXp,
  postotakXpTrake,
  pravilaGostaBezXp,
  tekstGostBezXpUvod,
  tekstGostPravilaPokretac,
  tekstGostPravilaZatvori,
  tekstRegistracijeGosta,
} from './naslovnica-napredak.js';

describe('postotakXpTrake', () => {
  it('računa postotak unutar 0–100', () => {
    expect(postotakXpTrake({ razina: 3, ukupno: 90, uRazini: 90, doIduce: 240 })).toBe(37.5);
  });

  it('vraća 100 za maksimalnu razinu', () => {
    expect(postotakXpTrake({ razina: 99, ukupno: 1, uRazini: 0, doIduce: null })).toBe(100);
  });
});

describe('izracunajPrikazXp', () => {
  it('neutralni fallback dok nema podataka', () => {
    expect(izracunajPrikazXp(null, 'ucitavanje')).toEqual({
      vrsta: 'neutralan',
      natpis: 'Moj napredak',
    });
  });

  it('prikazuje rang, razinu i XP', () => {
    const prikaz = izracunajPrikazXp(
      {
        rang: 'Piskaralo',
        iskustvo: { razina: 3, ukupno: 330, uRazini: 90, doIduce: 240 },
      },
      'spreman',
    );
    expect(prikaz).toMatchObject({
      vrsta: 'napredak',
      rang: 'Piskaralo',
      razina: 3,
      maksimalna: false,
    });
  });

  it('koristi Piskaralo kad rang nedostaje', () => {
    const prikaz = izracunajPrikazXp(
      { rang: null, iskustvo: { razina: 1, ukupno: 0, uRazini: 0, doIduce: 240 } },
      'spreman',
    );
    expect(prikaz.vrsta === 'napredak' && prikaz.rang).toBe('Piskaralo');
  });
});

describe('tekstRegistracijeGosta', () => {
  it('vraća fiksni CTA Sačuvaj napredak.', () => {
    expect(tekstRegistracijeGosta()).toBe('Sačuvaj napredak.');
  });
});

describe('tekstGostBezXpUvod', () => {
  it('vraća uvod za gosta bez XP-a s linkom na registraciju', () => {
    expect(tekstGostBezXpUvod()).toBe(
      'Kao gost nemaš trajno spremanje napretka, ali uvijek se možeš registrirati i sve će biti preneseno.',
    );
    expect(dijeloviUvodaGostaBezXp()).toEqual({
      pred: 'Kao gost nemaš trajno spremanje napretka, ali uvijek se možeš ',
      link: 'registrirati',
      poslije: ' i sve će biti preneseno.',
    });
  });
});

describe('tekstGostPravilaPokretac', () => {
  it('vraća diskretne oznake otvori/zatvori pravila', () => {
    expect(tekstGostPravilaPokretac()).toBe('Pravila');
    expect(tekstGostPravilaZatvori()).toBe('Zatvori pravila');
  });
});

describe('pravilaGostaBezXp', () => {
  it('vraća tri pravila za desktop gosta', () => {
    const pravila = pravilaGostaBezXp();
    expect(pravila).toHaveLength(3);
    expect(pravila[0]).toContain('ne zna nastavak');
    expect(pravila[2]).toBe('Riječ mora započeti na zadnja dva slova prethodne');
  });

  it('drugo pravilo sadrži istaknuti dio', () => {
    expect(pravilaGostaBezXp()[1]).toContain(istaknutoPraviloGostaBezXp);
    const dijelovi = dijeloviPravilaGostaZaPrikaz(pravilaGostaBezXp()[1]);
    expect(dijelovi.istaknuto).toBe(istaknutoPraviloGostaBezXp);
    expect(dijelovi.pred).toContain('Ispada onaj tko');
  });
});

describe('gostImaXp', () => {
  it('prepoznaje ukupni XP', () => {
    expect(gostImaXp({ razina: 2, ukupno: 10, uRazini: 0, doIduce: 100 })).toBe(true);
  });

  it('vraća false bez iskustva', () => {
    expect(gostImaXp(undefined)).toBe(false);
    expect(gostImaXp({ razina: 1, ukupno: 0, uRazini: 0, doIduce: 100 })).toBe(false);
  });
});

describe('normalizirajOdigraneJavne', () => {
  it('nepoznat ili nevaljan broj tretira kao 0', () => {
    expect(normalizirajOdigraneJavne(undefined)).toBe(0);
    expect(normalizirajOdigraneJavne(Number.NaN)).toBe(0);
    expect(normalizirajOdigraneJavne(-2)).toBe(0);
  });

  it('reže decimalni dio', () => {
    expect(normalizirajOdigraneJavne(4.9)).toBe(4);
  });
});

describe('razinaRegistracijeGosta', () => {
  it('za 0–3 javne partije nema registracijskog CTA-a', () => {
    expect(razinaRegistracijeGosta(undefined)).toBe('nema');
    expect(razinaRegistracijeGosta(0)).toBe('nema');
    expect(razinaRegistracijeGosta(3)).toBe('nema');
  });

  it('za 4–5 javnih partija daje blagi CTA', () => {
    expect(razinaRegistracijeGosta(4)).toBe('blagi');
    expect(razinaRegistracijeGosta(5)).toBe('blagi');
  });

  it('za 6+ javnih partija daje jaki CTA', () => {
    expect(razinaRegistracijeGosta(6)).toBe('jaki');
    expect(razinaRegistracijeGosta(12)).toBe('jaki');
  });
});

describe('copy registracijskog CTA-a gosta', () => {
  it('blagi CTA koristi kraći naslov i jedan gumb', () => {
    expect(tekstBlagogCtaGosta()).toEqual({
      naslov: 'Sačuvaj napredak',
      tekst: 'Već imaš nekoliko partija. Registracijom napredak ostaje i na drugim uređajima.',
      gumb: 'Registriraj se',
    });
  });

  it('jaki CTA zadržava današnji naslov', () => {
    expect(tekstJakogCtaGosta()).toBe('Sačuvaj svoj napredak');
  });
});

describe('prikaziRegistracijuNaZavrsetku', () => {
  const gostJavna = {
    jeGost: true,
    jePrivatna: false,
    jeTrening: false,
    jeTutorial: false,
  };

  it('skriva CTA za tutorial i 0–3 javne partije', () => {
    expect(prikaziRegistracijuNaZavrsetku({ ...gostJavna, jeTutorial: true, odigraneJavne: 0 })).toBe(
      false,
    );
    expect(prikaziRegistracijuNaZavrsetku({ ...gostJavna, odigraneJavne: 0 })).toBe(false);
    expect(prikaziRegistracijuNaZavrsetku({ ...gostJavna, odigraneJavne: 3 })).toBe(false);
    expect(prikaziRegistracijuNaZavrsetku({ ...gostJavna, odigraneJavne: undefined })).toBe(false);
  });

  it('prikazuje CTA gostu od 4. javne partije', () => {
    expect(prikaziRegistracijuNaZavrsetku({ ...gostJavna, odigraneJavne: 4 })).toBe(true);
    expect(prikaziRegistracijuNaZavrsetku({ ...gostJavna, odigraneJavne: 6 })).toBe(true);
  });

  it('ne dira trening, privatnu sobu ni registriranog igrača', () => {
    expect(
      prikaziRegistracijuNaZavrsetku({ ...gostJavna, jeTrening: true, odigraneJavne: 6 }),
    ).toBe(false);
    expect(
      prikaziRegistracijuNaZavrsetku({ ...gostJavna, jePrivatna: true, odigraneJavne: 6 }),
    ).toBe(false);
    expect(
      prikaziRegistracijuNaZavrsetku({ ...gostJavna, jeGost: false, odigraneJavne: 6 }),
    ).toBe(false);
  });
});
