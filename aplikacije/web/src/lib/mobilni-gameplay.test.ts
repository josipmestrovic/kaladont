import { describe, expect, it } from 'vitest';
import {
  azurirajZakljucaniBrojSjedala,
  mozePoslatiRijec,
  mozePredatiX,
  mozeUreditiUnos,
  normalizirajPocetniBrojSjedala,
  odaberiMobilniGameplayLayout,
  sljedeciDraftRev,
  smijeOcistitiDraftPoAck,
  smijePotvrditiPredaju,
  stanjeMobilnogSklopa,
  odlukaDocka,
  trebaBumpDraftRev,
  xPredajaVidljiv,
} from './mobilni-gameplay.js';

describe('normalizirajPocetniBrojSjedala', () => {
  it('C02: odbija 0, 1, negativne, decimalne, NaN, Infinity, null/undefined', () => {
    expect(normalizirajPocetniBrojSjedala(0)).toBeNull();
    expect(normalizirajPocetniBrojSjedala(1)).toBeNull();
    expect(normalizirajPocetniBrojSjedala(-2)).toBeNull();
    expect(normalizirajPocetniBrojSjedala(2.9)).toBeNull();
    expect(normalizirajPocetniBrojSjedala(Number.NaN)).toBeNull();
    expect(normalizirajPocetniBrojSjedala(Number.POSITIVE_INFINITY)).toBeNull();
    expect(normalizirajPocetniBrojSjedala(null)).toBeNull();
    expect(normalizirajPocetniBrojSjedala(undefined)).toBeNull();
  });

  it('C02: prihvaća cijele brojeve ≥ 2', () => {
    expect(normalizirajPocetniBrojSjedala(2)).toBe(2);
    expect(normalizirajPocetniBrojSjedala(5)).toBe(5);
    expect(normalizirajPocetniBrojSjedala(8)).toBe(8);
  });
});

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
    expect(
      azurirajZakljucaniBrojSjedala({
        partijaId: 'p1',
        brojSjedala: 1,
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
        pocetniBrojSjedala: 5,
      }),
    ).toBe('none');
    expect(
      odaberiMobilniGameplayLayout({
        jeMobilni: undefined,
        pocetniBrojSjedala: 2,
      }),
    ).toBe('none');
    expect(
      odaberiMobilniGameplayLayout({
        jeMobilni: false,
        pocetniBrojSjedala: 6,
      }),
    ).toBe('none');
  });

  it('C01: nepoznata snimka → none', () => {
    expect(
      odaberiMobilniGameplayLayout({
        jeMobilni: true,
        pocetniBrojSjedala: null,
      }),
    ).toBe('none');
  });

  it('C01: 2–8 su kompaktni stol', () => {
    for (const broj of [2, 3, 4, 5, 6, 7, 8]) {
      expect(
        odaberiMobilniGameplayLayout({
          jeMobilni: true,
          pocetniBrojSjedala: broj,
        }),
      ).toBe('kompaktni');
    }
  });
});

