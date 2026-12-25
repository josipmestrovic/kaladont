import { describe, expect, it } from 'vitest';
import {
  formatirajOdbrojavanje,
  godisnjicaPocetka,
  graniceRazdoblja,
  jeNapredakMetrika,
  jeVremenskaMetrika,
  kalendarskeGranice,
  METRIKE_LJESTVICA,
  METRIKE_NAPRETKA_LJESTVICA,
  METRIKE_VREMENSKE_LJESTVICA,
  minimumIgaraZaMetriku,
  minimumIgaraZaRazdoblje,
  minimumPrihvacenihPotezaZaRazdoblje,
  izdvojiRangiraneSazetke,
  odaberiSazetakLjestvice,
  putanjaLjestvice,
  prozorOkoMjesta,
  REGISTAR_METRIKA_LJESTVICA,
  type PozicijaNaLjestvici,
} from '../src/ljestvice.js';

function pozicija(dijelovi: Partial<PozicijaNaLjestvici> & Pick<PozicijaNaLjestvici, 'status'>): PozicijaNaLjestvici {
  return {
    mjesto: null,
    odigraneIgre: null,
    minimumIgara: 10,
    nedostajeIgara: null,
    ...dijelovi,
  };
}

const sati = (od: Date, doTrenutka: Date) => (doTrenutka.getTime() - od.getTime()) / 3_600_000;

describe('razdoblja ljestvica (Europe/Zagreb)', () => {
  it('dan počinje u zagrebačku ponoć, ljeti i zimi', () => {
    const ljeto = kalendarskeGranice('dnevno', new Date('2026-10-02T10:00:00Z'));
    expect(ljeto.od.toISOString()).toBe('2026-10-01T22:00:00.000Z');
    expect(ljeto.do.toISOString()).toBe('2026-10-02T22:00:00.000Z');
    const zima = kalendarskeGranice('dnevno', new Date('2026-12-15T23:30:00Z'));
    expect(zima.od.toISOString()).toBe('2026-12-15T23:00:00.000Z');
  });

  it('dani promjene sata traju 23 i 25 sati', () => {
    const proljece = kalendarskeGranice('dnevno', new Date('2026-03-29T12:00:00Z'));
    const jesen = kalendarskeGranice('dnevno', new Date('2026-10-25T12:00:00Z'));
    expect(sati(proljece.od, proljece.do)).toBe(23);
    expect(sati(jesen.od, jesen.do)).toBe(25);
  });

  it('točno u ponoć igra pripada novom danu', () => {
    const ponoc = new Date('2026-10-01T22:00:00Z');
    expect(kalendarskeGranice('dnevno', ponoc).od.toISOString()).toBe(ponoc.toISOString());
    const sekundaPrije = new Date(ponoc.getTime() - 1);
    expect(kalendarskeGranice('dnevno', sekundaPrije).do.toISOString()).toBe(ponoc.toISOString());
  });

  it('tjedan traje od ponedjeljka do ponedjeljka i prelazi Novu godinu', () => {
    const tjedan = kalendarskeGranice('tjedno', new Date('2026-12-31T12:00:00Z'));
    expect(tjedan.od.toISOString()).toBe('2026-12-27T23:00:00.000Z');
    expect(tjedan.do.toISOString()).toBe('2027-01-03T23:00:00.000Z');
    const godina = kalendarskeGranice('godisnje', new Date('2026-12-31T12:00:00Z'));
    expect(godina.do.toISOString()).toBe('2026-12-31T23:00:00.000Z');
  });

  it('mjesec i godina koriste kalendarske granice', () => {
    const mjesec = kalendarskeGranice('mjesecno', new Date('2026-12-10T12:00:00Z'));
    expect(mjesec.od.toISOString()).toBe('2026-11-30T23:00:00.000Z');
    expect(mjesec.do.toISOString()).toBe('2026-12-31T23:00:00.000Z');
  });

  it('obuhvat se reže na početak praćenja bez smanjenja minimuma', () => {
    const pocetak = new Date('2026-10-15T10:00:00Z');
    const granice = graniceRazdoblja('mjesecno', new Date('2026-10-20T10:00:00Z'), pocetak);
    expect(granice.od.toISOString()).toBe(pocetak.toISOString());
    expect(minimumIgaraZaRazdoblje('mjesecno')).toBe(10);
    expect(minimumIgaraZaRazdoblje('dnevno')).toBe(5);
  });

  it('svih vremena je otključano odmah, uz rez na početak praćenja', () => {
    const pocetak = new Date('2026-10-15T08:00:00Z');
    const odmah = graniceRazdoblja('svih_vremena', new Date('2026-10-16T08:00:00Z'), pocetak);
    expect(odmah.zakljucano).toBe(false);
    expect(odmah.otkljucavaSe).toBeNull();
    expect(odmah.do).toBeNull();
    expect(odmah.od.toISOString()).toBe(pocetak.toISOString());
  });

  it('godišnjica 29. veljače prelazi u 28. veljače', () => {
    const godisnjica = godisnjicaPocetka(new Date('2028-02-28T23:00:00Z'));
    expect(godisnjica.toISOString()).toBe('2029-02-27T23:00:00.000Z');
  });
});

