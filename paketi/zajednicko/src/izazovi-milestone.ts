/**
 * Milestone nagrade Izazova na 15 / 30 / 45 / 60 jedinstvenih aktivnih završetaka.
 */
import {
  dostupnostIzazova,
  jeIdIzazova,
  KATALOG_IZAZOVA,
  type IdIzazova,
} from './izazovi.js';

export const PRAGOVI_MILESTONE_IZAZOVA = [15, 30, 45, 60] as const;
export type PragMilestoneIzazova = (typeof PRAGOVI_MILESTONE_IZAZOVA)[number];

export const XP_MILESTONE_IZAZOVA: Readonly<Record<PragMilestoneIzazova, number>> = {
  15: 250,
  30: 600,
  45: 1200,
  60: 2500,
};

export const NAZIVI_MILESTONE_IZAZOVA: Readonly<Record<PragMilestoneIzazova, string>> = {
  15: '15 izazova',
  30: '30 izazova',
  45: '45 izazova',
  60: 'Svih 60',
};

export function jePragMilestoneIzazova(vrijednost: unknown): vrijednost is PragMilestoneIzazova {
  return (
    typeof vrijednost === 'number'
    && (PRAGOVI_MILESTONE_IZAZOVA as readonly number[]).includes(vrijednost)
  );
}

/** Broj jedinstvenih aktivnih završetaka; stari IZ* ID-jevi se zanemaruju. */
export function brojJedinstvenihZavrsenihIzazova(zavrseni: ReadonlySet<string>): number {
  let n = 0;
  for (const id of zavrseni) {
    if (jeIdIzazova(id)) n += 1;
  }
  return n;
}

export function pragoviMilestoneZaBroj(broj: number): PragMilestoneIzazova[] {
  return PRAGOVI_MILESTONE_IZAZOVA.filter((prag) => broj >= prag);
}

export interface StavkaMilestoneIzazovaDto {
  prag: PragMilestoneIzazova;
  osvojeno: boolean;
  awardedXp: number | null;
  naziv: string;
}

export function izgradiMilestoneNagradeDto(
  osvojeno: ReadonlyMap<number, number>,
): StavkaMilestoneIzazovaDto[] {
  return PRAGOVI_MILESTONE_IZAZOVA.map((prag) => ({
    prag,
    osvojeno: osvojeno.has(prag),
    awardedXp: osvojeno.get(prag) ?? null,
    naziv: NAZIVI_MILESTONE_IZAZOVA[prag],
  }));
}

/** ID-jevi izazova sa statusom `dostupan`. */
export function idEviDostupnihIzazova(zavrseni: ReadonlySet<string>): IdIzazova[] {
  return KATALOG_IZAZOVA
    .filter((d) => dostupnostIzazova(d, zavrseni).status === 'dostupan')
    .map((d) => d.id);
}

/** Izazovi koji su postali dostupni nakon novog završetka. */
export function novoOtkljucaniIzazovi(
  zavrseniPrije: ReadonlySet<string>,
  zavrseniPoslije: ReadonlySet<string>,
): IdIzazova[] {
  const prije = new Set(idEviDostupnihIzazova(zavrseniPrije));
  return idEviDostupnihIzazova(zavrseniPoslije).filter((id) => !prije.has(id));
}
