/**
 * Bilježi je li ulazak na `/partija/[id]` došao povijesnim Backom (#208 D).
 * Cold-open (direktni URL) ≠ popstate.
 */

let ulazPopstatePartijaId: string | null = null;

export function oznaciUlazPartijePopstate(partijaId: string): void {
  ulazPopstatePartijaId = partijaId;
}

export function potrosiUlazPartijePopstate(partijaId: string): boolean {
  if (!partijaId || ulazPopstatePartijaId !== partijaId) return false;
  ulazPopstatePartijaId = null;
  return true;
}

export function jeUlazPartijePopstate(partijaId: string): boolean {
  return Boolean(partijaId) && ulazPopstatePartijaId === partijaId;
}

export function ocistiUlazPartijePopstate(): void {
  ulazPopstatePartijaId = null;
}

/** Samo za testove. */
export function resetirajUlazPartijePopstateZaTestove(): void {
  ulazPopstatePartijaId = null;
}
