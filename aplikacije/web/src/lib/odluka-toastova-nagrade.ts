/**
 * Odluka prikazuje li se toast eliminacije ili pobjede, dedup i red iza greške.
 * Iznos dolazi iz stvarne stavke; ovdje nema fiksnih 25 ni 50.
 */
import type { Eliminacija, RedakToastaNagrade, SadrzajToastaNagrade } from 'zajednicko';
import { odlukaToastaEliminacije, spojiSadrzajToastaNagrade } from 'zajednicko';

export type KreditEliminacijeZaToast = {
  dogadajId?: string | null;
  igracId: string;
  plasman: number;
  bodZa: string | null;
  xp: number | null;
};

export type OdlukaPrikazaEliminacija = {
  /** Ključevi koje treba zapamtiti i na prvoj snimci, bez prikaza. */
  kljucevi: string[];
  retci: RedakToastaNagrade[];
};

export type RedCekanjaToastaNagrade = {
  partijaId: string;
  dogadajId: string;
  sadrzaj: SadrzajToastaNagrade;
  /** Ključevi koji se u sessionStorage upisuju tek kad se toast stvarno prikaže. */
  kljucevi?: string[];
};

export function kljucToastaEliminacije(ulaz: {
  dogadajId?: string | null;
  igracId: string;
  plasman: number;
}): string {
  const id = ulaz.dogadajId?.trim();
  return `elim-xp:${id || `${ulaz.igracId}:${ulaz.plasman}`}`;
}

export function kljucToastaPobjede(partijaId: string): string {
  return `pobjeda:${partijaId}`;
}

export function kljucVidjenihToastovaNagrade(partijaId: string): string {
  return `kaladont-vidjeni-toastovi:${partijaId}`;
}

export function procitajVidjeneToastoveNagrade(
  storage: Pick<Storage, 'getItem'> | null,
  partijaId: string | null | undefined,
): Set<string> {
  if (!storage || !partijaId) return new Set();
  try {
    const sirovo = storage.getItem(kljucVidjenihToastovaNagrade(partijaId));
    if (!sirovo) return new Set();
    const lista = JSON.parse(sirovo) as unknown;
    if (!Array.isArray(lista)) return new Set();
    return new Set(lista.filter((stavka): stavka is string => typeof stavka === 'string'));
  } catch {
    return new Set();
  }
}

export function zapamtiVidjeniToastNagrade(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
  partijaId: string | null | undefined,
  kljuc: string,
): void {
  if (!storage || !partijaId || !kljuc) return;
  const vidjeni = procitajVidjeneToastoveNagrade(storage, partijaId);
  if (vidjeni.has(kljuc)) return;
  vidjeni.add(kljuc);
  try {
    storage.setItem(kljucVidjenihToastovaNagrade(partijaId), JSON.stringify([...vidjeni]));
  } catch {
    /* kvota / privatni način */
  }
}

/**
 * Prva snimka partije samo zabilježi već dodijeljene kredite (reconnect/reload).
 * Kasniji novi kredit, uključujući naknadni bodZa, smije se prikazati jednom.
 */
export function odluciPrikazEliminacija(ulaz: {
  jaSam: string | null | undefined;
  eliminacije: readonly KreditEliminacijeZaToast[];
  vidjeno: ReadonlySet<string>;
  prvaSnimka: boolean;
  /** Toastovi koji su čekali iza greške, a još nisu prikazani. */
  cekajuci?: ReadonlySet<string>;
}): OdlukaPrikazaEliminacija {
  const kljucevi: string[] = [];
  const retci: RedakToastaNagrade[] = [];
  for (const eliminacija of ulaz.eliminacije) {
    const redak = odlukaToastaEliminacije({
      jaSam: ulaz.jaSam,
      bodZa: eliminacija.bodZa,
      xp: eliminacija.xp,
    });
    if (!redak) continue;
    const kljuc = kljucToastaEliminacije(eliminacija);
    if (ulaz.vidjeno.has(kljuc) || kljucevi.includes(kljuc)) continue;
    kljucevi.push(kljuc);
    if (!ulaz.prvaSnimka || ulaz.cekajuci?.has(kljuc)) retci.push(redak);
  }
  return { kljucevi, retci };
}

function kljucCekajucihToastova(partijaId: string): string {
  return `kaladont-cekajuci-toastovi:${partijaId}`;
}