describe('mozeUreditiUnos / mozePoslatiRijec', () => {
  const bazaPoteza = {
    rutaPartijaId: 'p1',
    storePartijaId: 'p1',
    mojIgracId: 'ja',
    naPotezuId: 'ja',
    turnToken: 'tok-1',
    eliminiran: false,
    sustavBiraRijec: false,
    terminal: false,
    vezaSpremna: true,
  };

  const bazaSlanja = {
    ...bazaPoteza,
    slanjeUTijeku: false,
    mozePokrenuti: true,
    rijecZaSlanje: 'ab',
    duljinaPrefiksa: 2,
    stickyOdbijenaRijec: null as string | null,
    imeUTijeku: false,
  };

  it('C02: vlastiti potez dopušta uređivanje i slanje', () => {
    expect(mozeUreditiUnos(bazaPoteza)).toBe(true);
    expect(mozePoslatiRijec(bazaSlanja)).toBe(true);
  });

  it('C02: null === null nije valjani vlastiti potez', () => {
    expect(
      mozeUreditiUnos({
        ...bazaPoteza,
        mojIgracId: null,
        naPotezuId: null,
      }),
    ).toBe(false);
    expect(
      mozePoslatiRijec({
        ...bazaSlanja,
        mojIgracId: null,
        naPotezuId: null,
      }),
    ).toBe(false);
  });

  it('C02: kriva ruta / bez tokena / eliminacija / sustav / terminal blokiraju', () => {
    expect(mozeUreditiUnos({ ...bazaPoteza, storePartijaId: 'druga' })).toBe(false);
    expect(mozeUreditiUnos({ ...bazaPoteza, turnToken: null })).toBe(false);
    expect(mozeUreditiUnos({ ...bazaPoteza, eliminiran: true })).toBe(false);
    expect(mozeUreditiUnos({ ...bazaPoteza, sustavBiraRijec: true })).toBe(false);
    expect(mozeUreditiUnos({ ...bazaPoteza, terminal: true })).toBe(false);
  });

  it('C02: tuđi potez blokira; vlastito dokazivanje (na redu) dopušta', () => {
    expect(mozeUreditiUnos({ ...bazaPoteza, naPotezuId: 'drugi' })).toBe(false);
    expect(mozeUreditiUnos(bazaPoteza)).toBe(true);
  });

  it('C02: nespremna veza blokira uređivanje i slanje', () => {
    expect(mozeUreditiUnos({ ...bazaPoteza, vezaSpremna: false })).toBe(false);
    expect(mozePoslatiRijec({ ...bazaSlanja, vezaSpremna: false })).toBe(false);
  });

  it('C02: zahtjev u tijeku blokira slanje, ne uređivanje', () => {
    expect(mozeUreditiUnos(bazaPoteza)).toBe(true);
    expect(mozePoslatiRijec({ ...bazaSlanja, slanjeUTijeku: true })).toBe(false);
    expect(mozePoslatiRijec({ ...bazaSlanja, mozePokrenuti: false })).toBe(false);
  });

  it('C02: sticky greška — uređivanje OK, isto slanje NE', () => {
    expect(mozeUreditiUnos(bazaPoteza)).toBe(true);
    expect(
      mozePoslatiRijec({
        ...bazaSlanja,
        rijecZaSlanje: 'slobodan',
        stickyOdbijenaRijec: 'slobodan',
      }),
    ).toBe(false);
    expect(
      mozePoslatiRijec({
        ...bazaSlanja,
        rijecZaSlanje: 'sloboda',
        stickyOdbijenaRijec: 'slobodan',
      }),
    ).toBe(true);
  });

  it('C02: IME kompozicija blokira slanje', () => {
    expect(mozePoslatiRijec({ ...bazaSlanja, imeUTijeku: true })).toBe(false);
  });

  it('C02: prefiks-only je valjan; prazna riječ nije', () => {
    expect(mozePoslatiRijec({ ...bazaSlanja, rijecZaSlanje: 'ab', duljinaPrefiksa: 2 })).toBe(true);
    expect(mozePoslatiRijec({ ...bazaSlanja, rijecZaSlanje: '', duljinaPrefiksa: 2 })).toBe(false);
  });
});

describe('xPredajaVidljiv / mozePredatiX', () => {
  const bazaX = {
    rutaPartijaId: 'p1',
    storePartijaId: 'p1',
    mojIgracId: 'ja',
    naPotezuId: 'ja',
    turnToken: 'tok-1',
    eliminiran: false,
    sustavBiraRijec: false,
    terminal: false,
    vezaSpremna: true,
    slanjeUTijeku: false,
    trajanjePotezaSek: 0 as number | null,
    mozePokrenuti: true,
  };

  it('C02: X vidljiv samo uz trajanjePotezaSek === 0', () => {
    expect(xPredajaVidljiv({ trajanjePotezaSek: 0 })).toBe(true);
    expect(xPredajaVidljiv({ trajanjePotezaSek: 30 })).toBe(false);
    expect(xPredajaVidljiv({ trajanjePotezaSek: null })).toBe(false);
  });

  it('C02: nestanak deadlinea bez trajanja 0 ne uključuje X', () => {
    expect(mozePredatiX({ ...bazaX, trajanjePotezaSek: null })).toBe(false);
    expect(mozePredatiX({ ...bazaX, trajanjePotezaSek: 30 })).toBe(false);
  });

  it('C02: X aktivan samo na dopuštenom potezu uz vezu i bez pendinga', () => {
    expect(mozePredatiX(bazaX)).toBe(true);
    expect(mozePredatiX({ ...bazaX, naPotezuId: 'drugi' })).toBe(false);
    expect(mozePredatiX({ ...bazaX, vezaSpremna: false })).toBe(false);
    expect(mozePredatiX({ ...bazaX, slanjeUTijeku: true })).toBe(false);
  });
});

