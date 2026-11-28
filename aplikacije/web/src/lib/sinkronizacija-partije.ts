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
  pokusajPostavitiKvalitetanPomak,
} from './klijentski-sat.js';
import {
  odlukaNakonSyncSnimke,
  sljedecaSpremnostPartije,
} from './spremnost-partije.js';
import { postaviSpremnostPartije, stanjeVeze } from './stanje-veze.svelte.js';

export type OdgovorPartijaStanje = {
  snimka: StanjePartije | null;
  potvrdaNaredbe?: PotvrdaNaredbePoteza;
  razlog?: string;
};

type AktivniSync = {
  partijaId: string;
  generacijaSata: number;
};

let aktivniSync: AktivniSync | null = null;

export { dohvatiPomakSataMs, imaUzorakSata };

export function syncUTijekuZa(partijaId: string): boolean {
  return aktivniSync?.partijaId === partijaId;
}

function sadaMono(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export async function sinkronizirajPartiju(ulaz: {
  socket: KaladontSocket;
  partijaId: string;
  requestId?: string;
  aktivniTurnToken?: string | null;
  naSnimku?: (snimka: StanjePartije) => void;
  naPotvrdu?: (potvrda: PotvrdaNaredbePoteza) => void;
  naOcistiNaredbu?: () => void;
}): Promise<{
  ok: boolean;
  odluka: ReturnType<typeof odlukaNakonSyncSnimke> | null;
  odgovor: OdgovorPartijaStanje | null;
}> {
  if (aktivniSync?.partijaId === ulaz.partijaId) {
    return { ok: false, odluka: null, odgovor: null };
  }

  const generacijaSynca = dohvatiGeneracijuSata();
  aktivniSync = { partijaId: ulaz.partijaId, generacijaSata: generacijaSynca };
  postaviSpremnostPartije(sljedecaSpremnostPartije({
    trenutna: stanjeVeze.spremnostPartije,
    dogadaj: 'sync_start',
  }));

  const payload = {
    partijaId: ulaz.partijaId,
    ...(ulaz.requestId ? { requestId: ulaz.requestId } : {}),
  };

  const t0Wall = Date.now();
  const t0Mono = sadaMono();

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

    // Zakašnjeli ACK nakon leave / nove partije — ne diraj sat.
    const syncJosVrijedi =
      aktivniSync?.partijaId === ulaz.partijaId &&
      aktivniSync.generacijaSata === generacijaSynca &&
      dohvatiGeneracijuSata() === generacijaSynca;

    const snimka = odgovor.snimka;
    if (syncJosVrijedi && snimka?.serverVrijemeIso) {
      // Odbaci ACK koji pripada drugoj partiji (nepovezan uzorak).
      if (snimka.partijaId && snimka.partijaId !== ulaz.partijaId) {
        // ne primjenjuj pomak
      } else {
        const evaluacija = evaluirajRttUzorak({
          serverVrijemeIso: snimka.serverVrijemeIso,
          klijentSlanjeWallMs: t0Wall,
          klijentPrijemWallMs: t1Wall,
          klijentSlanjeMonoMs: t0Mono,
          klijentPrijemMonoMs: t1Mono,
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
    }

    if (!snimka) {
      if (odgovor.razlog === 'NEMA_PARTIJE') {
        postaviSpremnostPartije('nedostupna');
      } else {
        postaviSpremnostPartije(sljedecaSpremnostPartije({
          trenutna: stanjeVeze.spremnostPartije,
          dogadaj: 'sync_fail',
        }));
      }
      return { ok: false, odluka: null, odgovor };
    }

    if (!syncJosVrijedi) {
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

/** Pasivni emit bez ACK — ne pregazi svježi RTT; TTL dopušta blagi refresh. */
export function biljeziPasivniServerVrijeme(serverVrijemeIso: string): void {
  const sadaWallMs = Date.now();
  const sadaMonotonicMs = sadaMono();
  biljeziPasivniPomak({ serverVrijemeIso, sadaWallMs, sadaMonotonicMs });
}

/** Na reconnect / povratak taba — zatraži svježi RTT bez brisanja trenutnog pomaka. */
export function oznaciSatZaOsvjezavanje(): void {
  obiljeziUzorakZastarjelim();
}
