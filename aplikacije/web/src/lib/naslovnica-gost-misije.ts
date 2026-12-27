/** Sažetak gostujućih misija za prečac naslovnice iz lokalne pohrane. */

import type { PrikazAktivnihMisija } from './naslovnica-misije.js';
import type { GostMisijePohranaV1 } from './misije-gost-pohrana.js';

export function izracunajAktivneMisijeIzGostPohrane(
  pohrana: GostMisijePohranaV1 | null | undefined,
  igracId: string | null | undefined,
): PrikazAktivnihMisija | null {
  if (!pohrana || !igracId || pohrana.igracId !== igracId) return null;
  let dnevneAktivne = 0;
  let tjedneAktivne = 0;
  for (const unos of Object.values(pohrana.dodjele)) {
    if (unos.dovrsenaLokalno) continue;
    if (unos.vrsta === 'dnevna') dnevneAktivne += 1;
    else if (unos.vrsta === 'tjedna') tjedneAktivne += 1;
  }
  return {
    dnevneAktivne,
    tjedneAktivne,
    ukupnoAktivnih: dnevneAktivne + tjedneAktivne,
  };
}

export function gostImaLokalniTragMisija(
  pohrana: GostMisijePohranaV1 | null | undefined,
  igracId: string | null | undefined,
): boolean {
  if (!pohrana || !igracId || pohrana.igracId !== igracId) return false;
  return Object.keys(pohrana.dodjele).length > 0 || pohrana.obradjeniIzvori.length > 0;
}
