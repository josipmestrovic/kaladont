/**
 * Client Ready za Trening/Izazov (#177 Commit 5).
 * Minimalni uvjeti spremnosti UI-a prije `partija:spreman`.
 * Bez čekanja konfeta, analitike, slika ili potpunog audio preloada.
 */

/** Idempotentni retry dok server još nije otključao / još nije objavio rok. */
export const SPREMAN_RETRY_MS = 400;

export type UlazSpremnostiPocetka = {
  rutaPartijaId: string;
  stanjePartijaId: string | null;
  kontekst: 'javna' | 'privatna' | 'trening' | 'izazov' | 'tutorial' | null;
  /** `priprema` ili null-rok na rundi 0. */
  fazaPocetka: 'priprema' | 'odbrojavanje' | null | undefined;
  runda: number;
  pocetakPartijeIso: string | null;
  istekIzboraIso: string | null;
  /** Waiting shell / početni overlay montiran. */
  overlayMontiran: boolean;
};

/** Trajno blokira retry nakon što je odbrojavanje potvrđeno lokalno. */
let potvrdjenoOdbrojavanjeZaPartijuId: string | null = null;
/** Zadnji emit — cooldown za idempotentni retry. */
let zadnjiEmitPartijaId: string | null = null;
let zadnjiEmitMs = 0;

export function resetirajPripremuPocetkaZaTestove(): void {
  potvrdjenoOdbrojavanjeZaPartijuId = null;
  zadnjiEmitPartijaId = null;
  zadnjiEmitMs = 0;
}

/** Omogući ponovni `partija:spreman` nakon remounta / reconnecta tijekom pripreme. */
export function oslobodiPripremuPocetka(partijaId?: string): void {
  if (!partijaId || potvrdjenoOdbrojavanjeZaPartijuId === partijaId) {
    potvrdjenoOdbrojavanjeZaPartijuId = null;
  }
  if (!partijaId || zadnjiEmitPartijaId === partijaId) {
    zadnjiEmitPartijaId = null;
    zadnjiEmitMs = 0;
  }
}

export function vecPoslanSpremanZa(partijaId: string, sadaMs = Date.now()): boolean {
  return potvrdjenoOdbrojavanjeZaPartijuId === partijaId
    || (zadnjiEmitPartijaId === partijaId && sadaMs - zadnjiEmitMs < SPREMAN_RETRY_MS);
}

/** Bilježi emit (cooldown); ne blokira trajno dok nema odbrojavanja. */
export function oznaciSpremanPoslan(partijaId: string, sadaMs = Date.now()): void {
  zadnjiEmitPartijaId = partijaId;
  zadnjiEmitMs = sadaMs;
}

/** Nakon objave roka — prestani s retryjem. */
export function potvrdiOdbrojavanjePocetka(partijaId: string): void {
  potvrdjenoOdbrojavanjeZaPartijuId = partijaId;
}

/**
 * True kad stol čeka Client Ready (nema još autoritativnog roka odbrojavanja).
 */
export function cekaClientReady(ulaz: UlazSpremnostiPocetka): boolean {
  if (ulaz.kontekst !== 'trening' && ulaz.kontekst !== 'izazov' && ulaz.kontekst !== 'tutorial') return false;
  if (ulaz.runda !== 0) return false;
  if (ulaz.fazaPocetka === 'odbrojavanje') return false;
  if (ulaz.pocetakPartijeIso || ulaz.istekIzboraIso) return false;
  if (ulaz.fazaPocetka === 'priprema') return true;
  // Snimka reconnecta bez eksplicitne faze, ali bez roka.
  return Boolean(ulaz.stanjePartijaId);
}

export function smijePoslatiPartijaSpreman(ulaz: UlazSpremnostiPocetka, sadaMs = Date.now()): boolean {
  if (!ulaz.rutaPartijaId) return false;
  if (ulaz.stanjePartijaId !== ulaz.rutaPartijaId) return false;
  if (!cekaClientReady(ulaz)) return false;
  if (!ulaz.overlayMontiran) return false;
  if (potvrdjenoOdbrojavanjeZaPartijuId === ulaz.rutaPartijaId) return false;
  if (zadnjiEmitPartijaId === ulaz.rutaPartijaId && sadaMs - zadnjiEmitMs < SPREMAN_RETRY_MS) {
    return false;
  }
  return true;
}
