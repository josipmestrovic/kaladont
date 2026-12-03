/**
 * Korelirana sinkronizacija partije (#142 D / #222 C04 FIX).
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

/** Zašto čekamo request-specific sync. */
export type RazlogCekajucegRequestSynca =
  /** Drugi sync još traje — finally smije jednom pokrenuti follow-up. */
  | 'cekaj_zavrsi_sync'
  /** Neuspjeh / isti red bez ACK-a — čeka vanjski recovery (reconnect/visibility/ordinary). */
  | 'cekaj_recovery';

export type CekajuciRequestSync = {
  partijaId: string;
  requestId: string;
  aktivniTurnToken: string;
  generacijaSata: number;
  razlog: RazlogCekajucegRequestSynca;
  naSnimku?: (snimka: StanjePartije) => void;
  naPotvrdu?: (potvrda: PotvrdaNaredbePoteza) => void;
  naOcistiNaredbu?: () => void;
  /** Vrati true ako kontroler još treba ovaj requestId. */
  josTreba?: () => boolean;
};

let aktivniSync: AktivniSync | null = null;
let cekajuciRequestSync: CekajuciRequestSync | null = null;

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

export function dohvatiCekajuciRequestSyncZaTestove(): CekajuciRequestSync | null {
  return cekajuciRequestSync;
}

export function postaviCekajuciRequestSyncZaTestove(vrijednost: CekajuciRequestSync | null): void {
  cekajuciRequestSync = vrijednost;
}