describe('prozor „Oko mene"', () => {
  it.each([
    [500, 1000, 496, 505],
    [1, 1000, 1, 10],
    [5, 1000, 1, 10],
    [999, 1000, 991, 1000],
    [1000, 1000, 991, 1000],
    [4, 7, 1, 7],
    [1, 1, 1, 1],
    [11, 11, 2, 11],
  ])('mjesto %i od %i daje %i–%i', (mjesto, ukupno, od, doMjesta) => {
    expect(prozorOkoMjesta(mjesto, ukupno)).toEqual({ od, do: doMjesta });
  });

  it('za svako mjesto do 1000 vraća najviše 10 redaka koji ga sadrže', () => {
    for (let ukupno = 1; ukupno <= 60; ukupno += 1) {
      for (let mjesto = 1; mjesto <= ukupno; mjesto += 1) {
        const prozor = prozorOkoMjesta(mjesto, ukupno);
        expect(prozor.od).toBeGreaterThanOrEqual(1);
        expect(prozor.do - prozor.od + 1).toBe(Math.min(10, ukupno));
        expect(mjesto).toBeGreaterThanOrEqual(prozor.od);
        expect(mjesto).toBeLessThanOrEqual(prozor.do);
      }
    }
  });
});

describe('odbrojavanje', () => {
  it('ispod dana prikazuje sate, minute i sekunde', () => {
    expect(formatirajOdbrojavanje(5_000)).toBe('00:00:05');
    expect(formatirajOdbrojavanje((5 * 3600 + 55 * 60 + 12) * 1000)).toBe('05:55:12');
    expect(formatirajOdbrojavanje(-1)).toBe('00:00:00');
  });

  it('od jednog dana prikazuje dane i sate', () => {
    expect(formatirajOdbrojavanje((5 * 86_400 + 4 * 3600 + 59) * 1000)).toBe('5 d 4 h');
  });
});

describe('registri metrika', () => {
  it('ima osam metrika u dvije grupe', () => {
    expect(METRIKE_VREMENSKE_LJESTVICA).toHaveLength(4);
    expect(METRIKE_NAPRETKA_LJESTVICA).toHaveLength(4);
    expect(METRIKE_LJESTVICA).toHaveLength(8);
    for (const metrika of METRIKE_LJESTVICA) {
      expect(REGISTAR_METRIKA_LJESTVICA[metrika].kljuc).toBe(metrika);
    }
    expect(jeVremenskaMetrika('najbrzi_igraci')).toBe(true);
    expect(jeNapredakMetrika('kolekcija')).toBe(true);
    expect(jeVremenskaMetrika('iskustvo')).toBe(false);
  });

  it('pragovi igara i poteza', () => {
    expect(minimumIgaraZaRazdoblje('dnevno')).toBe(5);
    expect(minimumIgaraZaRazdoblje('tjedno')).toBe(10);
    expect(minimumPrihvacenihPotezaZaRazdoblje('dnevno')).toBe(10);
    expect(minimumPrihvacenihPotezaZaRazdoblje('svih_vremena')).toBe(20);
  });

  it('niz pobjeda traži jednu partiju; ostale vremenske metrike zadržavaju prag razdoblja', () => {
    for (const razdoblje of ['dnevno', 'tjedno', 'mjesecno', 'godisnje', 'svih_vremena'] as const) {
      expect(minimumIgaraZaMetriku('niz_pobjeda', razdoblje)).toBe(1);
      expect(minimumIgaraZaMetriku('prosjek_bodova', razdoblje)).toBe(minimumIgaraZaRazdoblje(razdoblje));
      expect(minimumIgaraZaMetriku('najbrzi_igraci', razdoblje)).toBe(minimumIgaraZaRazdoblje(razdoblje));
      expect(minimumIgaraZaMetriku('niz_rijeci', razdoblje)).toBe(minimumIgaraZaRazdoblje(razdoblje));
    }
  });

  it('gradi deep link bez razdoblja za napredak', () => {
    expect(putanjaLjestvice('kolekcija')).toBe('/ljestvice?kategorija=igraci&metrika=kolekcija');
    expect(putanjaLjestvice('najbrzi_igraci', 'tjedno')).toBe(
      '/ljestvice?kategorija=igraci&metrika=najbrzi_igraci&mod=dva_igraca&razdoblje=mjesecno',
    );
    expect(putanjaLjestvice('prosjek_bodova', 'svih_vremena', 'tri_igraca')).toBe(
      '/ljestvice?kategorija=igraci&metrika=prosjek_bodova&mod=tri_igraca&razdoblje=svih_vremena',
    );
  });
});

