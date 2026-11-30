/**
 * Feature flag: najava prvog igrača na početku partije i svake nove runde (#188).
 *
 * Jedna konfiguracijska točka. Promjena: uredi `NAJAVA_PRVOG_IGRACA` (i/ili gate po
 * okruženju), rebuild + redeploy weba. Nema korisničke postavke. ADR-012: gate po
 * runtime `okruzenje` (ne hostname / VITE_ pečen u build).
 *
 * Produkcija ostaje isključena dok vlasnik ne odobri uključivanje.
 */
export const NAJAVA_PRVOG_IGRACA = true;

/** Uključeno na development/staging kad je centralni flag true; produkcija off. */
export function najavaPrvogIgracaUkljucena(okruzenje: string): boolean {
  if (!NAJAVA_PRVOG_IGRACA) return false;
  return okruzenje === 'development' || okruzenje === 'staging';
}

/** Gate za mount najave: flag + ≥2 aktivna + partija nije završena. */
export function trebaPrikazatiNajavuPrvogIgraca(ulaz: {
  okruzenje: string;
  brojAktivnih: number;
  zavrsena?: boolean;
}): boolean {
  if (!najavaPrvogIgracaUkljucena(ulaz.okruzenje)) return false;
  if (ulaz.zavrsena) return false;
  return ulaz.brojAktivnih >= 2;
}

/** Copy: „Ti igraš prvi!” ili „{nadimak} igra prvi”. */
export function tekstNajavePrvogIgraca(ulaz: {
  igracId: string;
  mojIgracId: string | null | undefined;
  nadimak: string;
}): string {
  if (ulaz.mojIgracId && ulaz.igracId === ulaz.mojIgracId) return 'Ti igraš prvi!';
  return `${ulaz.nadimak} igra prvi`;
}
