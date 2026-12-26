import { lokalniDatumIso, type DnevniCiljTreningaDto } from 'zajednicko';

export const KLJUC_DNEVNI_CILJ_TRENINGA = 'kaladont:trening-dnevni-cilj:v1';

export function procitajLokalniDnevniCiljTreninga(
  pohrana: Pick<Storage, 'getItem'> | null | undefined,
  sada = new Date(),
): boolean {
  if (!pohrana) return false;
  try {
    return pohrana.getItem(KLJUC_DNEVNI_CILJ_TRENINGA) === lokalniDatumIso(sada);
  } catch {
    return false;
  }
}

export function oznaciLokalniDnevniCiljTreninga(
  pohrana: Pick<Storage, 'setItem'> | null | undefined,
  sada = new Date(),
): void {
  if (!pohrana) return;
  try {
    pohrana.setItem(KLJUC_DNEVNI_CILJ_TRENINGA, lokalniDatumIso(sada));
  } catch {
    /* lokalni fallback nije uvjet za igru */
  }
}

export function dnevniCiljIspunjenZaPrikaz(ulaz: {
  serverski: DnevniCiljTreningaDto | null;
  lokalno: boolean;
}): boolean {
  return Boolean(ulaz.serverski?.ispunjen) || ulaz.lokalno;
}