/** Cleanup pendinga pri leave / novoj partiji / terminalu. */
export function ocistiCekajuciRequestSync(filter?: {
  partijaId?: string;
  requestId?: string;
}): void {
  if (!cekajuciRequestSync) return;
  if (filter?.partijaId && cekajuciRequestSync.partijaId !== filter.partijaId) return;
  if (filter?.requestId && cekajuciRequestSync.requestId !== filter.requestId) return;
  cekajuciRequestSync = null;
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

function prijaviCekajuci(ulaz: {
  partijaId: string;
  requestId: string;
  aktivniTurnToken: string;
  generacijaSata: number;
  razlog: RazlogCekajucegRequestSynca;
  naSnimku?: (snimka: StanjePartije) => void;
  naPotvrdu?: (potvrda: PotvrdaNaredbePoteza) => void;
  naOcistiNaredbu?: () => void;
  josTreba?: () => boolean;
}): void {
  // Zamijeni samo za isti partijaId — ne koristi leksikografski UUID.
  // Noviji poziv istog request lifecyclea (isti requestId) osvježava callbacke.
  if (
    cekajuciRequestSync &&
    cekajuciRequestSync.partijaId === ulaz.partijaId &&
    cekajuciRequestSync.requestId !== ulaz.requestId
  ) {
    // Drugi request — zamijeni samo ako stari više nije potreban.
    if (cekajuciRequestSync.josTreba?.() === true) {
      // Stari još treba; zadrži stariji dok se ne razrijesi (jedan slot).
      return;
    }
  }
  cekajuciRequestSync = {
    partijaId: ulaz.partijaId,
    requestId: ulaz.requestId,
    aktivniTurnToken: ulaz.aktivniTurnToken,
    generacijaSata: ulaz.generacijaSata,
    razlog: ulaz.razlog,
    naSnimku: ulaz.naSnimku,
    naPotvrdu: ulaz.naPotvrdu,
    naOcistiNaredbu: ulaz.naOcistiNaredbu,
    josTreba: ulaz.josTreba,
  };
}

/** Valjana potvrda: requestId + partijaId + originalni turnToken naredbe. */
export function jeValjanaPotvrdaZaRequest(ulaz: {
  requestId: string | null | undefined;
  partijaId: string;
  aktivniTurnToken: string | null | undefined;
  potvrda: PotvrdaNaredbePoteza | null | undefined;
}): boolean {
  if (!ulaz.requestId || !ulaz.potvrda || !ulaz.aktivniTurnToken) return false;
  return (
    ulaz.potvrda.requestId === ulaz.requestId &&
    ulaz.potvrda.partijaId === ulaz.partijaId &&
    ulaz.potvrda.turnToken === ulaz.aktivniTurnToken
  );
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
  /** Za pending follow-up: još treba request sync? */
  josTrebaRequest?: () => boolean;
}): Promise<{
  ok: boolean;
  odluka: ReturnType<typeof odlukaNakonSyncSnimke> | null;
  odgovor: OdgovorPartijaStanje | null;
}> {
  const generacijaSynca = dohvatiGeneracijuSata();

  // Običan sync: spoji čekajući request-specific ako postoji za istu partiju.
  let requestId = ulaz.requestId;
  let aktivniTurnToken = ulaz.aktivniTurnToken;
  let naSnimku = ulaz.naSnimku;
  let naPotvrdu = ulaz.naPotvrdu;
  let naOcistiNaredbu = ulaz.naOcistiNaredbu;
  let josTrebaRequest = ulaz.josTrebaRequest;

  if (
    !requestId &&
    cekajuciRequestSync &&
    cekajuciRequestSync.partijaId === ulaz.partijaId &&
    cekajuciRequestSync.generacijaSata === generacijaSynca &&
    cekajuciRequestSync.josTreba?.() !== false
  ) {
    const c = cekajuciRequestSync;
    requestId = c.requestId;
    aktivniTurnToken = c.aktivniTurnToken;
    naSnimku = naSnimku ?? c.naSnimku;
    naPotvrdu = naPotvrdu ?? c.naPotvrdu;
    naOcistiNaredbu = naOcistiNaredbu ?? c.naOcistiNaredbu;
    josTrebaRequest = josTrebaRequest ?? c.josTreba;
  }

  // Dedupe samo unutar iste generacije — nakon leave/reset isti ID smije syncati opet.
  if (
    syncVecUTijekuZa({
      aktivni: aktivniSync,
      partijaId: ulaz.partijaId,
      trenutnaGeneracijaSata: generacijaSynca,
    })
  ) {
    // Request-specific ne smije nestati dok traje običan sync.
    if (requestId && aktivniTurnToken) {
      prijaviCekajuci({
        partijaId: ulaz.partijaId,
        requestId,
        aktivniTurnToken,
        generacijaSata: generacijaSynca,
        razlog: 'cekaj_zavrsi_sync',
        naSnimku,
        naPotvrdu,
        naOcistiNaredbu,
        josTreba: josTrebaRequest,
      });
    }
    return { ok: false, odluka: null, odgovor: null };
  }

  aktivniSync = { partijaId: ulaz.partijaId, generacijaSata: generacijaSynca };
  postaviSpremnostPartije(sljedecaSpremnostPartije({
    trenutna: stanjeVeze.spremnostPartije,
    dogadaj: 'sync_start',
  }));

  const payload = {
    partijaId: ulaz.partijaId,
    ...(requestId ? { requestId } : {}),
  };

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

    if (odlukaAck.vrsta === 'ignoriraj') {
      return { ok: false, odluka: null, odgovor };
    }

    if (odlukaAck.vrsta === 'prazan') {
      if (!ovajSyncJosVrijedi(ulaz.partijaId, generacijaSynca)) {
        return { ok: false, odluka: null, odgovor };
      }
      if (odlukaAck.spremnost === 'nedostupna') {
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
      // Neuspjeh request-specific — recovery slot, bez auto-retryja u finally.
      if (requestId && aktivniTurnToken) {
        prijaviCekajuci({
          partijaId: ulaz.partijaId,
          requestId,
          aktivniTurnToken,
          generacijaSata: generacijaSynca,
          razlog: 'cekaj_recovery',
          naSnimku,
          naPotvrdu,
          naOcistiNaredbu,
          josTreba: josTrebaRequest,
        });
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

    naSnimku?.(snimka);

    const potvrdaZaRequestId = jeValjanaPotvrdaZaRequest({
      requestId,
      partijaId: ulaz.partijaId,
      aktivniTurnToken,
      potvrda: odgovor.potvrdaNaredbe,
    });

    const odluka = odlukaNakonSyncSnimke({
      aktivniRequestId: requestId ?? null,
      aktivniTurnToken: aktivniTurnToken ?? null,
      snimkaTurnToken: snimka.turnToken,
      potvrdaZaRequestId,
    });

    // Potvrda prije ocisti — očuvaj kontekst za evidenciju; turnToken validira ruta.
    if (potvrdaZaRequestId && odgovor.potvrdaNaredbe) {
      naPotvrdu?.(odgovor.potvrdaNaredbe);
    }

    if (odluka === 'prihvati_snimku') {
      // Oslobodi pending blokadu (kontroler arhivira kontekst za zakašnjeli ACK).
      naOcistiNaredbu?.();
      if (
        cekajuciRequestSync &&
        requestId &&
        cekajuciRequestSync.requestId === requestId
      ) {
        cekajuciRequestSync = null;
      }
    } else if (odluka === 'zadrzi_nepoznat') {
      // Uspješan transport snimke ≠ razrješenje naredbe — sačuvaj recovery bez auto-retryja.
      if (requestId && aktivniTurnToken) {
        prijaviCekajuci({
          partijaId: ulaz.partijaId,
          requestId,
          aktivniTurnToken,
          generacijaSata: generacijaSynca,
          razlog: 'cekaj_recovery',
          naSnimku,
          naPotvrdu,
          naOcistiNaredbu,
          josTreba: josTrebaRequest,
        });
      }
    } else if (odluka === 'primijeni_potvrdu') {
      if (
        cekajuciRequestSync &&
        requestId &&
        cekajuciRequestSync.requestId === requestId
      ) {
        cekajuciRequestSync = null;
      }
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
    // Transport fail — recovery slot, bez auto-retryja.
    if (requestId && aktivniTurnToken) {
      prijaviCekajuci({
        partijaId: ulaz.partijaId,
        requestId,
        aktivniTurnToken,
        generacijaSata: generacijaSynca,
        razlog: 'cekaj_recovery',
        naSnimku,
        naPotvrdu,
        naOcistiNaredbu,
        josTreba: josTrebaRequest,
      });
    }
    return { ok: false, odluka: null, odgovor: null };
  } finally {
    if (aktivniSync?.partijaId === ulaz.partijaId && aktivniSync.generacijaSata === generacijaSynca) {
      aktivniSync = null;
    }
    // Follow-up SAMO za čekanje završetka prethodnog synca — ne za recovery.
    const pending = cekajuciRequestSync;
    if (
      pending &&
      pending.razlog === 'cekaj_zavrsi_sync' &&
      pending.partijaId === ulaz.partijaId &&
      pending.generacijaSata === dohvatiGeneracijuSata() &&
      pending.josTreba?.() !== false &&
      !syncUTijekuZa(ulaz.partijaId)
    ) {
      const zahtjev = pending;
      cekajuciRequestSync = null;
      void sinkronizirajPartiju({
        socket: ulaz.socket,
        partijaId: zahtjev.partijaId,
        requestId: zahtjev.requestId,
        aktivniTurnToken: zahtjev.aktivniTurnToken,
        lokalniKrajPartijaId: ulaz.lokalniKrajPartijaId,
        naSnimku: zahtjev.naSnimku,
        naPotvrdu: zahtjev.naPotvrdu,
        naOcistiNaredbu: zahtjev.naOcistiNaredbu,
        josTrebaRequest: zahtjev.josTreba,
      });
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
