/**
 * Čista logika valjanosti / primjene ACK-a sinkronizacije partije (#177).
 * Bez Svelte storea — pogodno za determinističke testove.
 */

export type AktivniSync = {
  partijaId: string;
  generacijaSata: number;
};

/**
 * Zakašnjeli ACK (stara partija / stara generacija) ne smije dirati sat,
 * callbacke niti globalnu spremnost.
 */
export function syncAckJosVrijedi(ulaz: {
  aktivni: AktivniSync | null;
  partijaIdSynca: string;
  generacijaSynca: number;
  trenutnaGeneracijaSata: number;
}): boolean {
  return (
    ulaz.aktivni?.partijaId === ulaz.partijaIdSynca &&
    ulaz.aktivni.generacijaSata === ulaz.generacijaSynca &&
    ulaz.trenutnaGeneracijaSata === ulaz.generacijaSynca
  );
}

/**
 * True samo ako već teče sync za isti partijaId u istoj generaciji sata.
 * Nakon leave/nove generacije isti ID smije ponovno ući u sync.
 */
export function syncVecUTijekuZa(ulaz: {
  aktivni: AktivniSync | null;
  partijaId: string;
  trenutnaGeneracijaSata: number;
}): boolean {
  return (
    ulaz.aktivni?.partijaId === ulaz.partijaId &&
    ulaz.aktivni.generacijaSata === ulaz.trenutnaGeneracijaSata
  );
}

export type SyncAckIshod =
  | { vrsta: 'ignoriraj'; razlog?: 'zastarjelo' | 'tudja_snimka' }
  | { vrsta: 'uspjeh'; snimkaOk: true }
  | { vrsta: 'prazan'; spremnost: 'nedostupna' | 'sync_fail' }
  | { vrsta: 'greska'; spremnost: 'sync_fail' };

/**
 * Odluka nakon awaita: što smije utjecati na novu partiju.
 * Snimka druge partije → odbaci cijeli odgovor (sat, callbacki, potvrda, spremnost).
 */
export function odlukaPrimjeneSyncAck(ulaz: {
  josVrijedi: boolean;
  greska: boolean;
  imaSnimku: boolean;
  razlog?: string;
  /** partijaId iz snimke; null/undefined = nema / nepoznato. */
  snimkaPartijaId?: string | null;
  /** Traženi partijaId ovog synca. */
  trazeniPartijaId?: string;
}): SyncAckIshod {
  if (!ulaz.josVrijedi) return { vrsta: 'ignoriraj', razlog: 'zastarjelo' };
  if (ulaz.greska) return { vrsta: 'greska', spremnost: 'sync_fail' };
  if (!ulaz.imaSnimku) {
    return {
      vrsta: 'prazan',
      spremnost: ulaz.razlog === 'NEMA_PARTIJE' ? 'nedostupna' : 'sync_fail',
    };
  }
  if (
    ulaz.trazeniPartijaId &&
    ulaz.snimkaPartijaId &&
    ulaz.snimkaPartijaId !== ulaz.trazeniPartijaId
  ) {
    return { vrsta: 'ignoriraj', razlog: 'tudja_snimka' };
  }
  return { vrsta: 'uspjeh', snimkaOk: true };
}