describe('draftRev / ACK clear / predaja stamp (#222 C04)', () => {
  it('C04: monotoni draftRev i bump samo pri stvarnoj promjeni', () => {
    expect(sljedeciDraftRev(0)).toBe(1);
    expect(sljedeciDraftRev(7)).toBe(8);
    expect(trebaBumpDraftRev({ staraVrijednost: 'ab', novaVrijednost: 'ab' })).toBe(false);
    expect(trebaBumpDraftRev({ staraVrijednost: 'ab', novaVrijednost: 'abc' })).toBe(true);
    expect(trebaBumpDraftRev({ staraVrijednost: 'Ab', novaVrijednost: 'Ab'.normalize('NFC') })).toBe(
      false,
    );
  });

  it('C04: ACK clear po draftRev — token smije napredovati', () => {
    expect(
      smijeOcistitiDraftPoAck({
        ishod: 'prihvacen',
        potvrdaRequestId: 'r1',
        zahtjevRequestId: 'r1',
        zahtjevDraftRev: 3,
        aktualniDraftRev: 3,
        draftOciscenZaRequestId: null,
        aktualnaPartijaId: 'p1',
        zahtjevPartijaId: 'p1',
      }),
    ).toBe(true);
    // A→B→A: rev napredovao — ne briši.
    expect(
      smijeOcistitiDraftPoAck({
        ishod: 'prihvacen',
        potvrdaRequestId: 'r1',
        zahtjevRequestId: 'r1',
        zahtjevDraftRev: 3,
        aktualniDraftRev: 5,
        draftOciscenZaRequestId: null,
        aktualnaPartijaId: 'p1',
        zahtjevPartijaId: 'p1',
      }),
    ).toBe(false);
    expect(
      smijeOcistitiDraftPoAck({
        ishod: 'odbijen',
        potvrdaRequestId: 'r1',
        zahtjevRequestId: 'r1',
        zahtjevDraftRev: 3,
        aktualniDraftRev: 3,
        draftOciscenZaRequestId: null,
        aktualnaPartijaId: 'p1',
        zahtjevPartijaId: 'p1',
      }),
    ).toBe(false);
  });

  it('C04: novi potez s istom riječi ne smije dijeliti stari draftRev', () => {
    const rev1 = sljedeciDraftRev(0);
    const rev2 = sljedeciDraftRev(rev1); // novi potez
    expect(rev1).not.toBe(rev2);
    expect(
      smijeOcistitiDraftPoAck({
        ishod: 'prihvacen',
        potvrdaRequestId: 'r-stari',
        zahtjevRequestId: 'r-stari',
        zahtjevDraftRev: rev1,
        aktualniDraftRev: rev2,
        draftOciscenZaRequestId: null,
        aktualnaPartijaId: 'p1',
        zahtjevPartijaId: 'p1',
      }),
    ).toBe(false);
  });

  it('C02/C04: zastarjela potvrda predaje ne prolazi', () => {
    expect(
      smijePotvrditiPredaju({
        stampPartijaId: 'p1',
        stampTurnToken: 'tok-1',
        aktualnaPartijaId: 'p1',
        aktualniTurnToken: 'tok-1',
      }),
    ).toBe(true);
    expect(
      smijePotvrditiPredaju({
        stampPartijaId: 'p1',
        stampTurnToken: 'tok-1',
        aktualnaPartijaId: 'p1',
        aktualniTurnToken: 'tok-2',
      }),
    ).toBe(false);
  });
});

