import { describe, expect, it } from 'vitest';
import { grupirajRangiraneLjestvice, oblikTroboja, tekstSazetkaLjestvice } from './naslovnica-ljestvice.js';

describe('naslovnica-ljestvice', () => {
  it('deklinira brzu igru', () => {
    expect(oblikTroboja(1)).toBe('brza igra');
    expect(oblikTroboja(2)).toBe('brze igre');
    expect(oblikTroboja(5)).toBe('brzih igara');
    expect(oblikTroboja(11)).toBe('brzih igara');
    expect(oblikTroboja(21)).toBe('brza igra');
  });

  it('formatira rangirani status ispod naslova', () => {
    expect(tekstSazetkaLjestvice({
      vrsta: 'rangiran',
      mjesto: 4,
      metrika: 'prosjek_bodova',
      razdoblje: 'tjedno',
    })).toMatchObject({
      opis: '4. mjesto · Prosjek bodova · tjedno',
      rang: '4. mjesto',
      ostatak: ' · Prosjek bodova · tjedno',
      href: '/ljestvice?kategorija=igraci&metrika=prosjek_bodova&mod=dva_igraca&razdoblje=mjesecno',
    });

    expect(tekstSazetkaLjestvice({
      vrsta: 'rangiran',
      mjesto: 1,
      metrika: 'niz_pobjeda',
      razdoblje: 'mjesecno',
      mod: 'tri_igraca',
    })).toMatchObject({
      opis: '1. mjesto · Niz pobjeda · mjesečno',
      rang: '1. mjesto',
      ostatak: ' · Niz pobjeda · mjesečno',
      href: '/ljestvice?kategorija=igraci&metrika=niz_pobjeda&mod=tri_igraca&razdoblje=mjesecno',
    });

    expect(tekstSazetkaLjestvice({
      vrsta: 'rangiran',
      mjesto: 3,
      metrika: 'kolekcija',
      razdoblje: null,
    })).toMatchObject({
      opis: '3. mjesto · Kolekcionari',
      rang: '3. mjesto',
      ostatak: ' · Kolekcionari',
      href: '/ljestvice?kategorija=igraci&metrika=kolekcija',
    });

    expect(tekstSazetkaLjestvice({
      vrsta: 'rangiran',
      mjesto: 5,
      metrika: 'najbrzi_igraci',
      razdoblje: 'tjedno',
    })).toMatchObject({
      opis: '5. mjesto · Najbrži igrači · tjedno',
      rang: '5. mjesto',
      ostatak: ' · Najbrži igrači · tjedno',
    });
  });

  it('grupira vremensku metriku u jedan kontejner, a napredak odvojeno', () => {
    const prikaz = grupirajRangiraneLjestvice([
      { mjesto: 12, metrika: 'prosjek_bodova', razdoblje: 'dnevno' },
      { mjesto: 4, metrika: 'prosjek_bodova', razdoblje: 'godisnje' },
      { mjesto: 3, metrika: 'kolekcija', razdoblje: null },
      { mjesto: 8, metrika: 'iskustvo', razdoblje: null },
      { mjesto: 1, metrika: 'niz_pobjeda', razdoblje: 'tjedno' },
    ]);

    expect(prikaz.vremenske.map((kontejner) => kontejner.naslov)).toEqual([
      'Prosjek bodova',
      'Niz pobjeda',
    ]);
    expect(prikaz.vremenske[0]?.stavke.map((stavka) => [stavka.natpis, stavka.rang])).toEqual([
      ['Godišnje', '4. mjesto'],
      ['Dnevno', '12. mjesto'],
    ]);
    expect(prikaz.vremenske[0]?.stavke[0]?.href).toBe(
      '/ljestvice?kategorija=igraci&metrika=prosjek_bodova&mod=dva_igraca&razdoblje=mjesecno',
    );

    const troboj = grupirajRangiraneLjestvice([
      { mjesto: 2, metrika: 'prosjek_bodova', razdoblje: 'mjesecno', mod: 'tri_igraca' },
    ]);
    expect(troboj.vremenske[0]?.stavke[0]?.href).toBe(
      '/ljestvice?kategorija=igraci&metrika=prosjek_bodova&mod=tri_igraca&razdoblje=mjesecno',
    );
    expect(troboj.vremenske[0]?.stavke[0]?.natpis).toBe('Mjesečno · Troboj');
    expect(prikaz.napredak?.naslov).toBe('Trajni napredak');
    expect(prikaz.napredak?.stavke.map((stavka) => stavka.natpis)).toEqual([
      'Iskustvo (XP)',
      'Kolekcionari',
    ]);
  });

  it('bez ranga ne gradi kontejnere', () => {
    expect(grupirajRangiraneLjestvice([])).toEqual({ vremenske: [], napredak: null });
  });

  it('bez ranga vraća null (default opis na kartici)', () => {
    expect(tekstSazetkaLjestvice({
      vrsta: 'nedostaje',
      nedostajeIgara: 5,
      metrika: 'prosjek_bodova',
      razdoblje: 'dnevno',
    })).toBeNull();

    expect(tekstSazetkaLjestvice({ vrsta: 'neutralan' })).toBeNull();
    expect(tekstSazetkaLjestvice({
      vrsta: 'nema_rezultata',
      metrika: 'niz_pobjeda',
      razdoblje: 'tjedno',
    })).toBeNull();
  });
});
