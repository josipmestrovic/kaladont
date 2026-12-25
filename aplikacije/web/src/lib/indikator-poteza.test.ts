import { describe, expect, it } from 'vitest';
import {
  TEKST_NA_REDU,
  TEKST_TI_SI_NA_REDU,
  TEKST_TVOJ_RED,
  jeAktivnaFazaGameplaya,
  tekstDesktopLabeleSjedala,
  tekstMobilneLabeleLokalnogSjedala,
  tekstMobilnogOverlayReda,
  timerJePojacanNaLokalnomAvataru,
} from './indikator-poteza.js';

describe('jeAktivnaFazaGameplaya', () => {
  it('vrijedi samo za aktivnu rutu bez završenog gameplaya', () => {
    expect(jeAktivnaFazaGameplaya({ prikazRutePartije: 'aktivna', gameplayZavrsen: false })).toBe(
      true,
    );
    expect(jeAktivnaFazaGameplaya({ prikazRutePartije: 'aktivna', gameplayZavrsen: true })).toBe(
      false,
    );
    expect(
      jeAktivnaFazaGameplaya({ prikazRutePartije: 'zavrsni_tijek', gameplayZavrsen: false }),
    ).toBe(false);
    expect(jeAktivnaFazaGameplaya({ prikazRutePartije: 'rezultati', gameplayZavrsen: true })).toBe(
      false,
    );
  });
});

describe('tekstDesktopLabeleSjedala', () => {
  it('na lokalnom aktivnom sjedalu u aktivnoj fazi piše TI SI NA REDU', () => {
    expect(
      tekstDesktopLabeleSjedala({
        aktivnaFaza: true,
        aktivno: true,
        jeLokalni: true,
        eliminiran: false,
        pobjednik: false,
      }),
    ).toBe(TEKST_TI_SI_NA_REDU);
  });

  it('na tuđem aktivnom sjedalu ostavlja Na redu!', () => {
    expect(
      tekstDesktopLabeleSjedala({
        aktivnaFaza: true,
        aktivno: true,
        jeLokalni: false,
        eliminiran: false,
        pobjednik: false,
      }),
    ).toBe(TEKST_NA_REDU);
  });

  it('izvan aktivne faze ne uvodi TI SI NA REDU', () => {
    expect(
      tekstDesktopLabeleSjedala({
        aktivnaFaza: false,
        aktivno: true,
        jeLokalni: true,
        eliminiran: false,
        pobjednik: false,
      }),
    ).toBe(TEKST_NA_REDU);
  });

  it('Ispao i Pobjednik imaju prednost', () => {
    expect(
      tekstDesktopLabeleSjedala({
        aktivnaFaza: true,
        aktivno: false,
        jeLokalni: true,
        eliminiran: true,
        pobjednik: false,
      }),
    ).toBe('Ispao');
    expect(
      tekstDesktopLabeleSjedala({
        aktivnaFaza: false,
        aktivno: false,
        jeLokalni: true,
        eliminiran: false,
        pobjednik: true,
      }),
    ).toBe('Pobjednik');
  });
});

describe('tekstMobilneLabeleLokalnogSjedala', () => {
  it('labelu daje samo lokalnom aktivnom sjedalu u aktivnoj fazi', () => {
    expect(
      tekstMobilneLabeleLokalnogSjedala({
        aktivnaFaza: true,
        aktivno: true,
        jeLokalni: true,
      }),
    ).toBe(TEKST_TI_SI_NA_REDU);
    expect(
      tekstMobilneLabeleLokalnogSjedala({
        aktivnaFaza: true,
        aktivno: true,
        jeLokalni: false,
      }),
    ).toBeNull();
    expect(
      tekstMobilneLabeleLokalnogSjedala({
        aktivnaFaza: false,
        aktivno: true,
        jeLokalni: true,
      }),
    ).toBeNull();
  });
});

describe('tekstMobilnogOverlayReda', () => {
  it('u aktivnoj fazi mijenja TVOJ RED u TI SI NA REDU', () => {
    expect(tekstMobilnogOverlayReda(true)).toBe(TEKST_TI_SI_NA_REDU);
    expect(tekstMobilnogOverlayReda(false)).toBe(TEKST_TVOJ_RED);
  });
});

describe('timerJePojacanNaLokalnomAvataru', () => {
  it('pojačava timer samo na lokalnom avataru dok je lokalni igrač na redu', () => {
    expect(
      timerJePojacanNaLokalnomAvataru({
        aktivnaFaza: true,
        lokalniNaPotezu: true,
        sjedaloJeLokalno: true,
      }),
    ).toBe(true);
    expect(
      timerJePojacanNaLokalnomAvataru({
        aktivnaFaza: true,
        lokalniNaPotezu: true,
        sjedaloJeLokalno: false,
      }),
    ).toBe(false);
    expect(
      timerJePojacanNaLokalnomAvataru({
        aktivnaFaza: false,
        lokalniNaPotezu: true,
        sjedaloJeLokalno: true,
      }),
    ).toBe(false);
  });
});
