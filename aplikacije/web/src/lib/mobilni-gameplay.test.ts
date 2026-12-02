import { describe, expect, it } from 'vitest';
import {
  azurirajZakljucaniBrojSjedala,
  mozePoslatiRijec,
  mozePredatiX,
  mozeUreditiUnos,
  normalizirajPocetniBrojSjedala,
  odaberiMobilniGameplayLayout,
  odlukaMobilnogPrihvacenogEventa,
  smijeOcistitiMobilniDraftPoAck,
  smijeOcistitiMobilniDraftPoEventu,
  smijePotvrditiPredaju,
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

describe('clear draft / predaja stamp', () => {
  const stamp = {
    requestId: 'r1',
    rijec: 'sloboda',
    partijaId: 'p1',
    turnToken: 'tok-send',
  };

  it('C02: ACK clear samo za prihvaćen, matching requestId i isti draft kontekst', () => {
    expect(
      smijeOcistitiMobilniDraftPoAck({
        ishod: 'prihvacen',
        potvrdaRequestId: 'r1',
        stamp,
        draftOciscenZaRequestId: null,
        aktualnaPartijaId: 'p1',
        aktualniTurnToken: 'tok-send',
      }),
    ).toBe(true);
    expect(
      smijeOcistitiMobilniDraftPoAck({
        ishod: 'odbijen',
        potvrdaRequestId: 'r1',
        stamp,
        draftOciscenZaRequestId: null,
        aktualnaPartijaId: 'p1',
        aktualniTurnToken: 'tok-send',
      }),
    ).toBe(false);
    expect(
      smijeOcistitiMobilniDraftPoAck({
        ishod: 'prihvacen',
        potvrdaRequestId: 'r1',
        stamp,
        draftOciscenZaRequestId: 'r1',
        aktualnaPartijaId: 'p1',
        aktualniTurnToken: 'tok-send',
      }),
    ).toBe(false);
  });

  it('C02 dorada: zakašnjeli ACK starog poteza ne briše draft novog tokena', () => {
    expect(
      smijeOcistitiMobilniDraftPoAck({
        ishod: 'prihvacen',
        potvrdaRequestId: 'r1',
        stamp,
        draftOciscenZaRequestId: null,
        aktualnaPartijaId: 'p1',
        aktualniTurnToken: 'tok-novi',
      }),
    ).toBe(false);
  });

  it('C02 dorada: event smije razriješiti transport bez brisanja novijeg drafta', () => {
    // Isti kontekst — smije i završiti i očistiti.
    expect(
      odlukaMobilnogPrihvacenogEventa({
        jeVlastiti: true,
        prihvacenaRijec: 'sloboda',
        stamp,
        draftOciscenZaRequestId: null,
        aktivniRequestId: 'r1',
        aktivniVrsta: 'rijec',
        aktivniRijec: 'sloboda',
        aktivniStatus: 'slanje',
        aktualnaPartijaId: 'p1',
        aktualniTurnToken: 'tok-send',
      }),
    ).toEqual({ zavrsiRequestId: 'r1', ocistiDraft: true });

    // Novi potez (drugi turnToken) — razriješi stari zahtjev, draft ostaje.
    expect(
      odlukaMobilnogPrihvacenogEventa({
        jeVlastiti: true,
        prihvacenaRijec: 'sloboda',
        stamp,
        draftOciscenZaRequestId: null,
        aktivniRequestId: 'r1',
        aktivniVrsta: 'rijec',
        aktivniRijec: 'sloboda',
        aktivniStatus: 'slanje',
        aktualnaPartijaId: 'p1',
        aktualniTurnToken: 'tok-novi',
      }),
    ).toEqual({ zavrsiRequestId: 'r1', ocistiDraft: false });

    // Već obrađen status — ne završavaj ponovo.
    expect(
      odlukaMobilnogPrihvacenogEventa({
        jeVlastiti: true,
        prihvacenaRijec: 'sloboda',
        stamp,
        draftOciscenZaRequestId: null,
        aktivniRequestId: 'r1',
        aktivniVrsta: 'rijec',
        aktivniRijec: 'sloboda',
        aktivniStatus: 'prihvacen',
        aktualnaPartijaId: 'p1',
        aktualniTurnToken: 'tok-send',
      }),
    ).toEqual({ zavrsiRequestId: null, ocistiDraft: false });

    // Noviji zahtjev aktivan — zakašnjeli event ne dira transport ni draft.
    expect(
      odlukaMobilnogPrihvacenogEventa({
        jeVlastiti: true,
        prihvacenaRijec: 'sloboda',
        stamp,
        draftOciscenZaRequestId: null,
        aktivniRequestId: 'r2',
        aktivniVrsta: 'rijec',
        aktivniRijec: 'nova',
        aktivniStatus: 'slanje',
        aktualnaPartijaId: 'p1',
        aktualniTurnToken: 'tok-send',
      }),
    ).toEqual({ zavrsiRequestId: null, ocistiDraft: false });

    expect(
      smijeOcistitiMobilniDraftPoEventu({
        jeVlastiti: true,
        prihvacenaRijec: 'druga',
        stamp,
        draftOciscenZaRequestId: null,
        aktivniRequestId: 'r1',
        aktivniVrsta: 'rijec',
        aktivniRijec: 'sloboda',
        aktivniStatus: 'slanje',
        aktualnaPartijaId: 'p1',
        aktualniTurnToken: 'tok-send',
      }),
    ).toBe(false);
  });

  it('C02: zastarjela potvrda predaje ne prolazi', () => {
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