export function procitajCekajuceToastove(
  storage: Pick<Storage, 'getItem'> | null,
  partijaId: string | null | undefined,
): Set<string> {
  if (!storage || !partijaId) return new Set();
  try {
    const sirovo = storage.getItem(kljucCekajucihToastova(partijaId));
    if (!sirovo) return new Set();
    const lista = JSON.parse(sirovo) as unknown;
    if (!Array.isArray(lista)) return new Set();
    return new Set(lista.filter((stavka): stavka is string => typeof stavka === 'string'));
  } catch {
    return new Set();
  }
}

export function zapamtiCekajuceToastove(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
  partijaId: string | null | undefined,
  kljucevi: Iterable<string>,
): void {
  if (!storage || !partijaId) return;
  const skup = procitajCekajuceToastove(storage, partijaId);
  for (const kljuc of kljucevi) if (kljuc) skup.add(kljuc);
  try {
    storage.setItem(kljucCekajucihToastova(partijaId), JSON.stringify([...skup]));
  } catch {
    /* kvota / privatni način */
  }
}

export function ukloniCekajuceToastove(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
  partijaId: string | null | undefined,
  kljucevi: Iterable<string>,
): void {
  if (!storage || !partijaId) return;
  const skup = procitajCekajuceToastove(storage, partijaId);
  for (const kljuc of kljucevi) skup.delete(kljuc);
  try {
    storage.setItem(kljucCekajucihToastova(partijaId), JSON.stringify([...skup]));
  } catch {
    /* kvota / privatni način */
  }
}

export function kreditIzEliminacije(eliminacija: Eliminacija): KreditEliminacijeZaToast {
  const xp = eliminacija.iskustvo?.vrsta === 'eliminacije' ? eliminacija.iskustvo.iskustvo : null;
  return {
    dogadajId: eliminacija.dogadajId,
    igracId: eliminacija.igracId,
    plasman: eliminacija.plasman,
    bodZa: eliminacija.bodZa,
    xp,
  };
}

/**
 * Ista verzija snimke inače ne dira stol. Naknadni kredit (dokaz nakon odlaska)
 * dolazi samo kao zakrpa bodZa/iskustvo, pa je treba preuzeti i tada.
 */
export function zakrpaNaknadnogKreditaEliminacije(
  lokalne: readonly Eliminacija[],
  snimka: readonly Eliminacija[],
): Eliminacija[] | null {
  let promjena = false;
  const sljedece = lokalne.map((lokalna) => {
    const svjeza = snimka.find((kandidat) => istaEliminacija(lokalna, kandidat));
    if (!svjeza || lokalna.bodZa != null || svjeza.bodZa == null) return lokalna;
    const xp = svjeza.iskustvo?.vrsta === 'eliminacije' ? svjeza.iskustvo.iskustvo : 0;
    if (xp <= 0) return lokalna;
    promjena = true;
    return { ...lokalna, bodZa: svjeza.bodZa, iskustvo: svjeza.iskustvo ?? null };
  });
  return promjena ? sljedece : null;
}

function istaEliminacija(a: Eliminacija, b: Eliminacija): boolean {
  if (a.dogadajId && b.dogadajId) return a.dogadajId === b.dogadajId;
  return a.igracId === b.igracId && a.plasman === b.plasman;
}

/**
 * Red iza greške poteza. Završetak ekrana ili druga partija brišu red bez prikaza.
 * Dok greška traje na istoj partiji, red čeka.
 */
export function korakRedaCekanjaToasta(ulaz: {
  red: RedCekanjaToastaNagrade | null;
  partijaId: string | null;
  partijaZavrsena: boolean;
  greskaVidljiva: boolean;
}): { red: RedCekanjaToastaNagrade | null; prikazi: RedCekanjaToastaNagrade | null } {
  if (!ulaz.red) return { red: null, prikazi: null };
  if (ulaz.red.partijaId !== ulaz.partijaId || ulaz.partijaZavrsena) {
    return { red: null, prikazi: null };
  }
  if (!ulaz.greskaVidljiva) return { red: null, prikazi: ulaz.red };
  return { red: ulaz.red, prikazi: null };
}

/** Pobjeda pokupi eliminaciju koja još čeka iza greške, pa se red isprazni. */
export function spojiPobjeduSRedomCekanja(
  red: RedCekanjaToastaNagrade | null,
  partijaId: string,
  pobjeda: SadrzajToastaNagrade,
): SadrzajToastaNagrade {
  if (!red || red.partijaId !== partijaId) return pobjeda;
  return spojiSadrzajToastaNagrade(red.sadrzaj, pobjeda) ?? pobjeda;
}
