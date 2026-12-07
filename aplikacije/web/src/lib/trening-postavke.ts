import {
  PROFILI_BOTA_IZAZOVA,
  ZADANI_PROFIL_TRENINGA,
  type ProfilBotaIzazova,
} from 'zajednicko';

export const KLJUC_POSTAVKI_TRENINGA = 'kaladont:trening-postavke:v1';

export interface PostavkeTreninga {
  profil: ProfilBotaIzazova;
  brojBotova: 1 | 2 | 3;
}

export function procitajPostavkeTreninga(raw: string | null): PostavkeTreninga | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { profil?: unknown; brojBotova?: unknown };
    const profil = PROFILI_BOTA_IZAZOVA.find((p) => p === parsed.profil);
    const broj = parsed.brojBotova;
    if (!profil || (broj !== 1 && broj !== 2 && broj !== 3)) return null;
    return { profil, brojBotova: broj };
  } catch {
    return null;
  }
}

export function zadanePostavkeTreninga(): PostavkeTreninga {
  return { profil: ZADANI_PROFIL_TRENINGA, brojBotova: 1 };
}

interface PohranaPostavkiTreninga {
  getItem(kljuc: string): string | null;
  setItem(kljuc: string, vrijednost: string): void;
}

export function ucitajPostavkeTreninga(pohrana: Pick<PohranaPostavkiTreninga, 'getItem'>): PostavkeTreninga | null {
  try {
    return procitajPostavkeTreninga(pohrana.getItem(KLJUC_POSTAVKI_TRENINGA));
  } catch {
    return null;
  }
}

/** Kvotni ili privatni način preglednika ne smije spriječiti start. */
export function pokusajSpremitiPostavkeTreninga(
  pohrana: Pick<PohranaPostavkiTreninga, 'setItem'>,
  postavke: PostavkeTreninga,
): void {
  try {
    pohrana.setItem(KLJUC_POSTAVKI_TRENINGA, JSON.stringify(postavke));
  } catch {
    /* spremanje nije uvjet za start */
  }
}
