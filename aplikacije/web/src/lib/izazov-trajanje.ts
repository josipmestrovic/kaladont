import type { StavkaKatalogaIzazovaDto } from 'zajednicko';

/** Gruba procjena trajanja izazova za pre-start pregled. Nije autoritativna. */
export function procijenjenoTrajanjeIzazova(kartica: Pick<
  StavkaKatalogaIzazovaDto,
  'mod' | 'turnDurationMs' | 'ciljevi'
>): { minMinute: number; maxMinute: number; tekst: string } {
  const igraci = kartica.mod === 'cetiri_igraca' ? 4 : kartica.mod === 'tri_igraca' ? 3 : 2;
  const sekundePoPotezu = Math.max(8, Math.round(kartica.turnDurationMs / 1000));
  const duge = kartica.ciljevi.dugeRijeci ?? 0;
  const minPoteza = 8 + duge * 2;
  const maxPoteza = 16 + duge * 3 + (kartica.ciljevi.bezPogreske ? 2 : 0);
  const minMinute = Math.max(1, Math.round((minPoteza * igraci * sekundePoPotezu) / 60 / 2));
  const maxMinute = Math.max(minMinute + 1, Math.round((maxPoteza * igraci * sekundePoPotezu) / 60 / 2));
  return {
    minMinute,
    maxMinute,
    tekst: `oko ${minMinute}–${maxMinute} min`,
  };
}
