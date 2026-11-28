/**
 * Zajednički klijentski sat (#177 Commit 3).
 * Monotonic elapsed + wall anchor + RTT/pasivni pomak → procijenjeno serversko „sada”.
 * Ne stvara paralelni autoritet: server i dalje objavljuje apsolutne ISO rokove.
 */

/** Nakon ovog monotonic elapseda kvalitetni uzorak smatra se zastarjelim za pasivni refresh. */
export const TTL_UZORKA_SATA_MS = 30_000;

/** Max |Δpomak| po jednom pasivnom updateu (sprječava jitter). */
export const MAX_PASIVNI_SKOK_POMAKA_MS = 250;

export type KvalitetaUzorakaSata = 'nema' | 'pasivni' | 'rtt';

export type SidroSata = {
  bazaMonotonicMs: number;
  bazaWallMs: number;
};

/** Hvata monotonic + wall u istom trenutku (otporno na skok sistemskog sata). */
export function uhvatiSidroSata(sada: {
  monotonicMs: number;
  wallMs: number;
}): SidroSata {
  return { bazaMonotonicMs: sada.monotonicMs, bazaWallMs: sada.wallMs };
}

export function procijenjenoServerSadaMs(ulaz: {
  sadaMonotonicMs: number;
  bazaMonotonicMs: number;
  bazaWallMs: number;
  pomakSataMs: number;
}): number {
  const proteklo = ulaz.sadaMonotonicMs - ulaz.bazaMonotonicMs;
  const sadaWall = ulaz.bazaWallMs + proteklo;
  return sadaWall + ulaz.pomakSataMs;
}

/** Preostalo ms do apsolutnog ISO roka; 0 ne znači eliminaciju / kraj faze. */
export function preostaloDoIso(ulaz: {
  istekIso: string;
  pomakSataMs: number;
  sadaMonotonicMs: number;
  bazaMonotonicMs: number;
  bazaWallMs: number;
}): number {
  const istek = Date.parse(ulaz.istekIso);
  if (!Number.isFinite(istek)) return 0;
  const serverSada = procijenjenoServerSadaMs(ulaz);
  return Math.max(0, istek - serverSada);
}

/**
 * Prijelazna sekunda: ceil, clamp 1…maxSek, null kad rok istekao.
 * Bez lažnog 0.
 */
export function sekundaPrijelaza(preostaloMs: number, maxSek: number): number | null {
  if (!(preostaloMs > 0) || maxSek < 1) return null;
  return Math.min(maxSek, Math.max(1, Math.ceil(preostaloMs / 1000)));
}

/**
 * Unutar iste faze/deadlinea prikazana sekunda smije samo pasti ili ostati
 * (sprječava „replay” 2→3 nakon korekcije pomaka).
 */
export function uskladiPrikazanuSekundu(ulaz: {
  izracunata: number | null;
  prikazana: number | null;
}): number | null {
  if (ulaz.izracunata == null) return null;
  if (ulaz.prikazana == null) return ulaz.izracunata;
  return Math.min(ulaz.prikazana, ulaz.izracunata);
}

// --- Store pomaka (jedan po klijentskoj sesiji / partiji) ---

let pomakSataMs = 0;
let kvaliteta: KvalitetaUzorakaSata = 'nema';
let uzorakMonotonicMs = 0;
let uzorakZastarjel = false;

export function dohvatiPomakSataMs(): number {
  return pomakSataMs;
}

/** True kad postoji bilo kakav (RTT ili pasivni) uzorak. */
export function imaUzorakSata(): boolean {
  return kvaliteta !== 'nema';
}

export function kvalitetaUzoraka(): KvalitetaUzorakaSata {
  return kvaliteta;
}

export function uzorakJeZastarjeo(sadaMonotonicMs: number): boolean {
  if (kvaliteta === 'nema') return true;
  if (uzorakZastarjel) return true;
  if (kvaliteta === 'rtt' && sadaMonotonicMs - uzorakMonotonicMs > TTL_UZORKA_SATA_MS) {
    return true;
  }
  return false;
}

export function obiljeziUzorakZastarjelim(): void {
  if (kvaliteta !== 'nema') uzorakZastarjel = true;
}

/** RTT ACK — uvijek ima prednost. */
export function postaviKvalitetanPomak(pomakMs: number, sadaMonotonicMs: number): void {
  if (!Number.isFinite(pomakMs)) return;
  pomakSataMs = pomakMs;
  kvaliteta = 'rtt';
  uzorakMonotonicMs = sadaMonotonicMs;
  uzorakZastarjel = false;
}

/**
 * Pasivni serverVrijemeIso (jednosmjerno).
 * Smije postaviti/osvježiti samo ako nema RTT ili je RTT zastario; skok ograničen.
 */
export function biljeziPasivniPomak(ulaz: {
  serverVrijemeIso: string;
  sadaWallMs: number;
  sadaMonotonicMs: number;
}): void {
  const serverMs = Date.parse(ulaz.serverVrijemeIso);
  if (!Number.isFinite(serverMs)) return;

  const predlozeni = serverMs - ulaz.sadaWallMs;
  if (!Number.isFinite(predlozeni)) return;

  const smijeOsvjeziti =
    kvaliteta === 'nema' ||
    kvaliteta === 'pasivni' ||
    uzorakJeZastarjeo(ulaz.sadaMonotonicMs);

  if (!smijeOsvjeziti) return;

  if (kvaliteta === 'nema') {
    pomakSataMs = predlozeni;
  } else {
    const delta = predlozeni - pomakSataMs;
    const ograniceni =
      Math.sign(delta) * Math.min(Math.abs(delta), MAX_PASIVNI_SKOK_POMAKA_MS);
    pomakSataMs += ograniceni;
  }
  kvaliteta = 'pasivni';
  uzorakMonotonicMs = ulaz.sadaMonotonicMs;
  uzorakZastarjel = false;
}

/** Na napuštanje partije / novi partija:pocetak. */
export function resetirajSatPartije(): void {
  pomakSataMs = 0;
  kvaliteta = 'nema';
  uzorakMonotonicMs = 0;
  uzorakZastarjel = false;
}

export function resetirajKlijentskiSatZaTestove(): void {
  resetirajSatPartije();
}
