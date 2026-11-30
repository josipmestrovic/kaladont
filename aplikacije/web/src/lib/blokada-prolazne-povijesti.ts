/**
 * Jednokratna blokada mount side-effecta na `/red` i `/zagrijavanje` (#208).
 * Layout dopušta popstate (bez cancel), pa afterNavigate zamijeni history;
 * kratki mount ne smije joinati red ni pokrenuti trening.
 */

let blokadaProlaznePovijesti = false;

export function oznaciBlokaduProlaznePovijesti(): void {
  blokadaProlaznePovijesti = true;
}

/** Jednokratno potroši blokadu (mount prolazne rute). */
export function potrosiBlokaduProlaznePovijesti(): boolean {
  if (!blokadaProlaznePovijesti) return false;
  blokadaProlaznePovijesti = false;
  return true;
}

export function imaBlokaduProlaznePovijesti(): boolean {
  return blokadaProlaznePovijesti;
}

export function ocistiBlokaduProlaznePovijesti(): void {
  blokadaProlaznePovijesti = false;
}

/** Samo za testove. */
export function resetirajBlokaduProlaznePovijestiZaTestove(): void {
  blokadaProlaznePovijesti = false;
}
