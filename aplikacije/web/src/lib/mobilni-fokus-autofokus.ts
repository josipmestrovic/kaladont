/**
 * Readiness + ograničeni recovery autofokusa za unos poteza (C03 / #212).
 * Razlikuje neuspjeli programski focus od namjernog korisničkog blura.
 */

export type UvjetiAutofokusa = {
  partijaId: string | null | undefined;
  ocekivaniPartijaId: string | null | undefined;
  turnToken: string | null | undefined;
  ocekivaniTurnToken: string | null | undefined;
  jeNaPotezu: boolean;
  jePocetniPrijelaz: boolean;
  gameplayZavrsen: boolean;
  namjernoZatvoren: boolean;
  input: HTMLInputElement | null | undefined;
};

/** Je li input spreman za programski focus (bez IME garancije). */
export function smijePokusatiAutofokus(u: UvjetiAutofokusa): boolean {
  if (u.namjernoZatvoren) return false;
  if (!u.jeNaPotezu || u.jePocetniPrijelaz || u.gameplayZavrsen) return false;
  if (!u.ocekivaniPartijaId || u.partijaId !== u.ocekivaniPartijaId) return false;
  if (!u.ocekivaniTurnToken || u.turnToken !== u.ocekivaniTurnToken) return false;
  const input = u.input;
  if (!input || input.disabled) return false;
  // display:none / još ne u layoutu → getClientRects prazan
  if (typeof input.getClientRects === 'function' && input.getClientRects().length === 0) {
    return false;
  }
  return true;
}

export function kljucAutofokusaPoteza(opcije: {
  partijaId: string | null | undefined;
  turnToken: string | null | undefined;
  prefiks: string;
}): string {
  return `${opcije.partijaId ?? ''}|${opcije.turnToken ?? ''}|${opcije.prefiks}`;
}

/**
 * Tehnički gubitak fokusa (remount, reconnect, dijalog, sustavski blur)
 * ne smije se tretirati kao namjerno zatvaranje tipkovnice.
 */
export function jeTehnickiGubitakFokusa(opcije: {
  zatvaramBezPovijesti: boolean;
  dijalogOtvoren: boolean;
  input: HTMLInputElement | null | undefined;
  relatedTarget: EventTarget | null;
}): boolean {
  if (opcije.zatvaramBezPovijesti || opcije.dijalogOtvoren) return true;
  const input = opcije.input;
  if (!input || (typeof input.isConnected === 'boolean' && !input.isConnected)) return true;
  const next = opcije.relatedTarget;
  if (next && typeof next === 'object') {
    const zona =
      typeof input.closest === 'function'
        ? input.closest('.zona-poteza, .mobilni-unos')
        : null;
    if (zona && typeof zona.contains === 'function' && zona.contains(next as Node)) return true;
    const el = next as { closest?: (s: string) => Element | null };
    if (typeof el.closest === 'function' && el.closest('[role="dialog"], dialog, .dijalog-overlay')) {
      return true;
    }
  }
  return false;
}

export type AutofokusPoteza = {
  noviPotez: (kljuc: string) => void;
  /** Isti ključ nakon remounta — ne resetira namjerni blur. */
  istiPotez: (kljuc: string) => void;
  obiljeziNamjerniBlur: () => void;
  otkazi: () => void;
  /** DOM je fokusirao input; softverska tipkovnica ostaje odluka OS-a. */
  biljeziDomFokus: () => void;
  trebaPokusaj: () => boolean;
  namjernoZatvoren: () => boolean;
  kljuc: () => string | null;
  preostaliRecovery: () => number;
  potrosiRecovery: () => void;
};

const MAX_RECOVERY = 2;

export function stvoriAutofokusPoteza(): AutofokusPoteza {
  let kljuc: string | null = null;
  let namjernoZatvoren = false;
  let domFokusiran = false;
  let pending = false;
  let recoveryPreostalo = MAX_RECOVERY;

  return {
    noviPotez(noviKljuc) {
      kljuc = noviKljuc;
      namjernoZatvoren = false;
      domFokusiran = false;
      pending = true;
      recoveryPreostalo = MAX_RECOVERY;
    },
    istiPotez(istiKljuc) {
      kljuc = istiKljuc;
      if (!namjernoZatvoren && !domFokusiran) pending = true;
    },
    obiljeziNamjerniBlur() {
      namjernoZatvoren = true;
      pending = false;
    },
    otkazi() {
      pending = false;
    },
    biljeziDomFokus() {
      domFokusiran = true;
      pending = false;
    },
    trebaPokusaj() {
      return Boolean(kljuc) && pending && !namjernoZatvoren && !domFokusiran;
    },
    namjernoZatvoren: () => namjernoZatvoren,
    kljuc: () => kljuc,
    preostaliRecovery: () => recoveryPreostalo,
    potrosiRecovery() {
      if (recoveryPreostalo > 0) recoveryPreostalo -= 1;
    },
  };
}
