/**
 * Jedna prijava riječi koja nedostaje u rječniku (za_dodavanje).
 * Gumb uz grešku i panel dijele ovaj poziv i isti skup prijavljenih riječi.
 */
import { ApiGreska, api } from './api.js';

export const TEKST_PRIJAVI_ODBIJENU = 'Prijavi';
export const TEKST_HVALA_ODBIJENU = 'Hvala!';
export const TEKST_LIMIT_ODBIJENU = 'Limit prijava';
export const TEKST_SALJEM_ODBIJENU = 'Šaljem...';
export const PORUKA_ZAHVALE_ODBIJENE = 'Hvala! Tvoja prijava nam pomaže poboljšati rječnik.';

export const PORUKA_NEUSPJELA_PRIJAVA = 'Prijava nije uspjela.';

export type IshodPrijaveOdbijene =
  | { vrsta: 'prijavljeno'; brojiLimit: boolean }
  | { vrsta: 'limit' }
  | { vrsta: 'greska'; poruka: string }
  | { vrsta: 'preskoceno' };

export function smijePrijavitiOdbijenuUzGresku(kod: string | null | undefined): boolean {
  return kod === 'RIJEC_NE_POSTOJI';
}

export function normalizirajRijecPrijave(rijec: string): string {
  return rijec.normalize('NFC').trim().toLowerCase();
}

export function kljucPrijavljenihOdbijenih(partijaId: string | undefined): string | null {
  return partijaId ? `kaladont-prijavljene-odbijene:${partijaId}` : null;
}

export function procitajPrijavljeneOdbijene(storage: Pick<Storage, 'getItem'>, partijaId: string | undefined): string[] {
  const kljuc = kljucPrijavljenihOdbijenih(partijaId);
  if (!kljuc) return [];
  try {
    const sirovo = storage.getItem(kljuc);
    if (!sirovo) return [];
    const lista = JSON.parse(sirovo) as unknown;
    if (!Array.isArray(lista)) return [];
    return lista.filter((stavka): stavka is string => typeof stavka === 'string');
  } catch {
    return [];
  }
}

export function zapisiPrijavljeneOdbijene(
  storage: Pick<Storage, 'setItem'>,
  partijaId: string | undefined,
  rijeci: Iterable<string>,
): void {
  const kljuc = kljucPrijavljenihOdbijenih(partijaId);
  if (!kljuc) return;
  try {
    storage.setItem(kljuc, JSON.stringify([...rijeci]));
  } catch {
    /* kvota / privatni način */
  }
}

/** 200 broji u limit. 409 je već prijavljeno i ne broji. 429 je limit. Ostalo je greška. */
export function ishodIzStatusaPrijave(status: number): Exclude<IshodPrijaveOdbijene, { vrsta: 'preskoceno' }> {
  if (status === 200) return { vrsta: 'prijavljeno', brojiLimit: true };
  if (status === 409) return { vrsta: 'prijavljeno', brojiLimit: false };
  if (status === 429) return { vrsta: 'limit' };
  return { vrsta: 'greska', poruka: PORUKA_NEUSPJELA_PRIJAVA };
}

export function natpisGumbaPrijaveOdbijene(ulaz: {
  rijec: string;
  prijavljene: ReadonlySet<string>;
  uTijeku: ReadonlySet<string>;
  limit: boolean;
}): string {
  const rijec = normalizirajRijecPrijave(ulaz.rijec);
  if (ulaz.prijavljene.has(rijec)) return TEKST_HVALA_ODBIJENU;
  if (ulaz.uTijeku.has(rijec)) return TEKST_SALJEM_ODBIJENU;
  if (ulaz.limit) return TEKST_LIMIT_ODBIJENU;
  return TEKST_PRIJAVI_ODBIJENU;
}

export async function posaljiPrijavuOdbijeneRijeci(ulaz: {
  partijaId: string;
  rijec: string;
  vecPrijavljeno: boolean;
  uTijeku: boolean;
  limit: boolean;
  posalji?: (tijelo: { partijaId: string; tip: 'za_dodavanje'; rijec: string }) => Promise<void>;
}): Promise<IshodPrijaveOdbijene> {
  const rijec = normalizirajRijecPrijave(ulaz.rijec);
  if (!rijec || !ulaz.partijaId || ulaz.vecPrijavljeno || ulaz.uTijeku || ulaz.limit) {
    return { vrsta: 'preskoceno' };
  }
  const posalji = ulaz.posalji ?? (async (tijelo) => {
    await api<{ ok: boolean }>('/prijave', {
      method: 'POST',
      body: JSON.stringify(tijelo),
    });
  });
  try {
    await posalji({ partijaId: ulaz.partijaId, tip: 'za_dodavanje', rijec });
    return { vrsta: 'prijavljeno', brojiLimit: true };
  } catch (greska) {
    if (greska instanceof ApiGreska) return ishodIzStatusaPrijave(greska.status);
    return { vrsta: 'greska', poruka: PORUKA_NEUSPJELA_PRIJAVA };
  }
}
