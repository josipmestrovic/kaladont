import type { RazlogEliminacije } from 'zajednicko';

const RAZLOZI_MRTVIH_SLOVA = new Set<RazlogEliminacije>([
  'mrtva_slova_baza',
  'mrtva_slova_iskoristeno',
]);

/** Osobna poruka samo za igrača koji je ispao jer nastavak ne postoji. */
export function osobnaPorukaMrtvihSlova(
  eliminacije: readonly { igracId: string; razlog: RazlogEliminacije; rijecUzrok?: string | null }[],
  mojIgracId: string | null | undefined,
): string | null {
  if (!mojIgracId) return null;
  const moja = eliminacije.find((zapis) => zapis.igracId === mojIgracId);
  if (!moja || !RAZLOZI_MRTVIH_SLOVA.has(moja.razlog)) return null;
  const rijec = moja.rijecUzrok?.normalize('NFC').trim();
  if (!rijec) return 'ISPAO SI JER NE POSTOJI NASTAVAK';
  return `ISPAO SI JER NE POSTOJI NASTAVAK NA ${rijec.toLocaleUpperCase('hr-HR')}`;
}
