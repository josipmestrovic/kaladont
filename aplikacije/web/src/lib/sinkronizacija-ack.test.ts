import { describe, expect, it } from 'vitest';
import { odlukaPrimjeneSyncAck, syncAckJosVrijedi } from './sinkronizacija-ack.js';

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

    expect(
      syncAckJosVrijedi({
        aktivni: null,
        partijaIdSynca: 'p1',
        generacijaSynca: 1,
        trenutnaGeneracijaSata: 1,
      }),
    ).toBe(false);
  });
});

describe('odlukaPrimjeneSyncAck — zakašnjeli ACK ne dira novu partiju', () => {
  it('uspješan ACK stare generacije → ignoriraj (bez callbacka/spremnosti)', () => {
    const josVrijedi = syncAckJosVrijedi({
      aktivni: { partijaId: 'nova', generacijaSata: 2 },
      partijaIdSynca: 'stara',
      generacijaSynca: 1,
      trenutnaGeneracijaSata: 2,
    });
    expect(josVrijedi).toBe(false);
    expect(
      odlukaPrimjeneSyncAck({
        josVrijedi,
        greska: false,
        imaSnimku: true,
      }),
    ).toEqual({ vrsta: 'ignoriraj' });
  });

  it('prazan NEMA_PARTIJE ACK stare partije → ignoriraj (ne nedostupna)', () => {
    expect(
      odlukaPrimjeneSyncAck({
        josVrijedi: false,
        greska: false,
        imaSnimku: false,
        razlog: 'NEMA_PARTIJE',
      }),
    ).toEqual({ vrsta: 'ignoriraj' });

    // Kontrola: isti prazan ACK dok sync još vrijedi → nedostupna
    expect(
      odlukaPrimjeneSyncAck({
        josVrijedi: true,
        greska: false,
        imaSnimku: false,
        razlog: 'NEMA_PARTIJE',
      }),
    ).toEqual({ vrsta: 'prazan', spremnost: 'nedostupna' });
  });

  it('neuspješan ACK stare partije → ignoriraj (ne sync_fail na novoj)', () => {
    expect(
      odlukaPrimjeneSyncAck({
        josVrijedi: false,
        greska: true,
        imaSnimku: false,
      }),
    ).toEqual({ vrsta: 'ignoriraj' });

    expect(
      odlukaPrimjeneSyncAck({
        josVrijedi: true,
        greska: true,
        imaSnimku: false,
      }),
    ).toEqual({ vrsta: 'greska', spremnost: 'sync_fail' });
  });

  it('valjani uspješan ACK trenutne partije → uspjeh', () => {
    const josVrijedi = syncAckJosVrijedi({
      aktivni: { partijaId: 'p1', generacijaSata: 3 },
      partijaIdSynca: 'p1',
      generacijaSynca: 3,
      trenutnaGeneracijaSata: 3,
    });
    expect(
      odlukaPrimjeneSyncAck({
        josVrijedi,
        greska: false,
        imaSnimku: true,
      }),
    ).toEqual({ vrsta: 'uspjeh', snimkaOk: true });
  });
});
