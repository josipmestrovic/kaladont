/**
 * In-process retry upisa tehnicki_prekinuto (Client Ready priprema Izazova).
 * Isti backoff obrazac kao završni upis rezultata u motoru — bez čekanja boot recoveryja.
 */

export const POCETNI_ODMAK_RETRYJA_TEHNICKOG_MS = 1_000;
export const MAKSIMALNI_ODMAK_RETRYJA_TEHNICKOG_MS = 30_000;

export type HandleRetryja = { otkazi: () => void };

export type OvisnostiRetryjaTehnickog = {
  oznaciTehnickiPrekinuto: (attemptId: string) => Promise<unknown>;
  /** Produkcija: setTimeout; testovi: kontrolirani sat / sinkroni raspored. */
  zakazi: (fn: () => void, odmakMs: number) => HandleRetryja;
  zapisGreske?: (poruka: string, greska: unknown) => void;
  /** Nakon uspješnog/terminalnog zatvaranja lanca (npr. očisti prekinutiAttempti). */
  naZatvoreno?: (attemptId: string) => void;
};

export function izracunajOdmakRetryjaTehnickog(brojPokusaja: number): number {
  return Math.min(
    POCETNI_ODMAK_RETRYJA_TEHNICKOG_MS * 2 ** Math.max(0, brojPokusaja - 1),
    MAKSIMALNI_ODMAK_RETRYJA_TEHNICKOG_MS,
  );
}

/**
 * Jedan lanac retryja po attemptId. Prvi pokušaj je awaitan; daljnji idu u pozadini.
 * Idempotentno: uspjeh ili „već terminalno” (null) zatvara lanac.
 */
export function stvoriRetryTehnickogPrekida(ovisnosti: OvisnostiRetryjaTehnickog) {
  type Stavka = {
    brojPokusaja: number;
    handle: HandleRetryja | null;
    /** true dok traje await upisa — sprječava paralelne poke. */
    uTijeku: boolean;
  };
  const pending = new Map<string, Stavka>();
  /** true nakon otkaziSve — zakašnjeli DB callback ne smije zakazati novi retry. */
  let ugašen = false;

  function otkazi(attemptId: string): void {
    const stavka = pending.get(attemptId);
    if (!stavka) return;
    stavka.handle?.otkazi();
    stavka.handle = null;
    pending.delete(attemptId);
  }

  function otkaziSve(): void {
    ugašen = true;
    for (const attemptId of [...pending.keys()]) {
      otkazi(attemptId);
    }
  }

  function zatvoriLanac(attemptId: string): void {
    const stavka = pending.get(attemptId);
    if (stavka) {
      stavka.handle?.otkazi();
      stavka.handle = null;
      pending.delete(attemptId);
    }
    ovisnosti.naZatvoreno?.(attemptId);
  }

  function zakaziSljedeci(attemptId: string, stavka: Stavka): void {
    if (ugašen || !pending.has(attemptId)) return;
    stavka.handle?.otkazi();
    const odmak = izracunajOdmakRetryjaTehnickog(stavka.brojPokusaja);
    stavka.handle = ovisnosti.zakazi(() => {
      stavka.handle = null;
      if (ugašen || !pending.has(attemptId)) return;
      void pokreniUpis(attemptId);
    }, odmak);
  }

  async function pokreniUpis(attemptId: string): Promise<boolean> {
    if (ugašen) return false;
    let stavka = pending.get(attemptId);
    if (!stavka) {
      stavka = { brojPokusaja: 0, handle: null, uTijeku: false };
      pending.set(attemptId, stavka);
    }
    if (stavka.uTijeku) return false;
    stavka.uTijeku = true;
    stavka.brojPokusaja += 1;
    try {
      await ovisnosti.oznaciTehnickiPrekinuto(attemptId);
      stavka.uTijeku = false;
      if (ugašen || !pending.has(attemptId)) return true;
      zatvoriLanac(attemptId);
      return true;
    } catch (greska) {
      stavka.uTijeku = false;
      (ovisnosti.zapisGreske ?? console.error)(
        `Tehnički prekid pripreme izazova nije upisan (${attemptId}, pokušaj ${stavka.brojPokusaja}):`,
        greska,
      );
      if (ugašen || !pending.has(attemptId)) return false;
      zakaziSljedeci(attemptId, stavka);
      return false;
    }
  }

  /** Pokreni (ili nastavi) lanac. Awaita samo trenutačni pokušaj. */
  async function osiguraj(attemptId: string): Promise<void> {
    if (ugašen) return;
    const postoji = pending.get(attemptId);
    if (postoji && !postoji.uTijeku && postoji.handle) {
      // Već zakazan — ne pokreći paralelni lanac.
      return;
    }
    await pokreniUpis(attemptId);
  }

  function imaPending(attemptId: string): boolean {
    return pending.has(attemptId);
  }

  function brojPokusaja(attemptId: string): number {
    return pending.get(attemptId)?.brojPokusaja ?? 0;
  }

  return {
    osiguraj,
    otkazi,
    otkaziSve,
    imaPending,
    brojPokusaja,
  };
}
