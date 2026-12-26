import { describe, expect, it } from 'vitest';
import {
  DEFINICIJE_DOSTIGNUCA,
  UKUPNO_ZVJEZDICA_DOSTIGNUCA,
  izracunajNovaDostignuca,
  jeDostignuceNovo,
} from '../src/dostignuca.js';

describe('dostignuca', () => {
  it('ima trideset i četiri dostignuća i 169 zvjezdica (Dnevni izazivač)', () => {
    expect(DEFINICIJE_DOSTIGNUCA).toHaveLength(34);
    expect(DEFINICIJE_DOSTIGNUCA.every((definicija) =>
      definicija.id === 'utrenirani' ? definicija.pragovi.length === 4 : definicija.pragovi.length === 5,
    )).toBe(true);
    expect(UKUPNO_ZVJEZDICA_DOSTIGNUCA).toBe(169);
    const dnevni = DEFINICIJE_DOSTIGNUCA.find((d) => d.id === 'dnevni_izazivac');
    expect(dnevni?.pragovi).toEqual([1, 5, 15, 30, 50]);
  });

  it('ne otključava servisna dostignuća kroz izracunajNovaDostignuca', () => {
    const nova = izracunajNovaDostignuca(
      {},
      {
        dovrseneMisije: 250,
        privatneIgre: 100,
        tjedniPaketi: 50,
        najboljiNizAktivnosti: 30,
        dvostrukeKrune: 50,
        cistePetice: 100,
        svePohvale: 50,
        rijetkeGrdosije: 100,
        dnevneDesetke: 5,
        tjedneElite: 5,
        mjesecneElite: 5,
        naDvijeFronte: 5,
        jezicniDetektivi: 50,
        cinkarosi: 5,
        trobojPobjede: 100,
        igreSDokazom: 50,
        kaladontSljedeci: 50,
        staraSkolaPobjede: 50,
        dnevniIzazoviZavrseni: 50,
        izazivacZvjezdice: 5,
      },
      1,
      true,
    );
    const idovi = nova.map((dostignuce) => dostignuce.id);
    expect(idovi).not.toContain('covjek_na_misiji');
    expect(idovi).not.toContain('privatnik');
    expect(idovi).not.toContain('tjedan_pod_kontrolom');
    expect(idovi).not.toContain('stalno_si_tu');
    expect(idovi).not.toContain('dvostruka_kruna');
    expect(idovi).not.toContain('cista_petica');
    expect(idovi).not.toContain('sve_pohvale');
    expect(idovi).not.toContain('rijetka_grdosija');
    expect(idovi).not.toContain('dnevna_desetka');
    expect(idovi).not.toContain('tjedna_elita');
    expect(idovi).not.toContain('mjesecna_elita');
    expect(idovi).not.toContain('na_dvije_fronte');
    expect(idovi).not.toContain('jezicni_detektiv');
    expect(idovi).not.toContain('cinkaros');
    expect(idovi).not.toContain('treca_sreca');
    expect(idovi).not.toContain('imam_nastavak');
    expect(idovi).not.toContain('salji_dalje');
    expect(idovi).not.toContain('stara_skola');
    expect(idovi).not.toContain('izazivac');
    expect(idovi).not.toContain('dnevni_izazivac');
  });

  it('preskače više razina i vraća najvišu novu razinu', () => {
    const [novo] = izracunajNovaDostignuca(
      { rijetkeLeksemskeGrupe: 0 },
      { rijetkeLeksemskeGrupe: 20 },
      1,
      false,
    );

    expect(novo).toEqual({ id: 'rijetkolovac', novaRazina: 3, maksimalnaRazina: 5 });
  });

  it('privatno propušta samo dostignuća označena za privatne sobe', () => {
    const nova = izracunajNovaDostignuca(
      {},
      { kaladontIzvedbe: 1, dugeRijeci: 1, rijetkeLeksemskeGrupe: 1 },
      10,
      true,
    );

    expect(nova.map((dostignuce) => dostignuce.id)).toEqual(['rijetkolovac', 'dugometras']);
  });

  it('računa Iskusnjaru iz razine iskustva', () => {
    const nova = izracunajNovaDostignuca({}, {}, 75, false);

    expect(nova.find((dostignuce) => dostignuce.id === 'iskusnjara')).toEqual({
      id: 'iskusnjara',
      novaRazina: 4,
      maksimalnaRazina: 5,
    });
  });

  it('ne najavljuje Iskusnjaru ako je ista razina već u trajnom napretku', () => {
    expect(izracunajNovaDostignuca({ razina: 11 }, {}, 11, false).find((dostignuce) => dostignuce.id === 'iskusnjara')).toBeUndefined();
    expect(izracunajNovaDostignuca({ razina: 9 }, {}, 11, false).find((dostignuce) => dostignuce.id === 'iskusnjara')).toEqual({
      id: 'iskusnjara',
      novaRazina: 1,
      maksimalnaRazina: 5,
    });
  });

  it('ne smanjuje trajni niz kada je trenutni niz kraći', () => {
    const nova = izracunajNovaDostignuca(
      { najduziStreak: 10 },
      { najduziStreak: 4 },
      1,
      false,
    );

    expect(nova).toEqual([]);
  });

  it('otključava zvjezdicu za svaki brojač koji dosegne prvi prag', () => {
    const brojači = [
      'rijetkeLeksemskeGrupe',
      'dugeRijeci',
      'najduziStreak',
      'kaladontIzvedbe',
      'kaladontZrtve',
      'izazvaneEliminacije',
      'mrtvaSlovaEliminacije',
      'javnePobjede',
      'povratneInformacije',
    ] as const;

    const prviPrag: Record<(typeof brojači)[number], number> = {
      rijetkeLeksemskeGrupe: 1,
      dugeRijeci: 1,
      najduziStreak: 3,
      kaladontIzvedbe: 1,
      kaladontZrtve: 1,
      izazvaneEliminacije: 1,
      mrtvaSlovaEliminacije: 1,
      javnePobjede: 1,
      povratneInformacije: 1,
    };

    for (const brojac of brojači) {
      const [novo] = izracunajNovaDostignuca({}, { [brojac]: prviPrag[brojac] }, 1, false);
      expect(novo?.novaRazina, brojac).toBe(1);
    }
  });

  it('označuje dostignuće kao novo ako je otključano unutar zadnjih 24 sata', () => {
    const sada = new Date();
    expect(jeDostignuceNovo(new Date(sada.getTime() - 60 * 60 * 1000))).toBe(true);
    expect(jeDostignuceNovo(new Date(sada.getTime() - 2 * 24 * 60 * 60 * 1000))).toBe(false);
    expect(jeDostignuceNovo(null)).toBe(false);
  });
});