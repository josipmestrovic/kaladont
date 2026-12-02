import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./stanje-veze.svelte.js', () => {
  const stanjeVeze = {
    stanje: 'spremno',
    kod: null,
    poruka: null,
    brojPokusaja: 0,
    zadnjaPromjenaMs: 0,
    partijaNedostupna: false,
    obavijestIstekaSesije: false,
    spremnostPartije: 'spremna' as 'spremna' | 'sinkronizacija' | 'nedostupna',
  };
  return {
    stanjeVeze,
    postaviSpremnostPartije: (s: typeof stanjeVeze.spremnostPartije) => {
      stanjeVeze.spremnostPartije = s;
    },
  };
});

vi.mock('./dijagnostika-odbrojavanja.js', () => ({
  dijagnostikaAktivna: () => false,
  zabiljeziKlijentskoOdbrojavanje: () => {},
}));

vi.mock('./zavrsene-partije.js', () => ({
  jePartijaPoznatoZavrsena: () => false,
  trebaPostavitiPartijuNedostupnu: () => false,
}));

import { resetirajKlijentskiSatZaTestove } from './klijentski-sat.js';
import {
  dohvatiCekajuciRequestSyncZaTestove,
  jeValjanaPotvrdaZaRequest,
  ocistiCekajuciRequestSync,
  postaviAktivniSyncZaTestove,
  postaviCekajuciRequestSyncZaTestove,
  sinkronizirajPartiju,
} from './sinkronizacija-partije.js';
import type { KaladontSocket } from './socket.js';

type AckFn = (greska: Error | null, odg?: unknown) => void;

function stvoriMockSocket(odgovori: Array<unknown | Error>) {
  let indeks = 0;
  const emitCalls: unknown[] = [];
  const socket = {
    timeout: () => ({
      emit: (_dogadaj: string, payload: unknown, ack: AckFn) => {
        emitCalls.push(payload);
        const odg = odgovori[indeks++];
        queueMicrotask(() => {
          if (odg instanceof Error) ack(odg);
          else ack(null, odg);
        });
      },
    }),
  } as unknown as KaladontSocket;
  return { socket, emitCalls };
}

const snimka = (turnToken: string) => ({
  partijaId: 'p1',
  turnToken,
  serverVrijemeIso: new Date().toISOString(),
  sjedala: [],
  naPotezuId: 'ja',
  verzijaStanja: 1,
});

beforeEach(() => {
  resetirajKlijentskiSatZaTestove();
  postaviAktivniSyncZaTestove(null);
  postaviCekajuciRequestSyncZaTestove(null);
});

afterEach(() => {
  ocistiCekajuciRequestSync();
  postaviAktivniSyncZaTestove(null);
});

describe('jeValjanaPotvrdaZaRequest', () => {
  it('C04 FIX: zahtijeva requestId + partijaId + turnToken', () => {
    expect(
      jeValjanaPotvrdaZaRequest({
        requestId: 'r1',
        partijaId: 'p1',
        aktivniTurnToken: 't1',
        potvrda: {
          partijaId: 'p1',
          requestId: 'r1',
          turnToken: 't1',
          ishod: 'odbijen',
          kod: 'X',
          poruka: 'y',
        },
      }),
    ).toBe(true);
    expect(
      jeValjanaPotvrdaZaRequest({
        requestId: 'r1',
        partijaId: 'p1',
        aktivniTurnToken: 't1',
        potvrda: {
          partijaId: 'p1',
          requestId: 'r1',
          turnToken: 't-krivi',
          ishod: 'odbijen',
          kod: 'X',
          poruka: 'y',
        },
      }),
    ).toBe(false);
  });
});

