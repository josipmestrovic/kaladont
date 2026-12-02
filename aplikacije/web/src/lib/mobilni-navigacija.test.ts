import { describe, expect, it } from 'vitest';
import {
  odlukaPopstateIgre,
  putanjaPendingOdredista,
  trebaPotvrduNapustanjaNavigacije,
  trebaZatvoritiDijalogNapustanja,
  trebaZatvoritiDijalogPredaje,
} from './mobilni-navigacija.js';

describe('trebaPotvrduNapustanjaNavigacije', () => {
  it('C03: ista partija ne traži potvrdu; druga partija da', () => {
    expect(
      trebaPotvrduNapustanjaNavigacije({
        aktivnoSudjelovanje: true,
        aktualnaPartijaId: 'p1',
        odredistePathname: '/partija/p1',
      }),
    ).toBe(false);
    expect(
      trebaPotvrduNapustanjaNavigacije({
        aktivnoSudjelovanje: true,
        aktualnaPartijaId: 'p1',
        odredistePathname: '/partija/p2',
      }),
    ).toBe(true);
    expect(
      trebaPotvrduNapustanjaNavigacije({
        aktivnoSudjelovanje: true,
        aktualnaPartijaId: 'p1',
        odredistePathname: '/profil',
      }),
    ).toBe(true);
  });
});

describe('odlukaPopstateIgre', () => {
  it('C03: prvi Back otvara dijalog; drugi Back ga zadržava (ne potvrđuje)', () => {
    expect(
      odlukaPopstateIgre({
        ignorirajSljedeci: false,
        zastitaRutaId: 'p1',
        aktualnaRutaId: 'p1',
        zastita: 'igra',
        napustiDijalogOtvoren: false,
        rezultatiPregled: false,
      }),
    ).toBe('otvori_napusti_dijalog');

    expect(
      odlukaPopstateIgre({
        ignorirajSljedeci: false,
        zastitaRutaId: 'p1',
        aktualnaRutaId: 'p1',
        zastita: 'igra',
        napustiDijalogOtvoren: true,
        rezultatiPregled: false,
      }),
    ).toBe('zadrzi_dijalog');
  });
});

describe('dijalozi predaje / napuštanja', () => {
  it('C03: predaja se gasi na starom tokenu; leave ostaje kroz promjenu poteza', () => {
    expect(
      trebaZatvoritiDijalogPredaje({
        dijalogOtvoren: true,
        stampPartijaId: 'p1',
        stampTurnToken: 't1',
        aktualnaPartijaId: 'p1',
        aktualniTurnToken: 't2',
        eliminiran: false,
        terminal: false,
      }),
    ).toBe(true);

    expect(
      trebaZatvoritiDijalogNapustanja({
        dijalogOtvoren: true,
        eliminiran: false,
        terminal: false,
      }),
    ).toBe(false);

    expect(
      trebaZatvoritiDijalogNapustanja({
        dijalogOtvoren: true,
        eliminiran: true,
        terminal: false,
      }),
    ).toBe(true);
  });

  it('C03: pending odredište čuva query i hash', () => {
    expect(
      putanjaPendingOdredista({
        pathname: '/profil',
        search: '?x=1',
        hash: '#y',
      }),
    ).toBe('/profil?x=1#y');
  });
});
