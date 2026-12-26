import { describe, expect, it } from 'vitest';
import {
  dekodirajCursorStavki,
  kodirajCursorStavki,
  spojiStavkeKolekcije,
  stranicaKolekcije,
  stranicaStavkiKolekcije,
  type FilteriStavkiKolekcije,
  type StavkaKolekcije,
} from '../src/profil/paginacija-kolekcije.js';

const slova: StavkaKolekcije[] = [
  { kljuc: 'imenica:dar', rijec: 'dar' },
  { kljuc: 'imenica:ćar', rijec: 'ćar' },
  { kljuc: 'imenica:car', rijec: 'car' },
  { kljuc: 'imenica:čar', rijec: 'čar' },
];

const lukovi: StavkaKolekcije[] = [
  { kljuc: 'imenica:luk', rijec: 'luk' },
  { kljuc: 'glagol:luk', rijec: 'luk' },
];

const zadaniFilteri: FilteriStavkiKolekcije = {
  kategorija: null,
  rijetkost: 'sve',
  duljina: 'sve',
  q: '',
  sort: 'najnovije',
  dopustiVlastitaImena: false,
};

describe('stranica kolekcije', () => {
  it('nakon č ne preskače ć ni d', () => {
    const prva = stranicaKolekcije(slova, 2, null);
    expect(prva.rijeci).toEqual(['car', 'čar']);
    expect(prva.imaJos).toBe(true);
    expect(prva.sljedeciCursor).toEqual({ rijec: 'čar', kljuc: 'imenica:čar' });

    const druga = stranicaKolekcije(slova, 2, prva.sljedeciCursor);
    expect(druga.rijeci).toEqual(['ćar', 'dar']);
    expect(druga.imaJos).toBe(false);
  });

  it('istu osnovnu riječ s dva ključa ne guta na granici stranice', () => {
    const prva = stranicaKolekcije(lukovi, 1, null);
    expect(prva.rijeci).toEqual(['luk']);
    expect(prva.sljedeciCursor).toEqual({ rijec: 'luk', kljuc: 'glagol:luk' });

    const druga = stranicaKolekcije(lukovi, 1, prva.sljedeciCursor);
    expect(druga.rijeci).toEqual(['luk']);
    expect(druga.imaJos).toBe(false);
    expect(druga.sljedeciCursor).toBeNull();
  });
});

