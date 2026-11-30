/**
 * Korelirana sinkronizacija partije (#142 D).
 * Jedan postupak po partiji; ne ubija zdravu Socket.IO vezu.
 * Pomak sata živi u klijentski-sat (#177).
 */
import type { PotvrdaNaredbePoteza, StanjePartije } from 'zajednicko';
import type { KaladontSocket } from './socket.js';
import { dijagnostikaAktivna, zabiljeziKlijentskoOdbrojavanje } from './dijagnostika-odbrojavanja.js';
import {
  biljeziPasivniPomak,
  dohvatiGeneracijuSata,
  dohvatiPomakSataMs,
  evaluirajRttUzorak,
  imaUzorakSata,
  obiljeziUzorakZastarjelim,
  osigurajSidroSesije,
  pokusajPostavitiKvalitetanPomak,
} from './klijentski-sat.js';
import {
  odlukaPrimjeneSyncAck,
  syncAckJosVrijedi,
  syncVecUTijekuZa,
  type AktivniSync,
} from './sinkronizacija-ack.js';
import {
  odlukaNakonSyncSnimke,
  sljedecaSpremnostPartije,
} from './spremnost-partije.js';
import { postaviSpremnostPartije, stanjeVeze } from './stanje-veze.svelte.js';
import {
  jePartijaPoznatoZavrsena,
  trebaPostavitiPartijuNedostupnu,
} from './zavrsene-partije.js';

export type OdgovorPartijaStanje = {
  snimka: StanjePartije | null;
  potvrdaNaredbe?: PotvrdaNaredbePoteza;
  razlog?: string;
};

export type { AktivniSync };
export { syncAckJosVrijedi, syncVecUTijekuZa, odlukaPrimjeneSyncAck };

let aktivniSync: AktivniSync | null = null;

export { dohvatiPomakSataMs, imaUzorakSata };

export function syncUTijekuZa(partijaId: string): boolean {
  return aktivniSync?.partijaId === partijaId;
}

export function dohvatiAktivniSyncZaTestove(): AktivniSync | null {
  return aktivniSync;
}

export function postaviAktivniSyncZaTestove(vrijednost: AktivniSync | null): void {
  aktivniSync = vrijednost;
}

