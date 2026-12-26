import { lokalniDatumIso, type DnevniCiljTreningaDto } from 'zajednicko';

export const KLJUC_DNEVNI_CILJ_TRENINGA = 'kaladont:trening-dnevni-cilj:v1';

function kljucZaIgraca(igracId: string): string {
  return `${KLJUC_DNEVNI_CILJ_TRENINGA}:${igracId}`;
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
