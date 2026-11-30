/**
 * Eksperiment #203: odgoda automatskog mobilnog fokusa nakon protivnikova poteza.
 *
 * Promjena `MOBILNI_FOKUS_ODGODA_BAZA_MS` (0 / 1000 / 2000) zahtijeva rebuild/redeploy weba.
 * Staging i lokalni development koriste bazu; produkcija ostaje 0 do odluke vlasnika
 * (runtime `okruzenje` / NODE_ENV, ADR-012 — isti digest staging/prod).
 */

export const MOBILNI_FOKUS_ODGODA_BAZA_MS = 2000;

/**
 * Ako je preostalo ≤ konfigurirana odgoda + ova margina, odgodu potpuno preskoči
 * (fokus se ne smije otvoriti tek u trenutku isteka poteza).
 */
export const MOBILNI_FOKUS_ODGODA_MARGINA_ISTEKA_MS = 1000;

export type OdgodaFokusaPotez = {
  partijaId: string;
  turnToken: string;
  dogadajId?: string;
};

export type OdgodaFokusaSat = {
  setTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (id: ReturnType<typeof setTimeout>) => void;
};

export function odgodaMobilnogFokusaMs(okruzenje: string | undefined): number {
  if (okruzenje === 'development' || okruzenje === 'staging') {
    return MOBILNI_FOKUS_ODGODA_BAZA_MS;
  }
  return 0;
}

export function kljucOdgodeFokusa(partijaId: string, turnToken: string): string {
  return `${partijaId}|${turnToken}`;
}

/** True samo uz mobitel, odgodu > 0 i potvrđen prijelaz s protivnikova prihvaćenog poteza. */
export function trebaOdgoditiAutofokusNakonProtivnika(ulaz: {
  mobilni: boolean;
  odgodaMs: number;
  prijelazOdProtivnika: boolean;
}): boolean {
  return ulaz.mobilni && ulaz.odgodaMs > 0 && ulaz.prijelazOdProtivnika;
}

/**
 * Efektivna odgoda uz preostali rok poteza.
 * `preostaloMs == null` = timer isključen / nema limitu → puna konfiguracija.
 * Inače: ako preostalo ≤ konfig + 1000 ms → 0 (preskoči), inače puna konfiguracija.
 */
export function efektivnaOdgodaMs(konfigMs: number, preostaloMs: number | null): number {
  if (konfigMs <= 0) return 0;
  if (preostaloMs == null) return konfigMs;
  if (preostaloMs <= konfigMs + MOBILNI_FOKUS_ODGODA_MARGINA_ISTEKA_MS) return 0;
  return konfigMs;
}

/**
 * Ponovna provjera neposredno prije izvršenja zakazanog fokusa.
 * Ne ponavlja `efektivnaOdgodaMs` (ta je već potrošila 2 s) — samo odbija
 * fokus kad je red nestao, dijalog otvoren ili je rok već na samom isteku.
 */
export function smijeIzvrsitiOdgodeniAutofokus(ulaz: {
  zakazaniKljuc: string;
  partijaId: string | null | undefined;
  turnToken: string | null | undefined;
  rutaPartijaId: string | null | undefined;
  naPotezu: boolean;
  dijalogOtvoren: boolean;
  preostaloMs: number | null;
}): boolean {
  if (!ulaz.naPotezu || ulaz.dijalogOtvoren) return false;
  if (!ulaz.partijaId || !ulaz.turnToken) return false;
  if (ulaz.rutaPartijaId && ulaz.rutaPartijaId !== ulaz.partijaId) return false;
  if (kljucOdgodeFokusa(ulaz.partijaId, ulaz.turnToken) !== ulaz.zakazaniKljuc) return false;
  // Nakon potrošene odgode: još uvijek treba ostati smislena rezerva do isteka.
  if (
    ulaz.preostaloMs != null &&
    ulaz.preostaloMs <= MOBILNI_FOKUS_ODGODA_MARGINA_ISTEKA_MS
  ) {
    return false;
  }
  return true;
}

export function prijelazOdgodePoklapaPotez(
  signal: OdgodaFokusaPotez | null | undefined,
  partijaId: string | null | undefined,
  turnToken: string | null | undefined,
): boolean {
  if (!signal || !partijaId || !turnToken) return false;
  return signal.partijaId === partijaId && signal.turnToken === turnToken;
}

/**
 * Životni ciklus jedne odgode: zakazivanje, ručno preskakanje, otkaz, reconnect bez ponovne pune odgode.
 * Prikladan za unit testove s fake timerima.
 */
export function stvoriUpraviteljOdgodeFokusa(sat: OdgodaFokusaSat = globalThis) {
  let handle: ReturnType<typeof setTimeout> | null = null;
  let zakazaniKljuc: string | null = null;
  /** Potezi za koje je odgoda već potrošena (izvršena, preskočena ili otkazana nakon zakazivanja). */
  const obradeniKljucevi = new Set<string>();

  function otkazi() {
    if (handle == null) return;
    sat.clearTimeout(handle);
    handle = null;
    zakazaniKljuc = null;
  }

  function oznaciObradeno(kljuc: string) {
    obradeniKljucevi.add(kljuc);
  }

  return {
    otkazi,
    jeZakazan(): boolean {
      return handle != null;
    },
    zakazaniKljuc(): string | null {
      return zakazaniKljuc;
    },
    jeObradeno(kljuc: string): boolean {
      return obradeniKljucevi.has(kljuc);
    },
    oznaciObradeno,
    /** Reconnect / nova partija: očisti samo handle; obradene ključeve po partiji briše pozivatelj po potrebi. */
    reset() {
      otkazi();
      obradeniKljucevi.clear();
    },
    /**
     * @returns `odgoda` | `odmah` | `vec_obradeno`
     * `vec_obradeno` = isti potez već potrošen (reconnect/snapshot) — pozivatelj ne smije ponoviti punu odgodu.
     */
    zakazi(ulaz: {
      partijaId: string;
      turnToken: string;
      odgodaMs: number;
      prijelazOdProtivnika: boolean;
      naIzvrsenje: () => void;
    }): 'odgoda' | 'odmah' | 'vec_obradeno' {
      const kljuc = kljucOdgodeFokusa(ulaz.partijaId, ulaz.turnToken);
      otkazi();
      if (!ulaz.prijelazOdProtivnika) {
        // Nije svježi protivnički prijelaz (npr. reconnect/snapshot) — bez pune odgode.
        if (obradeniKljucevi.has(kljuc)) return 'vec_obradeno';
        oznaciObradeno(kljuc);
        return 'odmah';
      }
      if (obradeniKljucevi.has(kljuc)) return 'vec_obradeno';
      if (ulaz.odgodaMs <= 0) {
        oznaciObradeno(kljuc);
        return 'odmah';
      }
      zakazaniKljuc = kljuc;
      handle = sat.setTimeout(() => {
        handle = null;
        const izvrsniKljuc = zakazaniKljuc;
        zakazaniKljuc = null;
        if (izvrsniKljuc) oznaciObradeno(izvrsniKljuc);
        ulaz.naIzvrsenje();
      }, ulaz.odgodaMs);
      return 'odgoda';
    },
    /** Ručno otvaranje fokusa: otkaži timeout i označi potez obrađenim. */
    preskociRucno(partijaId: string, turnToken: string) {
      const kljuc = kljucOdgodeFokusa(partijaId, turnToken);
      otkazi();
      oznaciObradeno(kljuc);
    },
  };
}

export type UpraviteljOdgodeFokusa = ReturnType<typeof stvoriUpraviteljOdgodeFokusa>;
