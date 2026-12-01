/**
 * Lokalni vizualni diff članova privatnog lobbyja.
 * Ne dira poslovno stanje sobe — samo skup igracId.
 */
export type IshodClanDiffa = {
  /** Nova baseline nakon obrade. */
  baseline: Set<string>;
  /** ID-evi stvarno novih članova (prazno na prvom snapshotu). */
  noviIds: string[];
  /** True ako je ovo prvi autoritativni snapshot ciklusa. */
  jePrviSnapshot: boolean;
};

export function obradiClanDiff(
  prethodnaBaseline: Set<string> | null,
  trenutniIds: Iterable<string>,
): IshodClanDiffa {
  const trenutni = new Set(trenutniIds);

  if (prethodnaBaseline === null) {
    return {
      baseline: trenutni,
      noviIds: [],
      jePrviSnapshot: true,
    };
  }

  const noviIds: string[] = [];
  for (const id of trenutni) {
    if (!prethodnaBaseline.has(id)) noviIds.push(id);
  }

  return {
    baseline: trenutni,
    noviIds,
    jePrviSnapshot: false,
  };
}
