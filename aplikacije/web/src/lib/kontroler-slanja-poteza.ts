/**
 * Jedan životni ciklus slanja poteza (#142 A / #222 C04).
 * Timeout je rok komunikacije, ne dokaz da potez nije obrađen.
 */

export type StatusSlanja =
  | 'mirovanje'
  | 'slanje'
  | 'prihvacen'
  | 'odbijen'
  | 'nepoznat_ishod'
  | 'sinkronizacija';

export type VrstaNaredbePoteza = 'rijec' | 'ne-znam';

export type PutanjaNaredbePoteza = 'mobilni' | 'desktop';

export interface AktivniZahtjevPoteza {
  partijaId: string;
  requestId: string;
  /** Originalni token u trenutku slanja — ne miješati s PrihvacenPotez.turnToken. */
  turnToken: string;
  vrsta: VrstaNaredbePoteza;
  /** Normalizirana poslana riječ; samo za vrsta=rijec. */
  rijec?: string;
  putanja: PutanjaNaredbePoteza;
  /** Lokalni sudionik u trenutku slanja. */
  igracId: string;
  /** Monotona revizija drafta snimljena pri slanju (0 za ne-znam). */
  draftRev: number;
  status: Exclude<StatusSlanja, 'mirovanje'>;
}

export interface PokreniZahtjevUlaz {
  partijaId: string;
  turnToken: string;
  vrsta: VrstaNaredbePoteza;
  putanja: PutanjaNaredbePoteza;
  igracId: string;
  rijec?: string;
  draftRev?: number;
  requestId?: string;
}

export const TRAJANJE_CEKANJA_POTVRDE_MS = 5_000;

export const PORUKA_NEPOZNAT_ISHOD = 'Provjeravamo stanje poteza…';
export const PORUKA_SINKRONIZACIJA = 'Provjeravamo stanje poteza…';

type TimeoutApi = {
  postavi: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  ponisti: (id: ReturnType<typeof setTimeout>) => void;
};

const zadaniTimeout: TimeoutApi = {
  postavi: (fn, ms) => setTimeout(fn, ms),
  ponisti: (id) => clearTimeout(id),
};

export function noviRequestIdPoteza(): string {
  return crypto.randomUUID();
}

/** ACK korelacija — samo polja iz PotvrdaNaredbePoteza. */
export function ackPripadaZahtjevu(
  potvrda: { partijaId: string; requestId: string; turnToken: string },
  zahtjev: Pick<AktivniZahtjevPoteza, 'partijaId' | 'requestId' | 'turnToken'>,
): boolean {
  return (
    potvrda.requestId === zahtjev.requestId &&
    potvrda.partijaId === zahtjev.partijaId &&
    potvrda.turnToken === zahtjev.turnToken
  );
}

