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

/**
 * Vanjski rub tijela desktop Entera u pikselima platna.
 * Vrhovi plamena nisu dio tijela: ono ostaje iste visine kao hladni gumb.
 */
export const DESKTOP_TIJELA_ENTERA: Record<
  PragIkonePosalji,
  { sirinaPlatna: number; visinaPlatna: number; x: number; y: number; sirina: number; visina: number }
> = {
  0: { sirinaPlatna: 512, visinaPlatna: 256, x: 55, y: 37, sirina: 406, visina: 191 },
  3: { sirinaPlatna: 1024, visinaPlatna: 512, x: 107, y: 71, sirina: 811, visina: 385 },
  6: { sirinaPlatna: 1024, visinaPlatna: 512, x: 138, y: 144, sirina: 739, visina: 339 },
  9: { sirinaPlatna: 1024, visinaPlatna: 512, x: 199, y: 128, sirina: 634, visina: 303 },
  12: { sirinaPlatna: 1024, visinaPlatna: 512, x: 119, y: 177, sirina: 774, visina: 317 },
};

/** Kutija `.ikona-posalji--desktop`: 8rem × 56px pri 16px remu. */
const DESKTOP_SIRINA_KUTIJE = 128;
const DESKTOP_VISINA_KUTIJE = 56;
/** Hladni gumb puni red od 56 px preko unutarnjeg prozirnog ruba. */
const DESKTOP_SKALA_HLADNOG = 1.3333;

export function pomakDesktopIkonePosalji(prag: PragIkonePosalji): {
  skala: number;
  pomakX: number;
  pomakY: number;
} {
  const hladno = DESKTOP_TIJELA_ENTERA[0];
  const tijelo = DESKTOP_TIJELA_ENTERA[prag];
  const visina = DESKTOP_VISINA_KUTIJE;
  const sirina = DESKTOP_SIRINA_KUTIJE;
  const skala =
    ((hladno.visina / hladno.visinaPlatna) * DESKTOP_SKALA_HLADNOG) /
    (tijelo.visina / tijelo.visinaPlatna);

  function centar(
    tijeloEntera: (typeof DESKTOP_TIJELA_ENTERA)[PragIkonePosalji],
    skalaEntera: number,
    pomakX: number,
    pomakY: number,
  ) {
    const sirinaPrikaza = visina * (tijeloEntera.sirinaPlatna / tijeloEntera.visinaPlatna);
    const odmakX = (sirina - sirinaPrikaza) / 2;
    const sredinaX =
      odmakX + ((tijeloEntera.x + tijeloEntera.sirina / 2) / tijeloEntera.sirinaPlatna) * sirinaPrikaza;
    const sredinaY = ((tijeloEntera.y + tijeloEntera.visina / 2) / tijeloEntera.visinaPlatna) * visina;
    return {
      x: sirina / 2 + (sredinaX - sirina / 2) * skalaEntera + pomakX,
      y: visina / 2 + (sredinaY - visina / 2) * skalaEntera + pomakY,
    };
  }

  const cilj = centar(hladno, DESKTOP_SKALA_HLADNOG, 0, 0);
  const trenutno = centar(tijelo, skala, 0, 0);
  return {
    skala,
    pomakX: cilj.x - trenutno.x,
    pomakY: cilj.y - trenutno.y,
  };
}

export function transformDesktopIkonePosalji(putanja: string): string | undefined {
  if (!putanja.includes('/ikone/enter-desktop')) return undefined;
  const podudaranje = putanja.match(/streak-(3|6|9|12)(?:\.|$)/);
  const prag: PragIkonePosalji = podudaranje
    ? (Number(podudaranje[1]) as PragIkonePosalji)
    : 0;
  const { skala, pomakX, pomakY } = pomakDesktopIkonePosalji(prag);
  const broj = (vrijednost: number) => Number(vrijednost.toFixed(4));
  return `translate(${broj(pomakX)}px, ${broj(pomakY)}px) scale(${broj(skala)})`;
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
