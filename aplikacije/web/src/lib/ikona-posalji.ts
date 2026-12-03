export type VarijantaIkonePosalji = 'desktop' | 'mobilni';

export const PRAGOVI_IKONE_POSALJI = [0, 3, 6, 9, 12] as const;
export type PragIkonePosalji = (typeof PRAGOVI_IKONE_POSALJI)[number];

function segmentPutanjeIkone(varijanta: VarijantaIkonePosalji): 'desktop' | 'mobile' {
  return varijanta === 'mobilni' ? 'mobile' : 'desktop';
}

export function pragIkonePosalji(nizBezGreske: number): PragIkonePosalji {
  const niz = Number.isFinite(nizBezGreske)
    ? Math.max(0, Math.floor(nizBezGreske))
    : 0;

  for (let indeks = PRAGOVI_IKONE_POSALJI.length - 1; indeks >= 0; indeks -= 1) {
    const prag = PRAGOVI_IKONE_POSALJI[indeks];
    if (prag !== undefined && niz >= prag) return prag;
  }
  return 0;
}

export function putanjaIkonePosalji(
  varijanta: VarijantaIkonePosalji,
  nizBezGreske: number,
): string {
  const prag = pragIkonePosalji(nizBezGreske);
  const dodatak = prag === 0 ? '' : `-streak-${prag}`;
  return `/ikone/enter-${segmentPutanjeIkone(varijanta)}${dodatak}.webp`;
}

export function sljedecaPutanjaIkonePosalji(
  varijanta: VarijantaIkonePosalji,
  nizBezGreske: number,
): string | null {
  const prag = pragIkonePosalji(nizBezGreske);
  const indeks = PRAGOVI_IKONE_POSALJI.indexOf(prag);
  const sljedeciPrag = PRAGOVI_IKONE_POSALJI[indeks + 1];
  return sljedeciPrag === undefined
    ? null
    : `/ikone/enter-${segmentPutanjeIkone(varijanta)}-streak-${sljedeciPrag}.webp`;
}
