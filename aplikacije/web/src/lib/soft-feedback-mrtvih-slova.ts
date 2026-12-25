import type { RazlogEliminacije } from 'zajednicko';

const RAZLOZI_MRTVIH_SLOVA = new Set<RazlogEliminacije>([
  'mrtva_slova_baza',
  'mrtva_slova_iskoristeno',
]);

export const TEKST_SOFT_S_RIJECI = 'Ova riječ nema nastavak u rječniku.';
export const TEKST_SOFT_BEZ_RIJECI = 'Nema dostupnog nastavka u rječniku.';
export const TEKST_SOFT_UTJEHA = 'U redu je — to se dogodi i nije tvoja greška.';
export const TEKST_SOFT_PRIJAVI = 'Ako misliš da nastavak ipak postoji, prijavi riječ.';
export const TEKST_GUMB_PRIJAVI_RIJEC = 'Prijavi riječ';

export type TekstSoftFeedbackMrtvihSlova = {
  naslov: string;
  utjeha: string;
  prijava: string;
  gumb: string;
};

/** Fail-closed: nepoznat ili nevaljan broj ne tretira se kao 0. */
export function odigraneJavneZaSoftFeedback(odigraneJavne: unknown): number | null {
  if (typeof odigraneJavne !== 'number' || !Number.isFinite(odigraneJavne) || odigraneJavne < 0) {
    return null;
  }
  return Math.floor(odigraneJavne);
}

export function tekstSoftFeedbackMrtvihSlova(
  rijecUzrok: string | null | undefined,
): TekstSoftFeedbackMrtvihSlova {
  const rijec = rijecUzrok?.normalize('NFC').trim();
  return {
    naslov: rijec ? TEKST_SOFT_S_RIJECI : TEKST_SOFT_BEZ_RIJECI,
    utjeha: TEKST_SOFT_UTJEHA,
    prijava: TEKST_SOFT_PRIJAVI,
    gumb: TEKST_GUMB_PRIJAVI_RIJEC,
  };
}

export function uzrocnaRijecOsobnihMrtvihSlova(
  eliminacije: readonly { igracId: string; razlog: RazlogEliminacije; rijecUzrok?: string | null }[],
  mojIgracId: string | null | undefined,
): string | null {
  if (!mojIgracId) return null;
  const moja = eliminacije.find((zapis) => zapis.igracId === mojIgracId);
  if (!moja || !RAZLOZI_MRTVIH_SLOVA.has(moja.razlog)) return null;
  const rijec = moja.rijecUzrok?.normalize('NFC').trim();
  return rijec || null;
}

export function smijePrikazatiSoftFeedbackMrtvihSlova(ulaz: {
  prikazRutePartije: string | null | undefined;
  kontekst: string | null | undefined;
  profilSpreman: boolean;
  odigraneJavne: unknown;
  osobniRazlogMrtvihSlova: string | null | undefined;
}): boolean {
  if (ulaz.prikazRutePartije === 'rezultati' || ulaz.prikazRutePartije === 'zavrsena_info') {
    return false;
  }
  if (ulaz.prikazRutePartije !== 'aktivna' && ulaz.prikazRutePartije !== 'zavrsni_tijek') {
    return false;
  }
  if (ulaz.kontekst !== 'javna') return false;
  if (!ulaz.profilSpreman) return false;
  const n = odigraneJavneZaSoftFeedback(ulaz.odigraneJavne);
  if (n === null || n >= 3) return false;
  return Boolean(ulaz.osobniRazlogMrtvihSlova);
}
