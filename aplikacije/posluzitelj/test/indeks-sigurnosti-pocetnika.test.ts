import { describe, expect, it } from 'vitest';
import {
  izgradiIndeksSigurnostiPocetnika,
  oblikIzRjecnika,
  preostaloNakon,
  UpraviteljBrojacaSigurnosti,
} from '../src/bot/indeks-sigurnosti-pocetnika.js';

function indeksIz(oblici: Array<{ rijec: string; grupe: string[]; frekvencija: number }>) {
  return izgradiIndeksSigurnostiPocetnika(
    oblici.map((o) => oblikIzRjecnika(o.rijec, o.grupe, o.frekvencija)),
    1,
  );
}

describe('indeks sigurnosti početnika', () => {
  it('broji leksemske grupe, ne oblike iste leme', () => {
    const indeks = indeksIz([
      { rijec: 'dobar', grupe: ['pridjev:dobar:poz'], frekvencija: 200 },
      { rijec: 'dobra', grupe: ['pridjev:dobar:poz'], frekvencija: 180 },
      { rijec: 'dobro', grupe: ['pridjev:dobar:poz'], frekvencija: 150 },
      { rijec: 'dolazak', grupe: ['imenica:dolazak'], frekvencija: 120 },
    ]);
    expect(indeks.pocetnoPoPrefiksu.get('do')?.g100).toBe(2);
    expect(indeks.pocetnoPoPrefiksu.get('do')?.svi).toBe(2);
  });

  it('create/update/destroy drži lifecycle bez ostatka nakon kraja partije', () => {
    const indeks = indeksIz([
      { rijec: 'mama', grupe: ['imenica:mama'], frekvencija: 200 },
      { rijec: 'mapa', grupe: ['imenica:mapa'], frekvencija: 150 },
    ]);
    const upravitelj = new UpraviteljBrojacaSigurnosti();
    upravitelj.create('p1', indeks);
    expect(upravitelj.brojAktivnih()).toBe(1);
    upravitelj.update('p1', indeks, new Set(['imenica:mama']));
    expect(upravitelj.dohvati('p1')?.preostalo.get('ma')?.g100).toBe(1);
    upravitelj.update('p1', indeks, new Set(['imenica:mama']));
    expect(upravitelj.dohvati('p1')?.preostalo.get('ma')?.g100).toBe(1);
    upravitelj.destroy('p1');
    expect(upravitelj.dohvati('p1')).toBeUndefined();
    expect(upravitelj.brojAktivnih()).toBe(0);
    expect(upravitelj.update('p1', indeks, new Set(['imenica:mapa']))).toBeUndefined();
    expect(upravitelj.brojAktivnih()).toBe(0);
    upravitelj.create('p2', indeks);
    upravitelj.unistiSve();
    expect(upravitelj.brojAktivnih()).toBe(0);
  });

  it('prvaDva === zadnjaDva oduzima doprinos točno jednom', () => {
    const indeks = indeksIz([
      { rijec: 'mama', grupe: ['imenica:mama'], frekvencija: 200 },
      { rijec: 'tata', grupe: ['imenica:tata'], frekvencija: 180 },
      { rijec: 'kaka', grupe: ['imenica:kaka'], frekvencija: 150 },
      { rijec: 'mapa', grupe: ['imenica:mapa'], frekvencija: 140 },
      { rijec: 'tama', grupe: ['imenica:tama'], frekvencija: 130 },
      { rijec: 'kapa', grupe: ['imenica:kapa'], frekvencija: 120 },
    ]);
    const upravitelj = new UpraviteljBrojacaSigurnosti();
    const brojaci = upravitelj.create('p-isto', indeks);
    expect(brojaci.preostalo.get('ma')?.g100).toBe(2);
    const nakonMame = preostaloNakon(brojaci, indeks, 'mama', new Set());
    expect(nakonMame.g100).toBe(1);
    expect(nakonMame.svi).toBe(1);

    upravitelj.update('p-isto', indeks, new Set(['imenica:mama']));
    const nakonPotrosnje = preostaloNakon(
      upravitelj.dohvati('p-isto')!,
      indeks,
      'mama',
      new Set(['imenica:mama']),
    );
    expect(nakonPotrosnje.g100).toBe(1);
    expect(upravitelj.dohvati('p-isto')?.preostalo.get('ma')?.g100).toBe(1);
  });

  it('višegrupna riječ oduzima samo grupe koje doprinose prefiksu kraj', () => {
    const indeks = indeksIz([
      { rijec: 'poklon', grupe: ['imenica:poklon', 'glagol:pokloniti'], frekvencija: 200 },
      { rijec: 'ona', grupe: ['zamjenica:ona'], frekvencija: 180 },
      { rijec: 'onaj', grupe: ['zamjenica:onaj'], frekvencija: 160 },
      { rijec: 'klopka', grupe: ['imenica:klopka'], frekvencija: 140 },
    ]);
    const upravitelj = new UpraviteljBrojacaSigurnosti();
    const brojaci = upravitelj.create('p-vise', indeks);
    // kraj = on; doprinose zamjenica:ona i zamjenica:onaj. poklon počinje na po, ne na on.
    expect(brojaci.preostalo.get('on')?.g100).toBe(2);
    const nakon = preostaloNakon(brojaci, indeks, 'poklon', new Set());
    expect(nakon.g100).toBe(2);

    const indeksSObje = indeksIz([
      { rijec: 'poklon', grupe: ['imenica:poklon', 'glagol:pokloniti'], frekvencija: 200 },
      { rijec: 'onix', grupe: ['imenica:poklon'], frekvencija: 110 },
      { rijec: 'onda', grupe: ['prilog:onda:poz'], frekvencija: 190 },
    ]);
    const brojaci2 = upravitelj.create('p-vise-2', indeksSObje);
    expect(brojaci2.preostalo.get('on')?.g100).toBe(2);
    const nakonObje = preostaloNakon(brojaci2, indeksSObje, 'poklon', new Set());
    // imenica:poklon doprinosi prefiksu on preko oblika onix; glagol:pokloniti ne.
    expect(nakonObje.g100).toBe(1);

    upravitelj.update('p-vise-2', indeksSObje, new Set(['imenica:poklon']));
    const nakonPotrosnje = upravitelj.dohvati('p-vise-2')!;
    expect(nakonPotrosnje.preostalo.get('on')?.g100).toBe(1);
    const nakonJednePotrosene = preostaloNakon(
      nakonPotrosnje,
      indeksSObje,
      'poklon',
      new Set(['imenica:poklon']),
    );
    expect(nakonJednePotrosene.g100).toBe(1);
  });
});
