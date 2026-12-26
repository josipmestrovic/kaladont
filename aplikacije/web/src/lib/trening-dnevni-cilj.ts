import { lokalniDatumIso, type DnevniCiljTreningaDto } from 'zajednicko';

export const KLJUC_DNEVNI_CILJ_TRENINGA = 'kaladont:trening-dnevni-cilj:v1';
export const KLJUC_SESIJSKI_IGRAC_TRENINGA = 'kaladont:sesijski-igrac-treninga:v1';

function kljucZaIgraca(igracId: string): string {
  return `${KLJUC_DNEVNI_CILJ_TRENINGA}:${igracId}`;
}

export function zapamtiIgracIdZaAktivnuSesiju(
  pohrana: Pick<Storage, 'setItem'> | null | undefined,
  token: string | null | undefined,
  igracId: string | null | undefined,
): void {
  if (!pohrana || !token || !igracId) return;
  try {
    pohrana.setItem(KLJUC_SESIJSKI_IGRAC_TRENINGA, JSON.stringify({ token, igracId }));
  } catch {
    /* lokalni fallback nije uvjet za igru */
  }
}

export function procitajIgracIdZaAktivnuSesiju(
  pohrana: Pick<Storage, 'getItem'> | null | undefined,
  token: string | null | undefined,
): string | null {
  if (!pohrana || !token) return null;
  try {
    const sirovo = pohrana.getItem(KLJUC_SESIJSKI_IGRAC_TRENINGA);
    if (!sirovo) return null;
    const zapis = JSON.parse(sirovo) as { token?: unknown; igracId?: unknown };
    if (zapis.token !== token || typeof zapis.igracId !== 'string' || !zapis.igracId) return null;
    return zapis.igracId;
  } catch {
    return null;
  }
}

export function igracIdZaLokalniDnevniCilj(ulaz: {
  profilIgracId?: string | null;
  pohrana: Pick<Storage, 'getItem' | 'setItem'> | null | undefined;
  token: string | null | undefined;
}): string | null {
  if (ulaz.profilIgracId) {
    zapamtiIgracIdZaAktivnuSesiju(ulaz.pohrana, ulaz.token, ulaz.profilIgracId);
    return ulaz.profilIgracId;
  }
  return procitajIgracIdZaAktivnuSesiju(ulaz.pohrana, ulaz.token);
}

export function procitajLokalniDnevniCiljTreninga(
  pohrana: Pick<Storage, 'getItem'> | null | undefined,
  igracId: string | null | undefined,
  sada = new Date(),
): boolean {
  if (!pohrana || !igracId) return false;
  try {
    return pohrana.getItem(kljucZaIgraca(igracId)) === lokalniDatumIso(sada);
  } catch {
    return false;
  }
}

export function oznaciLokalniDnevniCiljTreninga(
  pohrana: Pick<Storage, 'setItem'> | null | undefined,
  igracId: string | null | undefined,
  sada = new Date(),
): void {
  if (!pohrana || !igracId) return;
  try {
    pohrana.setItem(kljucZaIgraca(igracId), lokalniDatumIso(sada));
  } catch {
    /* lokalni fallback nije uvjet za igru */
  }
}

export function dnevniCiljIspunjenZaPrikaz(ulaz: {
  serverski: DnevniCiljTreningaDto | null;
  lokalno: boolean;
}): boolean {
  // Serverski odgovor je autoritet; lokalni trag vrijedi samo kad GET nije uspio.
  if (ulaz.serverski) return ulaz.serverski.ispunjen;
  return ulaz.lokalno;
}