describe('stanjeMobilnogSklopa', () => {
  it('zadano je sivo i bez uređivanja; aktivno samo na vlastitom potezu', () => {
    expect(
      stanjeMobilnogSklopa({
        vezaSpremna: true,
        eliminiran: false,
        mozeUrediti: false,
        mozePoslati: false,
        cekaTudiPotez: false,
      }),
    ).toEqual({ uredjivanje: false, slanje: false, siv: true, status: 'neaktivan' });
    expect(
      stanjeMobilnogSklopa({
        vezaSpremna: true,
        eliminiran: false,
        mozeUrediti: true,
        mozePoslati: true,
        cekaTudiPotez: false,
      }),
    ).toEqual({ uredjivanje: true, slanje: true, siv: false, status: 'aktivan' });
  });

  it('pending slanje ne sivi sklop i gasi oba slanja', () => {
    expect(
      stanjeMobilnogSklopa({
        vezaSpremna: true,
        eliminiran: false,
        mozeUrediti: true,
        mozePoslati: false,
        cekaTudiPotez: false,
      }),
    ).toEqual({ uredjivanje: true, slanje: false, siv: false, status: 'aktivan' });
  });

  it('tuđi potez, veza i ispadanje imaju odvojen status', () => {
    expect(
      stanjeMobilnogSklopa({
        vezaSpremna: true,
        eliminiran: false,
        mozeUrediti: false,
        mozePoslati: true,
        cekaTudiPotez: true,
      }).status,
    ).toBe('cekas-red');
    expect(
      stanjeMobilnogSklopa({
        vezaSpremna: false,
        eliminiran: true,
        mozeUrediti: false,
        mozePoslati: false,
        cekaTudiPotez: true,
      }).status,
    ).toBe('povezivanje');
    expect(
      stanjeMobilnogSklopa({
        vezaSpremna: true,
        eliminiran: true,
        mozeUrediti: false,
        mozePoslati: false,
        cekaTudiPotez: true,
      }).status,
    ).toBe('ispao');
  });
});

describe('odlukaDocka', () => {
  const mir = {
    eliminiran: false,
    mozeUrediti: false,
    jaDokazujem: false,
    jePocetniPrijelaz: false,
    sustavBiraRijec: false,
    gameplayZavrsen: false,
    zavrsniSazetak: false,
    fazaDokaza: false,
  };

  it('ja eliminiran je rezerva i pobjeđuje sve', () => {
    expect(odlukaDocka({ ...mir, eliminiran: true, mozeUrediti: true, jaDokazujem: true })).toBe('rezerva');
  });

  it('mogu urediti ili ja dokazujem daje tipkovnicu iako info faza stoji', () => {
    expect(odlukaDocka({ ...mir, mozeUrediti: true, jePocetniPrijelaz: true })).toBe('tipkovnica');
    expect(odlukaDocka({
      ...mir,
      jaDokazujem: true,
      mozeUrediti: false,
      fazaDokaza: true,
      sustavBiraRijec: true,
    })).toBe('tipkovnica');
  });

  it('info faze pokrivaju odbrojavanje, sustav, sažetak i tuđi dokaz', () => {
    expect(odlukaDocka({ ...mir, jePocetniPrijelaz: true })).toBe('info');
    expect(odlukaDocka({ ...mir, sustavBiraRijec: true })).toBe('info');
    expect(odlukaDocka({ ...mir, sustavBiraRijec: true, gameplayZavrsen: true })).toBe('sivo');
    expect(odlukaDocka({ ...mir, zavrsniSazetak: true })).toBe('info');
    expect(odlukaDocka({ ...mir, fazaDokaza: true })).toBe('info');
  });

  it('zadnja eliminacija sama ne drži info kad sustav više ne bira', () => {
    expect(odlukaDocka({ ...mir, mozeUrediti: true })).toBe('tipkovnica');
    expect(odlukaDocka(mir)).toBe('sivo');
  });
});
