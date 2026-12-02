/**
 * Čisti helperi za kompaktni mobilni stol (C05) — samo prezentacijska logika.
 */
import { grafemi, type AvatarConfigV1 } from 'zajednicko';
import { jeValjaniIstekIsoZaMobilniPrikaz } from './timer-poteza.js';

export { jeValjaniIstekIsoZaMobilniPrikaz };

export type UlogaSjedala =
  | 'prazno'
  | 'neaktivni'
  | 'eliminiran'
  | 'aktivan-bot'
  | 'aktivan-staticki'
  | 'aktivan-timer';

export type MobilnoSjedaloPodaci = {
  igracId: string;
  nadimak: string;
  avatarId: number;
  avatarConfig: AvatarConfigV1 | null;
  avatarSlikaHash?: string | null;
  rang: string | null;
  jeGost: boolean;
  jeBot: boolean;
};

/** Broj grafema (digrafi iz zajedničkog); inače Array.from. */
export function duljinaGrafema(tekst: string): number {
  if (typeof grafemi === 'function') {
    return grafemi(tekst).length;
  }
  return Array.from(tekst).length;
}

/** Treba li bubble pune širine (duga riječ za broj sjedala). */
export function trebaSiromiBubbleRed(ulaz: {
  brojSjedala: number;
  duljinaRijeci: number;
}): boolean {
  const broj = Math.max(0, ulaz.brojSjedala);
  const prag = broj <= 2 ? 14 : broj === 3 ? 10 : 8;
  return ulaz.duljinaRijeci >= prag;
}

/**
 * Celije za grid: postojeći roster + null samo na kraju.
 * Autoritativni `sjedala` tijekom partije ostaje potpun (eliminirani se ne brišu);
 * zato se ne popunjavaju „rupe” u sredini — to bi pomaknulo preostale igrače.
 */
export function dopuniCelijeSjedala<T>(
  sjedala: readonly T[],
  brojStupaca: number,
): Array<T | null> {
  const n = Math.max(0, Math.floor(brojStupaca));
  const baza: Array<T | null> = sjedala.slice(0, n);
  while (baza.length < n) baza.push(null);
  return baza;
}

/** Uloga jednog sjedala za mobilni prikaz (timer / bot / statički / ispao / prazno). */
export function izvediUloguSjedala(ulaz: {
  eliminiran?: boolean;
  aktivan?: boolean;
  jeBot?: boolean;
  trajanjePotezaSek?: number | null;
  istekIso?: string | null;
  prazno?: boolean;
}): UlogaSjedala {
  if (ulaz.prazno) return 'prazno';
  if (ulaz.eliminiran) return 'eliminiran';
  if (ulaz.aktivan) {
    if (ulaz.jeBot) return 'aktivan-bot';
    const trajanje = ulaz.trajanjePotezaSek ?? 0;
    if (trajanje > 0 && jeValjaniIstekIsoZaMobilniPrikaz(ulaz.istekIso)) {
      return 'aktivan-timer';
    }
    return 'aktivan-staticki';
  }
  return 'neaktivni';
}
