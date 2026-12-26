import type { GoalProgressIzazova, PlasmanPartije } from 'zajednicko';

export interface NearMissIzazova {
  naslov: 'Skoro!';
  poruka: string;
}

export function nearMissIzazova(ulaz: {
  uspjeh: boolean;
  reason: string | null | undefined;
  goalProgress: GoalProgressIzazova | null | undefined;
  plasmani: readonly PlasmanPartije[] | null | undefined;
  mojIgracId: string | null | undefined;
  brojIgraca: number | null | undefined;
}): NearMissIzazova | null {
  if (ulaz.uspjeh) return null;

  if (ulaz.reason === 'cilj_neispunjen' && ulaz.goalProgress) {
    const { current, required } = ulaz.goalProgress.dugeRijeci;
    if (required > 0) {
      const fali = required - current;
      if (fali === 1 || (fali === 2 && required >= 3)) {
        const rijec = fali === 1 ? 'duga riječ' : 'duge riječi';
        return {
          naslov: 'Skoro!',
          poruka: `Falilo ti je ${fali} ${rijec} (${current}/${required}).`,
        };
      }
    }
  }

  if (ulaz.reason === 'eliminiran' && (ulaz.brojIgraca === 3 || ulaz.brojIgraca === 4)) {
    const moj = ulaz.plasmani?.find((p) => p.igracId === ulaz.mojIgracId);
    if (moj?.plasman === 2) {
      return {
        naslov: 'Skoro!',
        poruka: 'Završio si drugi. Još malo do pobjede.',
      };
    }
  }

  return null;
}
