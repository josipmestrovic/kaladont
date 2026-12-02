import { describe, expect, it } from 'vitest';
import {
  azurirajZakljucaniBrojSjedala,
  mozePoslatiRijec,
  mozePredatiX,
  mozeUreditiUnos,
  odaberiMobilniGameplayLayout,
  xPredajaVidljiv,
} from './mobilni-gameplay.js';

describe('azurirajZakljucaniBrojSjedala', () => {
  it('C01: bez partijaId ili nepotpun broj ne zaključava', () => {
    expect(
      azurirajZakljucaniBrojSjedala({
        partijaId: null,
        brojSjedala: 4,
        zakljucano: null,
      }),
    ).toBeNull();
    expect(
      azurirajZakljucaniBrojSjedala({
        partijaId: 'p1',
        brojSjedala: null,
        zakljucano: null,
      }),
    ).toBeNull();
    expect(
      azurirajZakljucaniBrojSjedala({
        partijaId: 'p1',
        brojSjedala: 0,
        zakljucano: null,
      }),
    ).toBeNull();
  });

  it('C01: zaključava potpunu snimku za partiju', () => {
    expect(
      azurirajZakljucaniBrojSjedala({
        partijaId: 'p1',
        brojSjedala: 5,
        zakljucano: null,
      }),
    ).toEqual({ partijaId: 'p1', broj: 5 });
  });

  it('C01: privatna 5→3 zadržava zaključanih 5', () => {
    const zakljucano = { partijaId: 'p1', broj: 5 };
    expect(
      azurirajZakljucaniBrojSjedala({
        partijaId: 'p1',
        brojSjedala: 3,
        zakljucano,
      }),
    ).toEqual(zakljucano);
  });

  it('C01: nova partija ne nasljeđuje prethodni odabir', () => {
    expect(
      azurirajZakljucaniBrojSjedala({
        partijaId: 'p2',
        brojSjedala: 4,
        zakljucano: { partijaId: 'p1', broj: 5 },
      }),
    ).toEqual({ partijaId: 'p2', broj: 4 });
  });

  it('C01: nepodudaranje partije uz nepotpunu novu snimku → null', () => {
    expect(
      azurirajZakljucaniBrojSjedala({
        partijaId: 'p2',
        brojSjedala: null,
        zakljucano: { partijaId: 'p1', broj: 5 },
      }),
    ).toBeNull();
  });
});

describe('odaberiMobilniGameplayLayout', () => {
  it('C01: SSR / nepoznat breakpoint → none', () => {
    expect(
      odaberiMobilniGameplayLayout({
        jeMobilni: null,
        jePrivatna: true,
        pocetniBrojSjedala: 5,
      }),
    ).toBe('none');
    expect(
      odaberiMobilniGameplayLayout({
        jeMobilni: undefined,
        jePrivatna: false,
        pocetniBrojSjedala: 2,
      }),
    ).toBe('none');
    expect(
      odaberiMobilniGameplayLayout({
        jeMobilni: false,
        jePrivatna: true,
        pocetniBrojSjedala: 6,
      }),
    ).toBe('none');
  });

  it('C01: nepoznata snimka → none', () => {
    expect(
      odaberiMobilniGameplayLayout({
        jeMobilni: true,
        jePrivatna: true,
        pocetniBrojSjedala: null,
      }),
    ).toBe('none');
  });

  it('C01: 2/3/4 → kompaktni', () => {
    for (const broj of [2, 3, 4]) {
      expect(
        odaberiMobilniGameplayLayout({
          jeMobilni: true,
          jePrivatna: false,
          pocetniBrojSjedala: broj,
        }),
      ).toBe('kompaktni');
      expect(
        odaberiMobilniGameplayLayout({
          jeMobilni: true,
          jePrivatna: true,
          pocetniBrojSjedala: broj,
        }),
      ).toBe('kompaktni');
    }
  });

  it('C01: privatna točno 5 i 6+ → fokus5plus', () => {
    expect(
      odaberiMobilniGameplayLayout({
        jeMobilni: true,
        jePrivatna: true,
        pocetniBrojSjedala: 5,
      }),
    ).toBe('fokus5plus');
    expect(
      odaberiMobilniGameplayLayout({
        jeMobilni: true,
        jePrivatna: true,
        pocetniBrojSjedala: 6,
      }),
    ).toBe('fokus5plus');
  });

  it('C01: javna partija nikad fokus5plus', () => {
    expect(
      odaberiMobilniGameplayLayout({
        jeMobilni: true,
        jePrivatna: false,
        pocetniBrojSjedala: 4,
      }),
    ).toBe('kompaktni');
  });
});