export function stvoriKontrolerSlanjaPoteza(opcije?: {
  timeoutApi?: TimeoutApi;
  trajanjeCekanjaMs?: number;
  naPromjenu?: (zahtjev: AktivniZahtjevPoteza | null) => void;
}) {
  const timeoutApi = opcije?.timeoutApi ?? zadaniTimeout;
  const trajanjeCekanjaMs = opcije?.trajanjeCekanjaMs ?? TRAJANJE_CEKANJA_POTVRDE_MS;
  const naPromjenu = opcije?.naPromjenu;

  let aktivni: AktivniZahtjevPoteza | null = null;
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;

  function objavi() {
    naPromjenu?.(aktivni);
  }

  function ponistiTimeout() {
    if (timeoutHandle === null) return;
    timeoutApi.ponisti(timeoutHandle);
    timeoutHandle = null;
  }

  function zakaziTimeout(requestId: string) {
    if (trajanjeCekanjaMs <= 0) return;
    ponistiTimeout();
    timeoutHandle = timeoutApi.postavi(() => {
      timeoutHandle = null;
      if (!aktivni || aktivni.requestId !== requestId) return;
      if (aktivni.status !== 'slanje') return;
      aktivni = { ...aktivni, status: 'nepoznat_ishod' };
      objavi();
    }, trajanjeCekanjaMs);
  }

  /** Transportni timeout (socket.timeout) → nepoznat ishod. */
  function naTransportniTimeout(requestId: string): boolean {
    if (!aktivni || aktivni.requestId !== requestId) return false;
    if (aktivni.status !== 'slanje') return false;
    ponistiTimeout();
    aktivni = { ...aktivni, status: 'nepoznat_ishod' };
    objavi();
    return true;
  }

  function primijeniPotvrdu(potvrda: {
    partijaId: string;
    requestId: string;
    turnToken: string;
    ishod: 'prihvacen' | 'odbijen' | 'ignoriran';
  }): boolean {
    if (!aktivni) return false;
    if (!ackPripadaZahtjevu(potvrda, aktivni)) return false;
    if (potvrda.ishod === 'prihvacen') {
      return zavrsiZahtjev('prihvacen', {
        requestId: potvrda.requestId,
        partijaId: potvrda.partijaId,
      });
    }
    // odbijen i ignoriran: transportno kao odbijen (bez lažne jezične greške za ignoriran)
    return zavrsiZahtjev('odbijen', {
      requestId: potvrda.requestId,
      partijaId: potvrda.partijaId,
    });
  }

  function mozePokrenuti(): boolean {
    if (!aktivni) return true;
    return aktivni.status === 'prihvacen' || aktivni.status === 'odbijen';
  }

  function pokreniZahtjev(ulaz: PokreniZahtjevUlaz): AktivniZahtjevPoteza | null {
    if (!mozePokrenuti()) return null;
    if (!ulaz.partijaId || !ulaz.turnToken) return null;
    if (!ulaz.igracId?.trim()) return null;
    if (ulaz.putanja !== 'mobilni' && ulaz.putanja !== 'desktop') return null;

    const zahtjev: AktivniZahtjevPoteza = {
      partijaId: ulaz.partijaId,
      requestId: ulaz.requestId ?? noviRequestIdPoteza(),
      turnToken: ulaz.turnToken,
      vrsta: ulaz.vrsta,
      rijec: ulaz.rijec,
      putanja: ulaz.putanja,
      igracId: ulaz.igracId.trim(),
      draftRev: ulaz.vrsta === 'rijec' ? Math.max(0, ulaz.draftRev ?? 0) : 0,
      status: 'slanje',
    };
    aktivni = zahtjev;
    zakaziTimeout(zahtjev.requestId);
    objavi();
    return zahtjev;
  }

  /**
   * Završava zahtjev samo ako se identifikatori poklapaju.
   * Zastarjeli callback ne smije dirati novi zahtjev.
   */
  function zavrsiZahtjev(
    ishod: 'prihvacen' | 'odbijen',
    identifikator?: { requestId?: string; partijaId?: string },
  ): boolean {
    if (!aktivni) return false;
    if (identifikator?.requestId && identifikator.requestId !== aktivni.requestId) return false;
    if (identifikator?.partijaId && identifikator.partijaId !== aktivni.partijaId) return false;
    if (aktivni.status === 'prihvacen' || aktivni.status === 'odbijen') return false;

    ponistiTimeout();
    aktivni = { ...aktivni, status: ishod };
    objavi();
    return true;
  }

  /** Snimka istog reda / tokena sama po sebi nije potvrda naredbe. */
  function snimkaIstogReda(partijaId: string, turnToken: string | null | undefined): void {
    if (!aktivni) return;
    if (aktivni.partijaId !== partijaId) return;
    if (!turnToken || turnToken !== aktivni.turnToken) return;
  }

  /**
   * Kad je ishod nepoznat i snimka pokazuje drugi red, prihvati kanonsko stanje
   * bez lažnog prihvaćanja/odbijanja.
   */
  function razrijesiNepoznatPremaSnimci(
    partijaId: string,
    turnToken: string | null | undefined,
  ): void {
    if (!aktivni || aktivni.partijaId !== partijaId) return;
    if (aktivni.status !== 'nepoznat_ishod' && aktivni.status !== 'sinkronizacija') return;
    if (!turnToken || turnToken === aktivni.turnToken) return;
    ocisti({ partijaId, requestId: aktivni.requestId });
  }

  /** Promjena reda/tokena onemogućuje stari unos; ishod i dalje čeka ACK/sync. */
  function obavijestiPromjenuReda(partijaId: string, noviTurnToken: string | null | undefined): void {
    if (!aktivni || aktivni.partijaId !== partijaId) return;
    if (!noviTurnToken || noviTurnToken === aktivni.turnToken) return;
    if (aktivni.status === 'slanje') {
      ponistiTimeout();
      aktivni = { ...aktivni, status: 'nepoznat_ishod' };
      objavi();
    }
  }

  function oznaciSinkronizaciju(requestId?: string): boolean {
    if (!aktivni) return false;
    if (requestId && requestId !== aktivni.requestId) return false;
    if (aktivni.status !== 'nepoznat_ishod' && aktivni.status !== 'slanje') return false;
    ponistiTimeout();
    aktivni = { ...aktivni, status: 'sinkronizacija' };
    objavi();
    return true;
  }

  function ocisti(razlog?: { partijaId?: string; requestId?: string }): void {
    if (!aktivni) {
      ponistiTimeout();
      return;
    }
    if (razlog?.partijaId && aktivni.partijaId !== razlog.partijaId) return;
    if (razlog?.requestId && aktivni.requestId !== razlog.requestId) return;
    ponistiTimeout();
    aktivni = null;
    objavi();
  }

  function dohvatiAktivni(): AktivniZahtjevPoteza | null {
    return aktivni;
  }

  function slanjeUTijeku(): boolean {
    if (!aktivni) return false;
    return (
      aktivni.status === 'slanje' ||
      aktivni.status === 'nepoznat_ishod' ||
      aktivni.status === 'sinkronizacija'
    );
  }

  function trebaRequestSync(): boolean {
    if (!aktivni) return false;
    return aktivni.status === 'nepoznat_ishod' || aktivni.status === 'sinkronizacija';
  }

  function porukaStatusa(): string | null {
    if (!aktivni) return null;
    if (aktivni.status === 'nepoznat_ishod' || aktivni.status === 'sinkronizacija') {
      return PORUKA_NEPOZNAT_ISHOD;
    }
    return null;
  }

  return {
    pokreniZahtjev,
    zavrsiZahtjev,
    naTransportniTimeout,
    primijeniPotvrdu,
    snimkaIstogReda,
    razrijesiNepoznatPremaSnimci,
    obavijestiPromjenuReda,
    oznaciSinkronizaciju,
    ocisti,
    dohvatiAktivni,
    slanjeUTijeku,
    trebaRequestSync,
    porukaStatusa,
    mozePokrenuti,
  };
}

export type KontrolerSlanjaPoteza = ReturnType<typeof stvoriKontrolerSlanjaPoteza>;
