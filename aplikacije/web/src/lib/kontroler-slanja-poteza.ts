/**
 * Jedan životni ciklus slanja poteza (#142 A / #222 C04 FIX).
 * Timeout je rok komunikacije, ne dokaz da potez nije obrađen.
 *
 * Jednoslotna arhiva `kontekstZaIshod`: kad snimka pokaže drugi red, pending
 * blokada se oslobađa, a minimalni kontekst ostaje za korelirani ACK.
 * Politika zamjene: novi nerazriješeni zahtjev koji ulazi u arhivu zamjenjuje
 * prethodni arhivirani — zakašnjeli ACK starog arhiviranog više nema kontekst
 * (jednoslot ≠ neograničeni backlog).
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
  /** Jednoslotna arhiva za zakašnjeli korelirani ACK nakon oslobađanja blokade. */
  let kontekstZaIshod: AktivniZahtjevPoteza | null = null;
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

  function arhivirajAktivniZaIshod(): void {
    if (!aktivni) return;
    // Zamjena: prethodni arhivirani gubi kontekst (jedan slot).
    kontekstZaIshod = { ...aktivni };
    ponistiTimeout();
    aktivni = null;
    objavi();
  }

  function primijeniPotvrdu(potvrda: {
    partijaId: string;
    requestId: string;
    turnToken: string;
    ishod: 'prihvacen' | 'odbijen' | 'ignoriran';
  }): boolean {
    if (aktivni && ackPripadaZahtjevu(potvrda, aktivni)) {
      if (potvrda.ishod === 'prihvacen') {
        return zavrsiZahtjev('prihvacen', {
          requestId: potvrda.requestId,
          partijaId: potvrda.partijaId,
        });
      }
      return zavrsiZahtjev('odbijen', {
        requestId: potvrda.requestId,
        partijaId: potvrda.partijaId,
      });
    }

    // Arhivirani A — ne dira aktivni B.
    if (kontekstZaIshod && ackPripadaZahtjevu(potvrda, kontekstZaIshod)) {
      if (
        kontekstZaIshod.status === 'prihvacen' ||
        kontekstZaIshod.status === 'odbijen'
      ) {
        return false; // dvostruki ACK — bez duplikata
      }
      const ishod =
        potvrda.ishod === 'prihvacen' ? 'prihvacen' : 'odbijen';
      kontekstZaIshod = { ...kontekstZaIshod, status: ishod };
      return true;
    }
    return false;
  }

  /**
   * Traži kontekst za obradu ACK-a: aktivni pa arhiva.
   * Ne mijenja stanje.
   */
  function dohvatiZahtjevZaPotvrdu(potvrda: {
    partijaId: string;
    requestId: string;
    turnToken: string;
  }): AktivniZahtjevPoteza | null {
    if (aktivni && ackPripadaZahtjevu(potvrda, aktivni)) return aktivni;
    if (kontekstZaIshod && ackPripadaZahtjevu(potvrda, kontekstZaIshod)) {
      return kontekstZaIshod;
    }
    return null;
  }

  /** True ako je potvrda za arhivu (ne aktivni). */
  function potvrdaJeZaArhivu(potvrda: {
    partijaId: string;
    requestId: string;
    turnToken: string;
  }): boolean {
    if (aktivni && ackPripadaZahtjevu(potvrda, aktivni)) return false;
    return Boolean(kontekstZaIshod && ackPripadaZahtjevu(potvrda, kontekstZaIshod));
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
   * Kad je ishod nepoznat i snimka pokazuje drugi poznati red, oslobodi blokadu
   * i arhiviraj kontekst za korelirani ACK (ne briši identitet).
   */
  function razrijesiNepoznatPremaSnimci(
    partijaId: string,
    turnToken: string | null | undefined,
  ): void {
    if (!aktivni || aktivni.partijaId !== partijaId) return;
    if (aktivni.status !== 'nepoznat_ishod' && aktivni.status !== 'sinkronizacija') return;
    const token = turnToken?.trim() || null;
    // Nedostajući token nije dokaz novog poteza.
    if (!token || token === aktivni.turnToken) return;
    arhivirajAktivniZaIshod();
  }

  /**
   * Request-scoped oslobađanje blokade (sync prihvati_snimku).
   * Zakašnjeli cleanup A ne smije dirati B ni tuđi arhivirani kontekst.
   */
  function oslobodiBlokaduZadrziKontekst(filter?: {
    partijaId?: string;
    requestId?: string;
  }): void {
    if (!aktivni) return;
    if (filter?.partijaId && aktivni.partijaId !== filter.partijaId) return;
    if (filter?.requestId && aktivni.requestId !== filter.requestId) return;
    if (aktivni.status === 'prihvacen' || aktivni.status === 'odbijen') return;
    arhivirajAktivniZaIshod();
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
    if (kontekstZaIshod) {
      const arhivaPogodak =
        (!razlog?.partijaId || kontekstZaIshod.partijaId === razlog.partijaId) &&
        (!razlog?.requestId || kontekstZaIshod.requestId === razlog.requestId);
      // Zakašnjeli cleanup A: briši samo A iz arhive, ne B.
      if (arhivaPogodak && razlog?.requestId) {
        kontekstZaIshod = null;
      } else if (!razlog?.requestId && arhivaPogodak) {
        kontekstZaIshod = null;
      }
    }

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

  /** Nakon obrade ACK-a arhive — očisti slot (idempotentno po requestId). */
  function ocistiArhiviraniKontekst(requestId: string): void {
    if (!kontekstZaIshod || kontekstZaIshod.requestId !== requestId) return;
    kontekstZaIshod = null;
  }

  function dohvatiAktivni(): AktivniZahtjevPoteza | null {
    return aktivni;
  }

  function dohvatiKontekstZaIshodZaTestove(): AktivniZahtjevPoteza | null {
    return kontekstZaIshod;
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
    dohvatiZahtjevZaPotvrdu,
    potvrdaJeZaArhivu,
    snimkaIstogReda,
    razrijesiNepoznatPremaSnimci,
    oslobodiBlokaduZadrziKontekst,
    obavijestiPromjenuReda,
    oznaciSinkronizaciju,
    ocisti,
    ocistiArhiviraniKontekst,
    dohvatiAktivni,
    dohvatiKontekstZaIshodZaTestove,
    slanjeUTijeku,
    trebaRequestSync,
    porukaStatusa,
    mozePokrenuti,
  };
}

export type KontrolerSlanjaPoteza = ReturnType<typeof stvoriKontrolerSlanjaPoteza>;
