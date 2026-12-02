/** Spremnost partije odvojena od socket connect (#142 D). */

import { evaluirajRttUzorak } from './klijentski-sat.js';

export type SpremnostPartije = 'sinkronizacija' | 'spremna' | 'nedostupna';

export function sljedecaSpremnostPartije(ulaz: {
  trenutna: SpremnostPartije;
  dogadaj: 'sync_start' | 'sync_ok' | 'sync_fail' | 'partija_nestala' | 'nova_partija';
}): SpremnostPartije {
  switch (ulaz.dogadaj) {
    case 'sync_start':
      return 'sinkronizacija';
    case 'sync_ok':
      return 'spremna';
    case 'sync_fail':
      return ulaz.trenutna === 'spremna' ? 'spremna' : 'nedostupna';
    case 'partija_nestala':
      return 'nedostupna';
    case 'nova_partija':
      return 'sinkronizacija';
    default:
      return ulaz.trenutna;
  }
}

/**
 * D01–D03: što napraviti s nerazriješenom naredbom nakon snimke.
 * - isti red + ishod iz cachea → primijeni potvrdu
 * - isti red, nema ishoda → ostavi nepoznat / čekaj (uspješan sync ≠ razrješenje naredbe)
 * - nedostaje snimka.turnToken → nije dokaz novog poteza; zadrži nepoznat
 * - drugi poznati red → prihvati snimku (oslobodi blokadu; kontekst za ACK ostaje u kontroleru)
 */
export function odlukaNakonSyncSnimke(ulaz: {
  aktivniRequestId: string | null;
  aktivniTurnToken: string | null;
  snimkaTurnToken: string | null | undefined;
  potvrdaZaRequestId: boolean;
}): 'primijeni_potvrdu' | 'zadrzi_nepoznat' | 'prihvati_snimku' {
  if (!ulaz.aktivniRequestId) return 'prihvati_snimku';
  const snimkaToken = ulaz.snimkaTurnToken?.trim() || null;
  if (!snimkaToken) return 'zadrzi_nepoznat';
  const aktivniToken = ulaz.aktivniTurnToken?.trim() || null;
  const istiRed = Boolean(aktivniToken && aktivniToken === snimkaToken);
  if (istiRed && ulaz.potvrdaZaRequestId) return 'primijeni_potvrdu';
  if (istiRed) return 'zadrzi_nepoznat';
  return 'prihvati_snimku';
}

/**
 * Procjena pomaka serverova sata (ms): serverNow ≈ clientNow + pomak.
 * Za validirani RTT koristi evaluirajRttUzorak (monotonic + wall usklađenost).
 * Ovaj tanki omotač zadržava stari potpis za jednostavne pozive/testove.
 */
export function pomakSataIzRtt(ulaz: {
  serverVrijemeIso: string;
  klijentSlanjeMs: number;
  klijentPrijemMs: number;
  klijentSlanjeMonoMs?: number;
  klijentPrijemMonoMs?: number;
}): number {
  const mono0 = ulaz.klijentSlanjeMonoMs ?? ulaz.klijentSlanjeMs;
  const mono1 = ulaz.klijentPrijemMonoMs ?? ulaz.klijentPrijemMs;
  const ishod = evaluirajRttUzorak({
    serverVrijemeIso: ulaz.serverVrijemeIso,
    klijentSlanjeWallMs: ulaz.klijentSlanjeMs,
    klijentPrijemWallMs: ulaz.klijentPrijemMs,
    klijentSlanjeMonoMs: mono0,
    klijentPrijemMonoMs: mono1,
  });
  return ishod.ok ? ishod.pomakMs : 0;
}