describe('sinkronizirajPartiju lifecycle', () => {
  it('C04 FIX: obični sync → čekajući request → uspjeh s ACK', async () => {
    const { socket, emitCalls } = stvoriMockSocket([
      { snimka: snimka('t0') },
      {
        snimka: snimka('t1'),
        potvrdaNaredbe: {
          partijaId: 'p1',
          requestId: 'r1',
          turnToken: 't1',
          ishod: 'odbijen',
          kod: 'RIJEC_NE_POSTOJI',
          poruka: 'x',
        },
      },
    ]);

    const prvi = sinkronizirajPartiju({ socket, partijaId: 'p1' });
    const drugi = sinkronizirajPartiju({
      socket,
      partijaId: 'p1',
      requestId: 'r1',
      aktivniTurnToken: 't1',
      josTrebaRequest: () => true,
    });
    expect(await drugi).toEqual({ ok: false, odluka: null, odgovor: null });
    expect(dohvatiCekajuciRequestSyncZaTestove()?.razlog).toBe('cekaj_zavrsi_sync');

    const prviRez = await prvi;
    expect(prviRez.ok).toBe(true);
    await vi.waitFor(() => expect(emitCalls.length).toBe(2));
    await vi.waitFor(() => expect(dohvatiCekajuciRequestSyncZaTestove()).toBeNull());
  });

  it('C04 FIX: neuspjeh request synca → cekaj_recovery bez auto petlje', async () => {
    const { socket, emitCalls } = stvoriMockSocket([
      new Error('timeout'),
      new Error('timeout'),
      new Error('timeout'),
    ]);

    const rez = await sinkronizirajPartiju({
      socket,
      partijaId: 'p1',
      requestId: 'r1',
      aktivniTurnToken: 't1',
      josTrebaRequest: () => true,
    });
    expect(rez.ok).toBe(false);
    expect(dohvatiCekajuciRequestSyncZaTestove()?.razlog).toBe('cekaj_recovery');
    expect(emitCalls.length).toBe(1);

    await sinkronizirajPartiju({
      socket,
      partijaId: 'p1',
      requestId: 'r1',
      aktivniTurnToken: 't1',
      josTrebaRequest: () => true,
    });
    expect(dohvatiCekajuciRequestSyncZaTestove()?.razlog).toBe('cekaj_recovery');
    expect(emitCalls.length).toBe(2);

    await new Promise((r) => setTimeout(r, 30));
    expect(emitCalls.length).toBe(2);
  });

  it('C04 FIX: isti token bez valjanog ACK-a → zadrzi_nepoznat + recovery', async () => {
    const { socket } = stvoriMockSocket([
      {
        snimka: snimka('t1'),
        potvrdaNaredbe: {
          partijaId: 'p1',
          requestId: 'r1',
          turnToken: 't-krivi',
          ishod: 'odbijen',
          kod: 'X',
          poruka: 'y',
        },
      },
    ]);

    const rez = await sinkronizirajPartiju({
      socket,
      partijaId: 'p1',
      requestId: 'r1',
      aktivniTurnToken: 't1',
      josTrebaRequest: () => true,
    });
    expect(rez.ok).toBe(true);
    expect(rez.odluka).toBe('zadrzi_nepoznat');
    expect(dohvatiCekajuciRequestSyncZaTestove()?.razlog).toBe('cekaj_recovery');
    expect(dohvatiCekajuciRequestSyncZaTestove()?.requestId).toBe('r1');
  });

  it('C04 FIX: reconnect/ordinary sync pokupi recovery kontekst', async () => {
    postaviCekajuciRequestSyncZaTestove({
      partijaId: 'p1',
      requestId: 'r1',
      aktivniTurnToken: 't1',
      generacijaSata: 0,
      razlog: 'cekaj_recovery',
      josTreba: () => true,
    });
    const naPotvrdu = vi.fn();
    const { socket, emitCalls } = stvoriMockSocket([
      {
        snimka: snimka('t1'),
        potvrdaNaredbe: {
          partijaId: 'p1',
          requestId: 'r1',
          turnToken: 't1',
          ishod: 'odbijen',
          kod: 'RIJEC_NE_POSTOJI',
          poruka: 'x',
        },
      },
    ]);

    const rez = await sinkronizirajPartiju({
      socket,
      partijaId: 'p1',
      naPotvrdu,
    });
    expect(emitCalls[0]).toMatchObject({ partijaId: 'p1', requestId: 'r1' });
    expect(rez.odluka).toBe('primijeni_potvrdu');
    expect(naPotvrdu).toHaveBeenCalledOnce();
    expect(dohvatiCekajuciRequestSyncZaTestove()).toBeNull();
  });

  it('C04 FIX: cleanup tijekom čekanja uklanja pending', async () => {
    const { socket } = stvoriMockSocket([{ snimka: snimka('t0') }]);
    const prvi = sinkronizirajPartiju({ socket, partijaId: 'p1' });
    await sinkronizirajPartiju({
      socket,
      partijaId: 'p1',
      requestId: 'r1',
      aktivniTurnToken: 't1',
      josTrebaRequest: () => true,
    });
    expect(dohvatiCekajuciRequestSyncZaTestove()?.requestId).toBe('r1');
    ocistiCekajuciRequestSync({ partijaId: 'p1', requestId: 'r1' });
    expect(dohvatiCekajuciRequestSyncZaTestove()).toBeNull();
    await prvi;
  });
});