describe('odaberiSazetakLjestvice', () => {
  it('bira najmanje mjesto, pri izjednačenju prosjek pa dulje razdoblje', () => {
    expect(
      odaberiSazetakLjestvice([
        { metrika: 'niz_pobjeda', razdoblje: 'dnevno', pozicija: pozicija({ status: 'rangiran', mjesto: 4 }) },
        { metrika: 'prosjek_bodova', razdoblje: 'tjedno', pozicija: pozicija({ status: 'rangiran', mjesto: 4 }) },
        { metrika: 'prosjek_bodova', razdoblje: 'mjesecno', pozicija: pozicija({ status: 'rangiran', mjesto: 4 }) },
        { metrika: 'prosjek_bodova', razdoblje: 'dnevno', pozicija: pozicija({ status: 'rangiran', mjesto: 24 }) },
      ]),
    ).toEqual({ vrsta: 'rangiran', mjesto: 4, metrika: 'prosjek_bodova', razdoblje: 'mjesecno', mod: null });
  });

  it('pri istom mjestu prednost ima troboj ispred napretka, zatim brzina ispred niza riječi', () => {
    expect(
      odaberiSazetakLjestvice([
        { metrika: 'kolekcija', razdoblje: null, pozicija: pozicija({ status: 'rangiran', mjesto: 2 }) },
        { metrika: 'najbrzi_igraci', razdoblje: 'tjedno', pozicija: pozicija({ status: 'rangiran', mjesto: 2 }) },
        { metrika: 'niz_rijeci', razdoblje: 'svih_vremena', pozicija: pozicija({ status: 'rangiran', mjesto: 2 }) },
      ]),
    ).toEqual({ vrsta: 'rangiran', mjesto: 2, metrika: 'najbrzi_igraci', razdoblje: 'tjedno', mod: null });
  });

  it('bez ranga bira najmanji pozitivni nedostajeIgara', () => {
    expect(
      odaberiSazetakLjestvice([
        {
          metrika: 'prosjek_bodova',
          razdoblje: 'tjedno',
          pozicija: pozicija({ status: 'nedovoljan_broj_igara', odigraneIgre: 5, nedostajeIgara: 5 }),
        },
        {
          metrika: 'prosjek_bodova',
          razdoblje: 'dnevno',
          pozicija: pozicija({ status: 'nedovoljan_broj_igara', odigraneIgre: 4, minimumIgara: 5, nedostajeIgara: 1 }),
        },
        {
          metrika: 'niz_pobjeda',
          razdoblje: 'dnevno',
          pozicija: pozicija({ status: 'nema_rezultata', odigraneIgre: 5, nedostajeIgara: 0 }),
        },
      ]),
    ).toEqual({ vrsta: 'nedostaje', nedostajeIgara: 1, metrika: 'prosjek_bodova', razdoblje: 'dnevno', mod: null });
  });

  it('izdvaja samo rangirane ljestvice, najbolje mjesto prvo', () => {
    expect(
      izdvojiRangiraneSazetke([
        { metrika: 'niz_pobjeda', razdoblje: 'dnevno', pozicija: pozicija({ status: 'rangiran', mjesto: 8 }) },
        {
          metrika: 'prosjek_bodova',
          razdoblje: 'tjedno',
          pozicija: pozicija({ status: 'nedovoljan_broj_igara', nedostajeIgara: 2 }),
        },
        { metrika: 'kolekcija', razdoblje: null, pozicija: pozicija({ status: 'rangiran', mjesto: 2 }) },
        { metrika: 'prosjek_bodova', razdoblje: 'dnevno', pozicija: pozicija({ status: 'nema_rezultata' }) },
      ]),
    ).toEqual([
      { mjesto: 2, metrika: 'kolekcija', razdoblje: null, mod: null },
      { mjesto: 8, metrika: 'niz_pobjeda', razdoblje: 'dnevno', mod: null },
    ]);
  });

  it('bez ranga ne vraća nijednu ljestvicu', () => {
    expect(
      izdvojiRangiraneSazetke([
        { metrika: 'niz_pobjeda', razdoblje: 'tjedno', pozicija: pozicija({ status: 'nema_rezultata' }) },
      ]),
    ).toEqual([]);
  });

  it('za niz bez pobjede vraća nema_rezultata kad nema boljeg statusa', () => {
    expect(
      odaberiSazetakLjestvice([
        {
          metrika: 'niz_pobjeda',
          razdoblje: 'tjedno',
          pozicija: pozicija({ status: 'nema_rezultata', odigraneIgre: 10, nedostajeIgara: 0 }),
        },
      ]),
    ).toEqual({ vrsta: 'nema_rezultata', metrika: 'niz_pobjeda', razdoblje: 'tjedno', mod: null });
  });

  it('čuva format vremenske ljestvice u sažetku', () => {
    expect(
      odaberiSazetakLjestvice([
        { metrika: 'prosjek_bodova', razdoblje: 'mjesecno', mod: 'tri_igraca', pozicija: pozicija({ status: 'rangiran', mjesto: 3 }) },
        { metrika: 'prosjek_bodova', razdoblje: 'mjesecno', mod: 'dva_igraca', pozicija: pozicija({ status: 'rangiran', mjesto: 8 }) },
      ]),
    ).toEqual({ vrsta: 'rangiran', mjesto: 3, metrika: 'prosjek_bodova', razdoblje: 'mjesecno', mod: 'tri_igraca' });
  });
});
