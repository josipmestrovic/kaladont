import { describe, expect, it } from 'vitest';
import {
  odlukaBeforeNavigatePopstate,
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

  it('C03 FIX: bez aktivnog sudjelovanja nema potvrde (desktop / promatrač)', () => {
    expect(
      trebaPotvrduNapustanjaNavigacije({
        aktivnoSudjelovanje: false,
        aktualnaPartijaId: 'p1',
        odredistePathname: '/profil',
      }),
    ).toBe(false);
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

  it('završni ekran privatne sobe vraća u lobby, javni ide na naslovnicu (#293)', () => {
    expect(
      odlukaPopstateIgre({
        ignorirajSljedeci: false,
        zastitaRutaId: 'p1',
        aktualnaRutaId: 'p1',
        zastita: 'rezultati',
        napustiDijalogOtvoren: false,
        rezultatiPregled: true,
        privatnaSoba: true,
      }),
    ).toBe('rezultati_privatna_soba');
    expect(
      odlukaPopstateIgre({
        ignorirajSljedeci: false,
        zastitaRutaId: 'p1',
        aktualnaRutaId: 'p1',
        zastita: 'rezultati',
        napustiDijalogOtvoren: false,
        rezultatiPregled: true,
      }),
    ).toBe('rezultati_naslovnica');
  });
});

describe('dijalozi predaje / napuštanja', () => {
  it('C03: mobilni stamp — predaja se gasi na starom tokenu; leave ostaje kroz promjenu poteza', () => {
    expect(
      trebaZatvoritiDijalogPredaje({
        dijalogOtvoren: true,
        nacin: 'mobilni_stamp',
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
        terminal: true,
      }),
    ).toBe(false);
  });

  it('C03 FIX: desktop dijalog otvoren uz stamp null ostaje otvoren na vlastitom potezu', () => {
    expect(
      trebaZatvoritiDijalogPredaje({
        dijalogOtvoren: true,
        nacin: 'desktop',
        stampPartijaId: null,
        stampTurnToken: null,
        aktualnaPartijaId: 'p1',
        aktualniTurnToken: 't1',
        eliminiran: false,
        terminal: false,
        sustavBiraRijec: false,
        jeNaPotezu: true,
      }),
    ).toBe(false);
  });

  it('C03 FIX: desktop dijalog se zatvara na !jeNaPotezu / sustav / elim (legacy)', () => {
    expect(
      trebaZatvoritiDijalogPredaje({
        dijalogOtvoren: true,
        nacin: 'desktop',
        eliminiran: false,
        terminal: false,
        sustavBiraRijec: false,
        jeNaPotezu: false,
      }),
    ).toBe(true);
    expect(
      trebaZatvoritiDijalogPredaje({
        dijalogOtvoren: true,
        nacin: 'desktop',
        eliminiran: false,
        terminal: false,
        sustavBiraRijec: true,
        jeNaPotezu: true,
      }),
    ).toBe(true);
    expect(
      trebaZatvoritiDijalogPredaje({
        dijalogOtvoren: true,
        nacin: 'desktop',
        eliminiran: true,
        terminal: false,
        jeNaPotezu: true,
      }),
    ).toBe(true);
  });

  it('C03: sekvenca desktop Ne znam — otvori (stamp null) → effect ne gasi dok jeNaPotezu', () => {
    // Simulacija posaljiNeZnam desktop grane (bez stamp) + effect.
    const neZnamDijalog = true;
    const potvrdenMobilni = false;
    const stampPartijaId: string | null = null;
    const stampTurnToken: string | null = null;
    const mobilniXStamp = potvrdenMobilni && stampPartijaId !== null && stampTurnToken !== null;
    expect(mobilniXStamp).toBe(false);
    expect(
      trebaZatvoritiDijalogPredaje({
        dijalogOtvoren: neZnamDijalog,
        nacin: 'desktop',
        stampPartijaId,
        stampTurnToken,
        aktualnaPartijaId: 'p1',
        aktualniTurnToken: 't1',
        eliminiran: false,
        terminal: false,
        sustavBiraRijec: false,
        jeNaPotezu: true,
      }),
    ).toBe(false);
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

describe('odlukaBeforeNavigatePopstate', () => {
  it('KT1: ista putanja → shallow, window handler', () => {
    expect(
      odlukaBeforeNavigatePopstate({
        fromPathname: '/partija/p1',
        toPathname: '/partija/p1',
        aktivnoSudjelovanje: true,
        aktualnaPartijaId: 'p1',
        eliminiran: false,
        terminal: false,
      }),
    ).toBe('prepusti_window_handleru');
  });

  it('KT1: druga putanja + aktivni → potvrda; elim/terminal → dopusti', () => {
    expect(
      odlukaBeforeNavigatePopstate({
        fromPathname: '/partija/p1',
        toPathname: '/',
        aktivnoSudjelovanje: true,
        aktualnaPartijaId: 'p1',
        eliminiran: false,
        terminal: false,
      }),
    ).toBe('potvrdi_napustanje');
    expect(
      odlukaBeforeNavigatePopstate({
        fromPathname: '/partija/p1',
        toPathname: '/',
        aktivnoSudjelovanje: true,
        aktualnaPartijaId: 'p1',
        eliminiran: true,
        terminal: false,
      }),
    ).toBe('dopusti');
    expect(
      odlukaBeforeNavigatePopstate({
        fromPathname: '/partija/p1',
        toPathname: '/',
        aktivnoSudjelovanje: false,
        aktualnaPartijaId: 'p1',
        eliminiran: false,
        terminal: false,
      }),
    ).toBe('dopusti');
  });
});
