/**
 * Lifecycle mobilnog popupa odbijene riječi (#222 C04).
 * Jedan slot, apsolutni expiresAt, bez backloga.
 */

export const TRAJANJE_MOBILNE_GRESKE_MS = 4_000;

export interface MobilnaGreskaPotezaStanje {
  requestId: string;
  partijaId: string;
  turnToken: string;
  kod: string;
  tekst: string;
  startedAt: number;
  expiresAt: number;
}

export function odlukaPrikazaMobilneGreske(ulaz: {
  trenutna: MobilnaGreskaPotezaStanje | null;
  nova: Omit<MobilnaGreskaPotezaStanje, 'startedAt' | 'expiresAt'> | null;
  sadaMs: number;
}): { stanje: MobilnaGreskaPotezaStanje | null; resetTimer: boolean } {
  if (!ulaz.nova) {
    return { stanje: ulaz.trenutna, resetTimer: false };
  }

  // Duplikat istog ACK / requestId — ne resetiraj trajanje.
  if (ulaz.trenutna && ulaz.trenutna.requestId === ulaz.nova.requestId) {
    return { stanje: ulaz.trenutna, resetTimer: false };
  }

  const startedAt = ulaz.sadaMs;
  return {
    stanje: {
      ...ulaz.nova,
      startedAt,
      expiresAt: startedAt + TRAJANJE_MOBILNE_GRESKE_MS,
    },
    resetTimer: true,
  };
}

/** Nakon povratka iz pozadine — sakrij ako je isteklo; inače zadrži. */
export function odlukaNakonPovratkaAplikacije(ulaz: {
  trenutna: MobilnaGreskaPotezaStanje | null;
  sadaMs: number;
}): MobilnaGreskaPotezaStanje | null {
  if (!ulaz.trenutna) return null;
  if (ulaz.sadaMs >= ulaz.trenutna.expiresAt) return null;
  return ulaz.trenutna;
}

export function preostaloMs(ulaz: {
  expiresAt: number;
  sadaMs: number;
}): number {
  return Math.max(0, ulaz.expiresAt - ulaz.sadaMs);
}

export function smijeUklonitiTimeoutom(ulaz: {
  trenutna: MobilnaGreskaPotezaStanje | null;
  timeoutRequestId: string;
}): boolean {
  if (!ulaz.trenutna) return false;
  return ulaz.trenutna.requestId === ulaz.timeoutRequestId;
}
