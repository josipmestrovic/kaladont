import { describe, expect, it } from 'vitest';
import {
  DEFINICIJE_DOSTIGNUCA,
  jeDostignuceVidljivo,
  MAKSIMALNA_RAZINA,
} from 'zajednicko';
import {
  grupeOstvarenostiZaPrikaz,
  ID_ISKUSTVA_GLOBALNE_OSTVARENOSTI,
  naslovGrupeOstvarenosti,
} from './globalna-ostvarenost-prikaz.js';
import type { RedGlobalneOstvarenosti } from './tipovi.js';

function sviRedovi(postotak: number | null): RedGlobalneOstvarenosti[] {
  const redovi: RedGlobalneOstvarenosti[] = [];
  for (let razina = 1; razina <= MAKSIMALNA_RAZINA; razina += 1) {
    redovi.push({
      id: ID_ISKUSTVA_GLOBALNE_OSTVARENOSTI,
      naziv: 'Iskustvo',
      razina,
      postotak: razina === MAKSIMALNA_RAZINA ? 0 : postotak,
    });
  }
  for (const definicija of DEFINICIJE_DOSTIGNUCA) {
    if (!jeDostignuceVidljivo(definicija.id)) continue;
    for (let razina = 1; razina <= definicija.pragovi.length; razina += 1) {
      redovi.push({
        id: definicija.id,
        naziv: definicija.naziv,
        razina,
        postotak: 0,
      });
    }
  }
  return redovi;
}

describe('prikaz globalne ostvarenosti', () => {
  it('renderira sve razine, uključujući 0 %', () => {
    const grupe = grupeOstvarenostiZaPrikaz(sviRedovi(12.4), 4);
    const iskustvo = grupe.find((grupa) => grupa.id === ID_ISKUSTVA_GLOBALNE_OSTVARENOSTI);
    expect(iskustvo?.redovi).toHaveLength(MAKSIMALNA_RAZINA);
    expect(iskustvo?.redovi[0]).toMatchObject({ razina: 'LVL 1', ostvarenost: '12,4 %' });
    expect(iskustvo?.redovi.at(-1)).toMatchObject({ razina: `LVL ${MAKSIMALNA_RAZINA}`, ostvarenost: '0 %' });
    expect(naslovGrupeOstvarenosti(iskustvo!)).toBe(`Iskustvo · ${MAKSIMALNA_RAZINA} razina`);

    const vidljive = DEFINICIJE_DOSTIGNUCA.filter((d) => jeDostignuceVidljivo(d.id));
    const zvjezdice = grupe
      .filter((grupa) => grupa.id !== ID_ISKUSTVA_GLOBALNE_OSTVARENOSTI)
      .flatMap((grupa) => grupa.redovi);
    expect(grupe.filter((grupa) => grupa.id !== ID_ISKUSTVA_GLOBALNE_OSTVARENOSTI)).toHaveLength(vidljive.length);
    expect(zvjezdice).toHaveLength(vidljive.reduce((zbroj, d) => zbroj + d.pragovi.length, 0));
    expect(zvjezdice.every((red) => red.ostvarenost === '0 %')).toBe(true);
    expect(zvjezdice[0]?.razina).toBe('1 ★');
    const dugometras = grupe.find((grupa) => grupa.id === 'dugometras');
    expect(naslovGrupeOstvarenosti(dugometras!)).toBe(`Dugometraš · ${dugometras!.redovi.length} ★`);
  });

  it('bez nazivnika prikazuje crtu, ne 0 %', () => {
    const grupe = grupeOstvarenostiZaPrikaz(sviRedovi(0), 0);
    const svi = grupe.flatMap((grupa) => grupa.redovi);
    expect(svi.length).toBeGreaterThan(MAKSIMALNA_RAZINA);
    expect(svi.every((red) => red.ostvarenost === '—')).toBe(true);
  });

  it('sićušan pozitivan udio ne ispadne kao 0 %', () => {
    const grupe = grupeOstvarenostiZaPrikaz([
      { id: ID_ISKUSTVA_GLOBALNE_OSTVARENOSTI, naziv: 'Iskustvo', razina: 2, postotak: 0.05 },
    ], 1);
    expect(grupe[0]?.redovi[0]?.ostvarenost).toBe('< 0,1 %');
  });
});