describe('mozeUreditiUnos / mozePoslatiRijec', () => {
  const bazaSlanja = {
    jeNaPotezu: true,
    vezaSpremna: true,
    slanjeUTijeku: false,
    mozePokrenuti: true,
    rijecZaSlanje: 'ab',
    duljinaPrefiksa: 2,
    stickyOdbijenaRijec: null as string | null,
    imeUTijeku: false,
  };

  it('C01: vlastiti potez dopušta uređivanje i slanje', () => {
    expect(mozeUreditiUnos({ jeNaPotezu: true, vezaSpremna: true })).toBe(true);
    expect(mozePoslatiRijec(bazaSlanja)).toBe(true);
  });

  it('C01: tuđi potez / eliminacija / terminal / sustav → nema uređivanja ni slanja', () => {
    expect(mozeUreditiUnos({ jeNaPotezu: false, vezaSpremna: true })).toBe(false);
    expect(mozePoslatiRijec({ ...bazaSlanja, jeNaPotezu: false })).toBe(false);
  });

  it('C01: čekanje dokaza (nije na potezu) blokira; vlastito dokazivanje dopušta', () => {
    expect(mozeUreditiUnos({ jeNaPotezu: false, vezaSpremna: true })).toBe(false);
    expect(mozePoslatiRijec({ ...bazaSlanja, jeNaPotezu: false })).toBe(false);
    expect(mozeUreditiUnos({ jeNaPotezu: true, vezaSpremna: true })).toBe(true);
    expect(mozePoslatiRijec({ ...bazaSlanja, jeNaPotezu: true })).toBe(true);
  });

  it('C01: nespremna veza blokira uređivanje i slanje', () => {
    expect(mozeUreditiUnos({ jeNaPotezu: true, vezaSpremna: false })).toBe(false);
    expect(mozePoslatiRijec({ ...bazaSlanja, vezaSpremna: false })).toBe(false);
  });

  it('C01: zahtjev u tijeku / nepoznat ishod blokira slanje, ne uređivanje', () => {
    expect(mozeUreditiUnos({ jeNaPotezu: true, vezaSpremna: true })).toBe(true);
    expect(mozePoslatiRijec({ ...bazaSlanja, slanjeUTijeku: true })).toBe(false);
    expect(mozePoslatiRijec({ ...bazaSlanja, mozePokrenuti: false })).toBe(false);
  });

  it('C01: sticky greška — uređivanje OK, isto slanje NE, druga riječ OK', () => {
    expect(mozeUreditiUnos({ jeNaPotezu: true, vezaSpremna: true })).toBe(true);
    expect(
      mozePoslatiRijec({
        ...bazaSlanja,
        rijecZaSlanje: 'slobodan',
        duljinaPrefiksa: 2,
        stickyOdbijenaRijec: 'slobodan',
      }),
    ).toBe(false);
    expect(
      mozePoslatiRijec({
        ...bazaSlanja,
        rijecZaSlanje: 'sloboda',
        duljinaPrefiksa: 2,
        stickyOdbijenaRijec: 'slobodan',
      }),
    ).toBe(true);
  });

  it('C01: IME kompozicija blokira slanje', () => {
    expect(mozePoslatiRijec({ ...bazaSlanja, imeUTijeku: true })).toBe(false);
  });

  it('C01: prefiks-only je valjan; prazna riječ nije', () => {
    expect(
      mozePoslatiRijec({
        ...bazaSlanja,
        rijecZaSlanje: 'ab',
        duljinaPrefiksa: 2,
      }),
    ).toBe(true);
    expect(
      mozePoslatiRijec({
        ...bazaSlanja,
        rijecZaSlanje: '',
        duljinaPrefiksa: 2,
      }),
    ).toBe(false);
    expect(
      mozePoslatiRijec({
        ...bazaSlanja,
        rijecZaSlanje: null,
        duljinaPrefiksa: 2,
      }),
    ).toBe(false);
  });
});

describe('xPredajaVidljiv / mozePredatiX', () => {
  const bazaX = {
    jeNaPotezu: true,
    vezaSpremna: true,
    slanjeUTijeku: false,
    trajanjePotezaSek: 0 as number | null,
    mozePokrenuti: true,
  };

  it('C01: X vidljiv samo uz trajanjePotezaSek === 0', () => {
    expect(xPredajaVidljiv({ trajanjePotezaSek: 0 })).toBe(true);
    expect(xPredajaVidljiv({ trajanjePotezaSek: 30 })).toBe(false);
    expect(xPredajaVidljiv({ trajanjePotezaSek: null })).toBe(false);
    expect(xPredajaVidljiv({ trajanjePotezaSek: undefined })).toBe(false);
  });

  it('C01: nestanak deadlinea bez trajanja 0 ne uključuje X', () => {
    // Vidljivost gleda samo trajanje; null nije OFF.
    expect(xPredajaVidljiv({ trajanjePotezaSek: null })).toBe(false);
    expect(mozePredatiX({ ...bazaX, trajanjePotezaSek: null })).toBe(false);
    expect(mozePredatiX({ ...bazaX, trajanjePotezaSek: 30 })).toBe(false);
  });

  it('C01: X aktivan samo na dopuštenom potezu uz vezu i bez pendinga', () => {
    expect(mozePredatiX(bazaX)).toBe(true);
    expect(mozePredatiX({ ...bazaX, jeNaPotezu: false })).toBe(false);
    expect(mozePredatiX({ ...bazaX, vezaSpremna: false })).toBe(false);
    expect(mozePredatiX({ ...bazaX, slanjeUTijeku: true })).toBe(false);
    expect(mozePredatiX({ ...bazaX, mozePokrenuti: false })).toBe(false);
  });

  it('C01: sticky greška ne blokira inače dopuštenu predaju', () => {
    // mozePredatiX nema sticky ulaz — namjerno odvojeno od slanja riječi.
    expect(mozePredatiX(bazaX)).toBe(true);
    expect(
      mozePoslatiRijec({
        jeNaPotezu: true,
        vezaSpremna: true,
        slanjeUTijeku: false,
        mozePokrenuti: true,
        rijecZaSlanje: 'slobodan',
        duljinaPrefiksa: 2,
        stickyOdbijenaRijec: 'slobodan',
      }),
    ).toBe(false);
  });
});
