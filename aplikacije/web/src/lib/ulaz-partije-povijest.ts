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

/**
 * Održava marku pri layout navigaciji.
 * - Non-popstate ulazak (cold-open / goto) i napuštanje rute čiste marku.
 * - Same-URL shallow (fokus/rezultati) ne bilježi novi popstate ulazak.
 * - Cross-route dopušteni popstate na partiju → jednokratna marka za sync→naslovnica.
 */
export function azurirajUlazPartijePriNavigaciji(ulaz: {
  tip: string;
  fromPathname: string | null | undefined;
  toPathname: string;
  /** true kad je odlukaPovratka === 'dopusti' za ovaj popstate. */
  dopustiPopstatePartiju: boolean;
  izvuciPartijaId: (pathname: string) => string | null;
}): void {
  const toId = ulaz.izvuciPartijaId(ulaz.toPathname);
  const fromPath = ulaz.fromPathname ?? null;
  const fromId = fromPath ? ulaz.izvuciPartijaId(fromPath) : null;

  if (fromId && fromId !== toId) {
    ocistiUlazPartijePopstate();
  }

  if (ulaz.tip !== 'popstate') {
    if (toId) ocistiUlazPartijePopstate();
    return;
  }

  if (!ulaz.dopustiPopstatePartiju || !toId) return;
  // Same-URL shallow back ne smije ostaviti trajnu marku (kvari kasniji cold-open).
  if (fromPath === ulaz.toPathname) return;
  oznaciUlazPartijePopstate(toId);
}

/** Samo za testove. */
export function resetirajUlazPartijePopstateZaTestove(): void {
  ulazPopstatePartijaId = null;
}
