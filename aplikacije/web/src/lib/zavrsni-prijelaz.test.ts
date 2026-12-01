import { describe, expect, it } from 'vitest';
import {
  izgradiZavrsniPrijelazIzSnimke,
  izracunajPartijaZavrsava,
  jeGameplayZavrsen,
  jeZavrsnaEliminacija,
  odaberiDeadlineRezultata,
  smijeOtkritiKonacneRezultate,
  smijePrikazatiPromatraca,
  smijePrikazatiSpremanje,
  trebaZavrsniSazetak,
  zakljucajPrikazRezultataDeadline,
  type ZavrsniPrijelaz,
} from './zavrsni-prijelaz.js';

const prijelaz: ZavrsniPrijelaz = {
  partijaId: 'p1',
  prikazRezultataOdIso: '2026-01-01T12:00:05.000Z',
  plasmani: [
    {
      igracId: 'a',
      nadimak: 'Ana',
      plasman: 1,
      bodovi: 1,
      eliminacije: 0,
      nacinIspadanja: 'pobjednik',
      javniProfil: false,
      jeBot: false,
    },
  ],
};

describe('zavrsni-prijelaz', () => {
  it('završna elim: plasman 2 ili partijaZavrsava (rani stop)', () => {
    expect(jeZavrsnaEliminacija({ plasman: 2 })).toBe(true);
    expect(jeZavrsnaEliminacija({ plasman: 3, partijaZavrsava: true })).toBe(true);
    expect(jeZavrsnaEliminacija({ plasman: 3 })).toBe(false);
    expect(jeZavrsnaEliminacija({ plasman: 4 })).toBe(false);
  });

  it('gameplay završen čim postoji terminalni prijelaz / kraj / spremanje', () => {
    expect(
      jeGameplayZavrsen({
        partijaZavrsava: false,
        zavrsniPrijelaz: null,
        imaKraj: false,
        statusSpremanja: 'nije_zavrsena',
      }),
    ).toBe(false);
    expect(
      jeGameplayZavrsen({
        partijaZavrsava: true,
        zavrsniPrijelaz: null,
        imaKraj: false,
        statusSpremanja: 'nije_zavrsena',
      }),
    ).toBe(true);
    expect(
      jeGameplayZavrsen({
        partijaZavrsava: false,
        zavrsniPrijelaz: prijelaz,
        imaKraj: false,
        statusSpremanja: 'spremanje_rezultata',
      }),
    ).toBe(true);
    expect(
      jeGameplayZavrsen({
        partijaZavrsava: false,
        zavrsniPrijelaz: null,
        imaKraj: true,
        statusSpremanja: 'rezultati_spremljeni',
      }),
    ).toBe(true);
  });

  it('jedan završni sažetak tek uz prijelaz/kraj (ne sam partijaZavrsava)', () => {
    expect(
      trebaZavrsniSazetak({
        partijaZavrsava: true,
        zavrsniPrijelaz: null,
        imaKraj: false,
        prikaziRezultate: false,
      }),
    ).toBe(false);
    expect(
      trebaZavrsniSazetak({
        partijaZavrsava: true,
        zavrsniPrijelaz: prijelaz,
        imaKraj: false,
        prikaziRezultate: false,
      }),
    ).toBe(true);
    expect(
      trebaZavrsniSazetak({
        partijaZavrsava: true,
        zavrsniPrijelaz: prijelaz,
        imaKraj: true,
        prikaziRezultate: true,
      }),
    ).toBe(false);
  });

  it('promatrač: ne na terminalnoj elim / prijelazu / kraju', () => {
    expect(
      smijePrikazatiPromatraca({
        jeEliminiran: true,
        imaKraj: false,
        partijaZavrsava: false,
        zavrsniPrijelaz: null,
        statusSpremanja: 'nije_zavrsena',
        ponistena: false,
      }),
    ).toBe(true);
    expect(
      smijePrikazatiPromatraca({
        jeEliminiran: true,
        imaKraj: false,
        partijaZavrsava: true,
        zavrsniPrijelaz: null,
        statusSpremanja: 'nije_zavrsena',
        ponistena: false,
      }),
    ).toBe(false);
    expect(
      smijePrikazatiPromatraca({
        jeEliminiran: true,
        imaKraj: false,
        partijaZavrsava: false,
        zavrsniPrijelaz: prijelaz,
        statusSpremanja: 'spremanje_rezultata',
        ponistena: false,
      }),
    ).toBe(false);
    expect(
      smijePrikazatiPromatraca({
        jeEliminiran: true,
        imaKraj: true,
        partijaZavrsava: false,
        zavrsniPrijelaz: null,
        statusSpremanja: 'nije_zavrsena',
        ponistena: false,
      }),
    ).toBe(false);
  });

  it('Spremanje: samo recovery bez terminalnog sažetka', () => {
    expect(
      smijePrikazatiSpremanje({
        imaKraj: false,
        zavrsniPrijelaz: null,
        partijaZavrsava: false,
        statusSpremanja: 'spremanje_rezultata',
      }),
    ).toBe(true);
    expect(
      smijePrikazatiSpremanje({
        imaKraj: false,
        zavrsniPrijelaz: prijelaz,
        partijaZavrsava: false,
        statusSpremanja: 'spremanje_rezultata',
      }),
    ).toBe(false);
    expect(
      smijePrikazatiSpremanje({
        imaKraj: true,
        zavrsniPrijelaz: null,
        partijaZavrsava: false,
        statusSpremanja: 'spremanje_rezultata',
      }),
    ).toBe(false);
    expect(
      smijePrikazatiSpremanje({
        imaKraj: false,
        zavrsniPrijelaz: null,
        partijaZavrsava: true,
        statusSpremanja: 'spremanje_rezultata',
      }),
    ).toBe(false);
  });

  it('zaključava prvi autoritativni rok; resultsVisibleAtIso ne pregazi', () => {
    const rani = '2026-01-01T12:00:05.000Z';
    const kasni = '2026-01-01T12:00:08.000Z';
    expect(zakljucajPrikazRezultataDeadline(null, rani)).toBe(rani);
    expect(zakljucajPrikazRezultataDeadline(rani, kasni)).toBe(rani);
    expect(
      odaberiDeadlineRezultata({
        zakljucaniDeadlineIso: rani,
        prikazRezultataOdIso: kasni,
        resultsVisibleAtIso: '2026-01-01T12:00:09.000Z',
      }),
    ).toBe(rani);
    expect(
      odaberiDeadlineRezultata({
        zakljucaniDeadlineIso: null,
        prikazRezultataOdIso: null,
        resultsVisibleAtIso: kasni,
      }),
    ).toBe(kasni);
  });

  it('konačni rezultati tek uz istekao rok + kraj + spremljeno', () => {
    expect(
      smijeOtkritiKonacneRezultate({
        rokIstekao: true,
        imaKraj: true,
        statusSpremanja: 'rezultati_spremljeni',
      }),
    ).toBe(true);
    // DB dulji od countdowna — ne otkrivaj nepotpune nagrade.
    expect(
      smijeOtkritiKonacneRezultate({
        rokIstekao: true,
        imaKraj: false,
        statusSpremanja: 'spremanje_rezultata',
      }),
    ).toBe(false);
    expect(
      smijeOtkritiKonacneRezultate({
        rokIstekao: true,
        imaKraj: true,
        statusSpremanja: 'spremanje_rezultata',
      }),
    ).toBe(false);
    expect(
      smijeOtkritiKonacneRezultate({
        rokIstekao: false,
        imaKraj: true,
        statusSpremanja: 'rezultati_spremljeni',
      }),
    ).toBe(false);
  });

  it('životni ciklus: rani prijelaz → čekanje DB → otkrivanje', () => {
    const snimka = izgradiZavrsniPrijelazIzSnimke({
      partijaId: 'p1',
      zavrsena: true,
      prikazRezultataOdIso: prijelaz.prikazRezultataOdIso,
      privremeniPlasmani: prijelaz.plasmani,
    });
    expect(snimka).toEqual(prijelaz);

    const tijekomSpremanja = {
      partijaZavrsava: true,
      zavrsniPrijelaz: snimka,
      imaKraj: false,
      statusSpremanja: 'spremanje_rezultata' as const,
      prikaziRezultate: false,
    };
    expect(jeGameplayZavrsen(tijekomSpremanja)).toBe(true);
    expect(
      trebaZavrsniSazetak({
        ...tijekomSpremanja,
        zavrsniPrijelaz: snimka,
      }),
    ).toBe(true);
    expect(
      smijePrikazatiSpremanje({
        imaKraj: false,
        zavrsniPrijelaz: snimka,
        partijaZavrsava: true,
        statusSpremanja: 'spremanje_rezultata',
      }),
    ).toBe(false);
    expect(
      smijeOtkritiKonacneRezultate({
        rokIstekao: true,
        imaKraj: false,
        statusSpremanja: 'spremanje_rezultata',
      }),
    ).toBe(false);

    // Konačni kraj stiže tijekom/nakon odbrojavanja.
    expect(
      smijeOtkritiKonacneRezultate({
        rokIstekao: false,
        imaKraj: true,
        statusSpremanja: 'rezultati_spremljeni',
      }),
    ).toBe(false);
    expect(
      smijeOtkritiKonacneRezultate({
        rokIstekao: true,
        imaKraj: true,
        statusSpremanja: 'rezultati_spremljeni',
      }),
    ).toBe(true);
    expect(
      trebaZavrsniSazetak({
        partijaZavrsava: true,
        zavrsniPrijelaz: snimka,
        imaKraj: true,
        prikaziRezultate: true,
      }),
    ).toBe(false);
  });

  it('partijaZavrsava: dokaz-preskok nije nepovratni završetak', () => {
    expect(
      izracunajPartijaZavrsava({
        brojAktivnihNakonElim: 2,
        raniStopBezCovjeka: true,
        preskociNastavak: true,
      }),
    ).toBe(false);
    expect(
      izracunajPartijaZavrsava({
        brojAktivnihNakonElim: 2,
        raniStopBezCovjeka: true,
        preskociNastavak: false,
      }),
    ).toBe(true);
    expect(
      izracunajPartijaZavrsava({
        brojAktivnihNakonElim: 1,
        raniStopBezCovjeka: false,
        preskociNastavak: true,
      }),
    ).toBe(true);
  });

  it('snimka bez roka/plasmana ne gradi privremeni prijelaz', () => {
    expect(
      izgradiZavrsniPrijelazIzSnimke({
        partijaId: 'p1',
        zavrsena: true,
        prikazRezultataOdIso: null,
        privremeniPlasmani: prijelaz.plasmani,
      }),
    ).toBeNull();
    expect(
      izgradiZavrsniPrijelazIzSnimke({
        partijaId: 'p1',
        zavrsena: false,
        prikazRezultataOdIso: prijelaz.prikazRezultataOdIso,
        privremeniPlasmani: prijelaz.plasmani,
      }),
    ).toBeNull();
  });
});
