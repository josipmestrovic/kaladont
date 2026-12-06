export type ZvukReda = 'tvoj-red' | 'promjena-reda';

export interface UlazZvukaReda {
  partijaId: string | null;
  turnToken: string | null;
  mojIgracId: string | null;
  /** Tko je stvarno na potezu. Null dok potez nije predan. */
  naPotezuId: string | null;
  prijelazBezPoteza: boolean;
  /** Isti par partija + token je već odsviran (snapshot, reconnect, ponovljeni događaj). */
  vecOdsvirano: boolean;
  /** Vlastita potvrda riječi ne smije uz to pustiti promjenu reda. */
  samoTvojRed: boolean;
}

export function kljucZvukaReda(partijaId: string, turnToken: string): string {
  return `${partijaId}\u0000${turnToken}`;
}

/**
 * Jedan zvuk po stvarnom potezu. Prvi potez partije je uključen.
 * Odbijenica, prijelaz bez poteza i tuđi red ne daju tvoj-red.
 */
export function odlukaZvukaReda(ulaz: UlazZvukaReda): ZvukReda | null {
  if (!ulaz.partijaId || !ulaz.turnToken) return null;
  if (ulaz.prijelazBezPoteza || ulaz.vecOdsvirano) return null;
  if (!ulaz.naPotezuId) return null;
  if (ulaz.naPotezuId === ulaz.mojIgracId) return 'tvoj-red';
  if (ulaz.samoTvojRed) return null;
  return 'promjena-reda';
}