describe('stavke kolekcije', () => {
  const sada = new Date('2026-12-26T12:00:00.000Z');

  it('spaja stupnjeve pridjeva uz najnoviji otkljucano i najrjeđi tier', () => {
    const stavke = spojiStavkeKolekcije(
      [
        { grupa: 'pridjev:lijep:poz', tier: 2, otkljucano: new Date('2026-12-20T10:00:00.000Z') },
        { grupa: 'pridjev:lijep:komp', tier: 0, otkljucano: new Date('2026-12-26T08:00:00.000Z') },
      ],
      false,
    );
    expect(stavke).toHaveLength(1);
    expect(stavke[0]).toMatchObject({
      kljuc: 'pridjev:lijep',
      rijec: 'lijep',
      tier: 0,
    });
    expect(stavke[0]?.otkljucano.toISOString()).toBe('2026-12-26T08:00:00.000Z');
  });

  it('ne uključuje vlastita imena kad je zastavica isključena', () => {
    const stavke = spojiStavkeKolekcije(
      [
        { grupa: 'imenica:stol', tier: null, otkljucano: sada },
        { grupa: 'vlastito_ime:zagreb', tier: null, otkljucano: sada },
      ],
      false,
    );
    expect(stavke.map((stavka) => stavka.rijec)).toEqual(['stol']);
  });

  it('kategorija vlastita_imena vraća prazan popis kad je zastavica isključena', () => {
    const stavke = spojiStavkeKolekcije(
      [{ grupa: 'vlastito_ime:zagreb', tier: null, otkljucano: sada }],
      true,
    );
    const stranica = stranicaStavkiKolekcije(
      stavke,
      { ...zadaniFilteri, kategorija: 'vlastita_imena', dopustiVlastitaImena: false },
      40,
      null,
      sada,
    );
    expect(stranica).toEqual({ stavke: [], imaJos: false, sljedeciCursor: null, ukupnoFiltrirano: 0 });
  });

  it('sortira najnovije, abecedno i najrjeđe te paginira cursorom', () => {
    const stavke = spojiStavkeKolekcije(
      [
        { grupa: 'imenica:dar', tier: null, otkljucano: new Date('2026-12-25T10:00:00.000Z') },
        { grupa: 'imenica:čar', tier: 0, otkljucano: new Date('2026-12-26T10:00:00.000Z') },
        { grupa: 'imenica:car', tier: 2, otkljucano: new Date('2026-12-24T10:00:00.000Z') },
      ],
      false,
    );

    const najnovije = stranicaStavkiKolekcije(stavke, { ...zadaniFilteri, sort: 'najnovije' }, 2, null, sada);
    expect(najnovije.stavke.map((stavka) => stavka.rijec)).toEqual(['čar', 'dar']);
    expect(najnovije.imaJos).toBe(true);
    expect(najnovije.stavke[0]?.novo).toBe(true);
    expect(najnovije.stavke[0]?.rijetkost).toBe('jako_rijetka');

    const drugaNajnovije = stranicaStavkiKolekcije(
      stavke,
      { ...zadaniFilteri, sort: 'najnovije' },
      2,
      najnovije.sljedeciCursor,
      sada,
    );
    expect(drugaNajnovije.stavke.map((stavka) => stavka.rijec)).toEqual(['car']);

    const abecedno = stranicaStavkiKolekcije(stavke, { ...zadaniFilteri, sort: 'abecedno' }, 10, null, sada);
    expect(abecedno.stavke.map((stavka) => stavka.rijec)).toEqual(['car', 'čar', 'dar']);

    const najrjedje = stranicaStavkiKolekcije(stavke, { ...zadaniFilteri, sort: 'najrjedje' }, 10, null, sada);
    expect(najrjedje.stavke.map((stavka) => stavka.rijec)).toEqual(['čar', 'car', 'dar']);
  });

  it('filtrira po vrsti, rijetkosti, duljini i pretrazi', () => {
    const stavke = spojiStavkeKolekcije(
      [
        { grupa: 'imenica:stol', tier: null, otkljucano: sada },
        { grupa: 'glagol:trčati', tier: 1, otkljucano: sada },
        { grupa: 'imenica:prijestolonasljednica', tier: 0, otkljucano: sada },
      ],
      false,
    );
    expect(
      stranicaStavkiKolekcije(stavke, { ...zadaniFilteri, kategorija: 'glagol' }, 10, null, sada).stavke.map(
        (stavka) => stavka.rijec,
      ),
    ).toEqual(['trčati']);
    expect(
      stranicaStavkiKolekcije(stavke, { ...zadaniFilteri, rijetkost: 'jako_rijetka' }, 10, null, sada).stavke.map(
        (stavka) => stavka.rijec,
      ),
    ).toEqual(['prijestolonasljednica']);
    expect(
      stranicaStavkiKolekcije(stavke, { ...zadaniFilteri, duljina: 'jako_duga' }, 10, null, sada).stavke.map(
        (stavka) => stavka.rijec,
      ),
    ).toEqual(['prijestolonasljednica']);
    expect(
      stranicaStavkiKolekcije(stavke, { ...zadaniFilteri, q: 'trč' }, 10, null, sada).stavke.map((stavka) => stavka.rijec),
    ).toEqual(['trčati']);
  });

  it('označava riječ kao novu samo unutar 24 sata', () => {
    const stavke = spojiStavkeKolekcije(
      [
        { grupa: 'imenica:novo', tier: null, otkljucano: new Date('2026-12-25T12:00:00.000Z') },
        { grupa: 'imenica:staro', tier: null, otkljucano: new Date('2026-12-25T11:59:59.000Z') },
      ],
      false,
    );
    const stranica = stranicaStavkiKolekcije(stavke, zadaniFilteri, 10, null, sada);
    expect(stranica.stavke.find((stavka) => stavka.rijec === 'novo')?.novo).toBe(true);
    expect(stranica.stavke.find((stavka) => stavka.rijec === 'staro')?.novo).toBe(false);
  });

  it('odbija neispravan cursor i cursor krivog sorta', () => {
    expect(dekodirajCursorStavki('nije-cursor', 'abecedno')).toBeNull();
    const kriviSort = kodirajCursorStavki({
      sort: 'najnovije',
      otkljucano: '2026-12-26T10:00:00.000Z',
      kljuc: 'imenica:dar',
    });
    expect(dekodirajCursorStavki(kriviSort, 'abecedno')).toBeNull();
    const ispravan = kodirajCursorStavki({ sort: 'abecedno', rijec: 'dar', kljuc: 'imenica:dar' });
    expect(dekodirajCursorStavki(ispravan, 'abecedno')).toEqual({
      sort: 'abecedno',
      rijec: 'dar',
      kljuc: 'imenica:dar',
    });
  });
});
