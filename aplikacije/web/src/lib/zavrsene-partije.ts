/** Pamćenje potvrđeno završenih partija u sesiji (#192). */

const KLJUC_SESSION = 'kaladont-zavrsene-partije-v1';
const MAX_SPREMLJENIH = 40;

const zavrsene = new Set<string>();
let ucitanoIzSession = false;

function ucitajIzSessionAkoTreba(): void {
  if (ucitanoIzSession) return;
  ucitanoIzSession = true;
  if (typeof sessionStorage === 'undefined') return;
  try {
    const sirovo = sessionStorage.getItem(KLJUC_SESSION);
    if (!sirovo) return;
    const lista = JSON.parse(sirovo) as unknown;
    if (!Array.isArray(lista)) return;
    for (const id of lista) {
      if (typeof id === 'string' && id.length > 0) zavrsene.add(id);
    }
  } catch {
    /* ignore */
  }
}

function spremiUSession(): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(KLJUC_SESSION, JSON.stringify([...zavrsene].slice(-MAX_SPREMLJENIH)));
  } catch {
    /* ignore */
  }
}

/** Potvrđen kraj (socket `partija:kraj` ili lokalni e2e emit). */
export function oznaciPartijuZavrsenom(partijaId: string): void {
  if (!partijaId) return;
  ucitajIzSessionAkoTreba();
  if (zavrsene.has(partijaId)) return;
  zavrsene.add(partijaId);
  spremiUSession();
}

export function jePartijaPoznatoZavrsena(partijaId: string | undefined | null): boolean {
  if (!partijaId) return false;
  ucitajIzSessionAkoTreba();
  return zavrsene.has(partijaId);
}

/** Samo za testove — ne koristiti u produkcijskom UI-ju. */
export function resetirajZavrsenePartijeZaTestove(): void {
  zavrsene.clear();
  ucitanoIzSession = true;
}

export type PrikazRutePartije = 'rezultati' | 'zavrsni_tijek' | 'zavrsena_info' | 'aktivna' | 'nepoznato';

/**
 * Što prikazati na `/partija/[id]`.
 * - rezultati / zavrsni_tijek: valjani kraj u storeu (#187)
 * - zavrsena_info: potvrđeno završeno, nema rezultata za nastavak (#192)
 * - aktivna: živa partija
 * - nepoznato: čekamo sync / prvo učitavanje
 */
export function odlukaPrikazaRutePartije(ulaz: {
  rutaPartijaId: string | undefined;
  stanjePartijaId: string | null;
  krajPartijaId: string | null | undefined;
  prikaziRezultate: boolean;
  poznatoZavrsena: boolean;
}): PrikazRutePartije {
  const ruta = ulaz.rutaPartijaId;
  if (!ruta) return 'nepoznato';

  if (ulaz.krajPartijaId === ruta) {
    return ulaz.prikaziRezultate ? 'rezultati' : 'zavrsni_tijek';
  }

  if (ulaz.poznatoZavrsena) return 'zavrsena_info';

  if (ulaz.stanjePartijaId === ruta) return 'aktivna';

  return 'nepoznato';
}
