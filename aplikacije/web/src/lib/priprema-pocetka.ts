/**
 * Client Ready za Trening/Izazov (#177 Commit 5).
 * Minimalni uvjeti spremnosti UI-a prije `partija:spreman`.
 * Bez čekanja konfeta, analitike, slika ili potpunog audio preloada.
 */

export type UlazSpremnostiPocetka = {
  rutaPartijaId: string;
  stanjePartijaId: string | null;
  kontekst: 'javna' | 'privatna' | 'trening' | 'izazov' | null;
  /** `priprema` ili null-rok na rundi 0. */
  fazaPocetka: 'priprema' | 'odbrojavanje' | null | undefined;
  runda: number;
  pocetakPartijeIso: string | null;
  istekIzboraIso: string | null;
  /** Waiting shell / početni overlay montiran. */
  overlayMontiran: boolean;
};

/** Jednom po partiji u ovoj sesiji stranice. */
let poslanoZaPartijuId: string | null = null;

export function resetirajPripremuPocetkaZaTestove(): void {
  poslanoZaPartijuId = null;
}

/** Omogući ponovni `partija:spreman` nakon remounta / reconnecta tijekom pripreme. */
export function oslobodiPripremuPocetka(partijaId?: string): void {
  if (!partijaId || poslanoZaPartijuId === partijaId) {
    poslanoZaPartijuId = null;
  }
}

export function vecPoslanSpremanZa(partijaId: string): boolean {
  return poslanoZaPartijuId === partijaId;
}

export function oznaciSpremanPoslan(partijaId: string): void {
  poslanoZaPartijuId = partijaId;
}

/**
 * True kad stol čeka Client Ready (nema još autoritativnog roka odbrojavanja).
 */
export function cekaClientReady(ulaz: UlazSpremnostiPocetka): boolean {
  if (ulaz.kontekst !== 'trening' && ulaz.kontekst !== 'izazov') return false;
  if (ulaz.runda !== 0) return false;
  if (ulaz.fazaPocetka === 'odbrojavanje') return false;
  if (ulaz.pocetakPartijeIso || ulaz.istekIzboraIso) return false;
  if (ulaz.fazaPocetka === 'priprema') return true;
  // Snimka reconnecta bez eksplicitne faze, ali bez roka.
  return Boolean(ulaz.stanjePartijaId);
}

export function smijePoslatiPartijaSpreman(ulaz: UlazSpremnostiPocetka): boolean {
  if (!ulaz.rutaPartijaId) return false;
  if (ulaz.stanjePartijaId !== ulaz.rutaPartijaId) return false;
  if (!cekaClientReady(ulaz)) return false;
  if (!ulaz.overlayMontiran) return false;
  if (poslanoZaPartijuId === ulaz.rutaPartijaId) return false;
  return true;
}