function sadaMono(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function ovajSyncJosVrijedi(partijaId: string, generacijaSynca: number): boolean {
  return syncAckJosVrijedi({
    aktivni: aktivniSync,
    partijaIdSynca: partijaId,
    generacijaSynca,
    trenutnaGeneracijaSata: dohvatiGeneracijuSata(),
  });
}

export async function sinkronizirajPartiju(ulaz: {
  socket: KaladontSocket;
  partijaId: string;
  requestId?: string;
  aktivniTurnToken?: string | null;
  /** #187: lokalni kraj iste partije — NEMA_PARTIJE nije „nedostupna”. */
  lokalniKrajPartijaId?: string | null;
  naSnimku?: (snimka: StanjePartije) => void;
  naPotvrdu?: (potvrda: PotvrdaNaredbePoteza) => void;
  naOcistiNaredbu?: () => void;
}): Promise<{
  ok: boolean;
  odluka: ReturnType<typeof odlukaNakonSyncSnimke> | null;
  odgovor: OdgovorPartijaStanje | null;
}> {
  const generacijaSynca = dohvatiGeneracijuSata();
  // Dedupe samo unutar iste generacije — nakon leave/reset isti ID smije syncati opet.
  if (
    syncVecUTijekuZa({
      aktivni: aktivniSync,
      partijaId: ulaz.partijaId,
      trenutnaGeneracijaSata: generacijaSynca,
    })
  ) {
    return { ok: false, odluka: null, odgovor: null };
  }

  aktivniSync = { partijaId: ulaz.partijaId, generacijaSata: generacijaSynca };
  postaviSpremnostPartije(sljedecaSpremnostPartije({
    trenutna: stanjeVeze.spremnostPartije,
    dogadaj: 'sync_start',
  }));

  const payload = {
    partijaId: ulaz.partijaId,
    ...(ulaz.requestId ? { requestId: ulaz.requestId } : {}),
  };

  // Wall samo za detekciju skoka tijekom mjerenja; pomak ide prema sesijskom sidru.
  const t0Wall = Date.now();
  const t0Mono = sadaMono();
  osigurajSidroSesije({ monotonicMs: t0Mono, wallMs: t0Wall });

  try {
    const odgovor = await new Promise<OdgovorPartijaStanje>((resolve, reject) => {
      ulaz.socket
        .timeout(5_000)
        .emit('partija:stanje', payload, (greska: Error | null, odg?: OdgovorPartijaStanje) => {
          if (greska) {
            reject(greska);
            return;
          }
          resolve(odg ?? { snimka: null, razlog: 'PRAZAN_ACK' });
        });
    });

    const t1Wall = Date.now();
    const t1Mono = sadaMono();
    const josVrijedi = ovajSyncJosVrijedi(ulaz.partijaId, generacijaSynca);
    const odlukaAck = odlukaPrimjeneSyncAck({
      josVrijedi,
      greska: false,
      imaSnimku: Boolean(odgovor.snimka),
      razlog: odgovor.razlog,
      snimkaPartijaId: odgovor.snimka?.partijaId,
      trazeniPartijaId: ulaz.partijaId,
    });

    // Tuđa snimka / zastarjeli ACK — ništa: sat, callbacki, potvrda, spremnost.
    if (odlukaAck.vrsta === 'ignoriraj') {
      return { ok: false, odluka: null, odgovor };
    }

    if (odlukaAck.vrsta === 'prazan') {
      if (!ovajSyncJosVrijedi(ulaz.partijaId, generacijaSynca)) {
        return { ok: false, odluka: null, odgovor };
      }
      if (odlukaAck.spremnost === 'nedostupna') {
        // #187: završeni lokalni rezultat / sesijski zapis ≠ stvarno nedostupna igra.
        if (
          trebaPostavitiPartijuNedostupnu({
            syncPartijaId: ulaz.partijaId,
            lokalniKrajPartijaId: ulaz.lokalniKrajPartijaId,
            poznatoZavrsena: jePartijaPoznatoZavrsena(ulaz.partijaId),
          })
        ) {
          postaviSpremnostPartije('nedostupna');
        }
      } else {
        postaviSpremnostPartije(sljedecaSpremnostPartije({
          trenutna: stanjeVeze.spremnostPartije,
          dogadaj: 'sync_fail',
        }));
      }
      return { ok: false, odluka: null, odgovor };
    }

    const snimka = odgovor.snimka;
    if (!snimka || !ovajSyncJosVrijedi(ulaz.partijaId, generacijaSynca)) {
      return { ok: false, odluka: null, odgovor };
    }

    if (snimka.serverVrijemeIso) {
      const sidro = osigurajSidroSesije();
      const evaluacija = evaluirajRttUzorak({
        serverVrijemeIso: snimka.serverVrijemeIso,
        klijentSlanjeWallMs: t0Wall,
        klijentPrijemWallMs: t1Wall,
        klijentSlanjeMonoMs: t0Mono,
        klijentPrijemMonoMs: t1Mono,
        sidro,
      });
      if (evaluacija.ok) {
        const prihvacen = pokusajPostavitiKvalitetanPomak({
          pomakMs: evaluacija.pomakMs,
          rttMs: evaluacija.rttMs,
          sadaMonotonicMs: t1Mono,
          generacijaSynca,
        });
        if (prihvacen && dijagnostikaAktivna()) {
          zabiljeziKlijentskoOdbrojavanje({
            dogadaj: 'rtt_pomak',
            partijaId: ulaz.partijaId,
            pomakSataMs: dohvatiPomakSataMs(),
            rttMs: evaluacija.rttMs,
          });
        }
      }
    }

    if (!ovajSyncJosVrijedi(ulaz.partijaId, generacijaSynca)) {
      return { ok: false, odluka: null, odgovor };
    }

    ulaz.naSnimku?.(snimka);

    const odluka = odlukaNakonSyncSnimke({
      aktivniRequestId: ulaz.requestId ?? null,
      aktivniTurnToken: ulaz.aktivniTurnToken ?? null,
      snimkaTurnToken: snimka.turnToken,
      potvrdaZaRequestId: Boolean(odgovor.potvrdaNaredbe),
    });

    if (odluka === 'primijeni_potvrdu' && odgovor.potvrdaNaredbe) {
      ulaz.naPotvrdu?.(odgovor.potvrdaNaredbe);
    } else if (odluka === 'prihvati_snimku') {
      ulaz.naOcistiNaredbu?.();
    }

    postaviSpremnostPartije('spremna');
    return { ok: true, odluka, odgovor };
  } catch {
    const odlukaAck = odlukaPrimjeneSyncAck({
      josVrijedi: ovajSyncJosVrijedi(ulaz.partijaId, generacijaSynca),
      greska: true,
      imaSnimku: false,
    });
    if (odlukaAck.vrsta === 'ignoriraj') {
      return { ok: false, odluka: null, odgovor: null };
    }
    postaviSpremnostPartije(sljedecaSpremnostPartije({
      trenutna: stanjeVeze.spremnostPartije,
      dogadaj: 'sync_fail',
    }));
    return { ok: false, odluka: null, odgovor: null };
  } finally {
    if (aktivniSync?.partijaId === ulaz.partijaId && aktivniSync.generacijaSata === generacijaSynca) {
      aktivniSync = null;
    }
  }
}

/** Pasivni emit bez ACK — pomak prema sesijskom sidru; ne pregazi svježi RTT. */
export function biljeziPasivniServerVrijeme(serverVrijemeIso: string): void {
  const sadaMonotonicMs = sadaMono();
  const sidro = osigurajSidroSesije({
    monotonicMs: sadaMonotonicMs,
    wallMs: Date.now(),
  });
  biljeziPasivniPomak({
    serverVrijemeIso,
    sadaMonotonicMs,
    sidro,
  });
}

/** Na reconnect / povratak taba — zatraži svježi RTT bez brisanja trenutnog pomaka. */
export function oznaciSatZaOsvjezavanje(): void {
  obiljeziUzorakZastarjelim();
}
