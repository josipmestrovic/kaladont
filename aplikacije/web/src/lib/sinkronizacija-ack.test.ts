import { describe, expect, it } from 'vitest';
import {
  odlukaPrimjeneSyncAck,
  syncAckJosVrijedi,
  syncVecUTijekuZa,
} from './sinkronizacija-ack.js';

describe('syncAckJosVrijedi', () => {
  it('prihvaća samo aktivni sync iste partije i generacije', () => {
    expect(
      syncAckJosVrijedi({
        aktivni: { partijaId: 'p1', generacijaSata: 2 },
        partijaIdSynca: 'p1',
        generacijaSynca: 2,
        trenutnaGeneracijaSata: 2,
      }),
    ).toBe(true);

    expect(
      syncAckJosVrijedi({
        aktivni: { partijaId: 'p2', generacijaSata: 2 },
        partijaIdSynca: 'p1',
        generacijaSynca: 2,
        trenutnaGeneracijaSata: 2,
      }),
    ).toBe(false);

    expect(
      syncAckJosVrijedi({
        aktivni: { partijaId: 'p1', generacijaSata: 1 },
        partijaIdSynca: 'p1',
        generacijaSynca: 1,
        trenutnaGeneracijaSata: 2,
      }),
    ).toBe(false);
  });
});

describe('syncVecUTijekuZa', () => {
  it('dedupe samo unutar iste generacije; nakon bumpa isti ID nije blokiran', () => {
    expect(
      syncVecUTijekuZa({
        aktivni: { partijaId: 'p1', generacijaSata: 1 },
        partijaId: 'p1',
        trenutnaGeneracijaSata: 1,
      }),
    ).toBe(true);

    expect(
      syncVecUTijekuZa({
        aktivni: { partijaId: 'p1', generacijaSata: 1 },
        partijaId: 'p1',
        trenutnaGeneracijaSata: 2,
      }),
    ).toBe(false);

    expect(
      syncVecUTijekuZa({
        aktivni: { partijaId: 'p1', generacijaSata: 2 },
        partijaId: 'p2',
        trenutnaGeneracijaSata: 2,
      }),
    ).toBe(false);
  });
});

describe('odlukaPrimjeneSyncAck — put obrade ACK-a', () => {
  it('uspješan ACK stare generacije → ignoriraj', () => {
    const josVrijedi = syncAckJosVrijedi({
      aktivni: { partijaId: 'nova', generacijaSata: 2 },
      partijaIdSynca: 'stara',
      generacijaSynca: 1,
      trenutnaGeneracijaSata: 2,
    });
    expect(
      odlukaPrimjeneSyncAck({
        josVrijedi,
        greska: false,
        imaSnimku: true,
        snimkaPartijaId: 'stara',
        trazeniPartijaId: 'stara',
      }),
    ).toEqual({ vrsta: 'ignoriraj', razlog: 'zastarjelo' });
  });

  it('snimka druge partije → odbaci cijeli odgovor prije sata/callbacka/spremnosti', () => {
    expect(
      odlukaPrimjeneSyncAck({
        josVrijedi: true,
        greska: false,
        imaSnimku: true,
        snimkaPartijaId: 'tudja',
        trazeniPartijaId: 'moja',
      }),
    ).toEqual({ vrsta: 'ignoriraj', razlog: 'tudja_snimka' });
  });

  it('snimka bez partijaId uz valjani sync → uspjeh (stari payload)', () => {
    expect(
      odlukaPrimjeneSyncAck({
        josVrijedi: true,
        greska: false,
        imaSnimku: true,
        snimkaPartijaId: null,
        trazeniPartijaId: 'moja',
      }),
    ).toEqual({ vrsta: 'uspjeh', snimkaOk: true });
  });

  it('prazan NEMA_PARTIJE ACK stare partije → ignoriraj; valjan → nedostupna', () => {
    expect(
      odlukaPrimjeneSyncAck({
        josVrijedi: false,
        greska: false,
        imaSnimku: false,
        razlog: 'NEMA_PARTIJE',
        trazeniPartijaId: 'stara',
      }),
    ).toEqual({ vrsta: 'ignoriraj', razlog: 'zastarjelo' });

    expect(
      odlukaPrimjeneSyncAck({
        josVrijedi: true,
        greska: false,
        imaSnimku: false,
        razlog: 'NEMA_PARTIJE',
        trazeniPartijaId: 'moja',
      }),
    ).toEqual({ vrsta: 'prazan', spremnost: 'nedostupna' });
  });

  it('neuspješan ACK: zastarjelo ignorira; valjan → sync_fail', () => {
    expect(
      odlukaPrimjeneSyncAck({
        josVrijedi: false,
        greska: true,
        imaSnimku: false,
        trazeniPartijaId: 'stara',
      }),
    ).toEqual({ vrsta: 'ignoriraj', razlog: 'zastarjelo' });

    expect(
      odlukaPrimjeneSyncAck({
        josVrijedi: true,
        greska: true,
        imaSnimku: false,
        trazeniPartijaId: 'moja',
      }),
    ).toEqual({ vrsta: 'greska', spremnost: 'sync_fail' });
  });

  it('valjani uspješan ACK iste partije → uspjeh', () => {
    expect(
      odlukaPrimjeneSyncAck({
        josVrijedi: true,
        greska: false,
        imaSnimku: true,
        snimkaPartijaId: 'p1',
        trazeniPartijaId: 'p1',
      }),
    ).toEqual({ vrsta: 'uspjeh', snimkaOk: true });
  });
});
