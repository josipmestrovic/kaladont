import { describe, expect, it } from 'vitest';
import {
  TEKST_BOT_RAZMISLJA,
  aktivniIgracJeBot,
  botRazmislja,
  tekstCekanjaPoteza,
  tekstLabeleBotSjedala,
  tekstMobilneLabeleBotSjedala,
} from './bot-razmislja.js';

const sjedala = [
  { igracId: 'ja', jeBot: false },
  { igracId: 'bot-1', jeBot: true },
  { igracId: 'ana', jeBot: false },
];

describe('aktivniIgracJeBot', () => {
  it('prepoznaje bota na potezu prema sjedalu', () => {
    expect(aktivniIgracJeBot({ aktivniIgracId: 'bot-1', sjedala })).toBe(true);
    expect(aktivniIgracJeBot({ aktivniIgracId: 'ana', sjedala })).toBe(false);
    expect(aktivniIgracJeBot({ aktivniIgracId: null, sjedala })).toBe(false);
  });
});

describe('botRazmislja', () => {
  it('vrijedi samo u aktivnoj fazi dok je bot na potezu', () => {
    expect(botRazmislja({ aktivnaFaza: true, aktivniIgracJeBot: true })).toBe(true);
    expect(botRazmislja({ aktivnaFaza: true, aktivniIgracJeBot: false })).toBe(false);
    expect(botRazmislja({ aktivnaFaza: false, aktivniIgracJeBot: true })).toBe(false);
  });
});

describe('tekstCekanjaPoteza', () => {
  it('zamjenjuje čekanje samo dok bot razmišlja', () => {
    expect(tekstCekanjaPoteza({ botRazmislja: true, zadaniTekst: 'Čekaš red' })).toBe(
      TEKST_BOT_RAZMISLJA,
    );
    expect(tekstCekanjaPoteza({ botRazmislja: false, zadaniTekst: 'Čekaš svoj red' })).toBe(
      'Čekaš svoj red',
    );
  });
});

describe('tekstLabeleBotSjedala', () => {
  it('na aktivnom bot sjedalu piše Bot razmišlja…', () => {
    expect(
      tekstLabeleBotSjedala({
        botRazmislja: true,
        aktivno: true,
        jeBot: true,
        zadaniTekst: 'Na redu!',
      }),
    ).toBe(TEKST_BOT_RAZMISLJA);
  });

  it('inače ostavlja zadani tekst', () => {
    expect(
      tekstLabeleBotSjedala({
        botRazmislja: true,
        aktivno: true,
        jeBot: false,
        zadaniTekst: 'TI SI NA REDU',
      }),
    ).toBe('TI SI NA REDU');
    expect(
      tekstLabeleBotSjedala({
        botRazmislja: false,
        aktivno: true,
        jeBot: true,
        zadaniTekst: 'Na redu!',
      }),
    ).toBe('Na redu!');
  });
});

describe('tekstMobilneLabeleBotSjedala', () => {
  it('mobilnu labelu daje samo aktivnom botu', () => {
    expect(
      tekstMobilneLabeleBotSjedala({ botRazmislja: true, aktivno: true, jeBot: true }),
    ).toBe(TEKST_BOT_RAZMISLJA);
    expect(
      tekstMobilneLabeleBotSjedala({ botRazmislja: true, aktivno: true, jeBot: false }),
    ).toBeNull();
    expect(
      tekstMobilneLabeleBotSjedala({ botRazmislja: false, aktivno: true, jeBot: true }),
    ).toBeNull();
  });
});
