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

export type SyncAckIshod =
  | { vrsta: 'ignoriraj' }
  | { vrsta: 'uspjeh'; snimkaOk: true }
  | { vrsta: 'prazan'; spremnost: 'nedostupna' | 'sync_fail' }
  | { vrsta: 'greska'; spremnost: 'sync_fail' };

/**
 * Odluka nakon awaita: što smije utjecati na novu partiju.
 * `josVrijedi` mora biti izračunat prije poziva (generacija + partijaId).
 */
export function odlukaPrimjeneSyncAck(ulaz: {
  josVrijedi: boolean;
  greska: boolean;
  imaSnimku: boolean;
  razlog?: string;
}): SyncAckIshod {
  if (!ulaz.josVrijedi) return { vrsta: 'ignoriraj' };
  if (ulaz.greska) return { vrsta: 'greska', spremnost: 'sync_fail' };
  if (!ulaz.imaSnimku) {
    return {
      vrsta: 'prazan',
      spremnost: ulaz.razlog === 'NEMA_PARTIJE' ? 'nedostupna' : 'sync_fail',
    };
  }
  return { vrsta: 'uspjeh', snimkaOk: true };
}
