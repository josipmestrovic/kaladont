/**
 * Eksperiment #203: odgoda automatskog mobilnog fokusa nakon protivnikova poteza.
 *
 * Promjena `MOBILNI_FOKUS_ODGODA_BAZA_MS` (0 / 1000 / 2000) zahtijeva rebuild/redeploy weba.
 * Staging i lokalni development koriste bazu; produkcija ostaje 0 do odluke vlasnika
 * (runtime `okruzenje` / NODE_ENV, ADR-012 — isti digest staging/prod).
 */

export const MOBILNI_FOKUS_ODGODA_BAZA_MS = 2000;

/** Prag ispod kojeg se odgoda potpuno preskače jer je rok poteza skoro istekao. */
export const MOBILNI_FOKUS_ODGODA_MIN_PREOSTALO_MS = 500;

export function odgodaMobilnogFokusaMs(okruzenje: string | undefined): number {
  if (okruzenje === 'development' || okruzenje === 'staging') {
    return MOBILNI_FOKUS_ODGODA_BAZA_MS;
  }
  return 0;
}

/** Odgoda samo na mobitelu, uz konfiguraciju > 0 i nakon stvarne protivničke riječi. */
export function trebaOdgoditiAutofokusNakonProtivnika(ulaz: {
  mobilni: boolean;
  odgodaMs: number;
  zadnjaRijecVrsta: string | null | undefined;
}): boolean {
  return ulaz.mobilni && ulaz.odgodaMs > 0 && ulaz.zadnjaRijecVrsta === 'rijec';
}

/**
 * Efektivna odgoda uz preostali rok poteza.
 * `preostaloMs == null` = timer isključen / nema limitu → puna konfiguracija.
 */
export function efektivnaOdgodaMs(konfigMs: number, preostaloMs: number | null): number {
  if (konfigMs <= 0) return 0;
  if (preostaloMs == null) return konfigMs;
  if (preostaloMs <= MOBILNI_FOKUS_ODGODA_MIN_PREOSTALO_MS) return 0;
  return Math.min(konfigMs, preostaloMs);
}
