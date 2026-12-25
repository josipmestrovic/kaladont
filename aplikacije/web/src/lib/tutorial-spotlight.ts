/** Geometrija tutorial spotlighta: rupa oko cilja i kartica koja ga ne prekriva. */

export type Pravokutnik = {
  top: number;
  left: number;
  width: number;
  height: number;
};

export type OkvirSpotlighta = Pravokutnik & { spreman: boolean };

export type ViewportSpotlighta = {
  width: number;
  height: number;
};

const PRAZAN_OKVIR: OkvirSpotlighta = {
  top: 0,
  left: 0,
  width: 0,
  height: 0,
  spreman: false,
};

export function okvirIzPravokutnika(
  rect: Pravokutnik,
  viewport: ViewportSpotlighta,
  pad = 8,
): OkvirSpotlighta {
  if (rect.width <= 0 || rect.height <= 0 || viewport.width <= 0 || viewport.height <= 0) {
    return PRAZAN_OKVIR;
  }
  // Padding smije ići do ruba viewporta, ali rupa mora i dalje pokriti cijeli cilj.
  const top = Math.max(0, rect.top - pad);
  const left = Math.max(0, rect.left - pad);
  const desno = Math.min(viewport.width, rect.left + rect.width + pad);
  const dno = Math.min(viewport.height, rect.top + rect.height + pad);
  const width = desno - left;
  const height = dno - top;
  if (width <= 0 || height <= 0) return PRAZAN_OKVIR;
  return { top, left, width, height, spreman: true };
}

export function pravokutniciSePreklapaju(a: Pravokutnik, b: Pravokutnik, razmak = 0): boolean {
  return !(
    a.left + a.width + razmak <= b.left ||
    b.left + b.width + razmak <= a.left ||
    a.top + a.height + razmak <= b.top ||
    b.top + b.height + razmak <= a.top
  );
}

/**
 * Ako centrirana kartica ne dira rupu, vrati null (ostaje CSS sredina).
 * Inače stavi karticu ispod ili iznad rupe, bez preklapanja kad ima mjesta.
 */
export function odrediPolozajKarticeUzCilj(ulaz: {
  kartica: { width: number; height: number };
  okvir: OkvirSpotlighta;
  viewport: ViewportSpotlighta;
  margina?: number;
  razmak?: number;
  /** Unos na mobitelu: kartica mora ostati iznad riječi i polja. */
  preferirajIznad?: boolean;
}): { top: number; left: number } | null {
  if (!ulaz.okvir.spreman) return null;
  const margina = ulaz.margina ?? 16;
  const razmak = ulaz.razmak ?? 12;
  const sirina = ulaz.kartica.width;
  const visina = ulaz.kartica.height;
  const left = Math.max(margina, (ulaz.viewport.width - sirina) / 2);
  const sredina: Pravokutnik = {
    top: Math.max(margina, (ulaz.viewport.height - visina) / 2),
    left,
    width: sirina,
    height: visina,
  };
  const razmakIznad = ulaz.preferirajIznad ? Math.max(razmak, 16) : razmak;
  const iznad = ulaz.okvir.top - razmakIznad - visina;
  if (ulaz.preferirajIznad) {
    if (iznad >= margina) return { top: iznad, left };
    return { top: margina, left };
  }
  if (!pravokutniciSePreklapaju(sredina, ulaz.okvir, razmak)) return null;

  const ispod = ulaz.okvir.top + ulaz.okvir.height + razmak;
  if (ispod + visina <= ulaz.viewport.height - margina) {
    return { top: ispod, left };
  }
  if (iznad >= margina) {
    return { top: iznad, left };
  }

  const prostorGore = ulaz.okvir.top - margina;
  const prostorDolje = ulaz.viewport.height - (ulaz.okvir.top + ulaz.okvir.height) - margina;
  if (prostorDolje >= prostorGore) {
    return { top: Math.max(margina, ulaz.viewport.height - margina - visina), left };
  }
  return { top: margina, left };
}

export function spojiBliskeOkvire(okviri: OkvirSpotlighta[], maxRazmak = 48): OkvirSpotlighta[] {
  const spremni = okviri.filter((o) => o.spreman).sort((a, b) => a.top - b.top || a.left - b.left);
  const spojeni: OkvirSpotlighta[] = [];
  for (const okvir of spremni) {
    const zadnji = spojeni.at(-1);
    if (!zadnji) {
      spojeni.push({ ...okvir });
      continue;
    }
    const razmak = okvir.top - (zadnji.top + zadnji.height);
    if (razmak <= maxRazmak) {
      const unija = unijaPravokutnika([zadnji, okvir]);
      if (unija) spojeni[spojeni.length - 1] = { ...unija, spreman: true };
      continue;
    }
    spojeni.push({ ...okvir });
  }
  return spojeni;
}

export function unijaPravokutnika(pravokutnici: Pravokutnik[]): Pravokutnik | null {
  const vidljivi = pravokutnici.filter((r) => r.width > 0 && r.height > 0);
  if (vidljivi.length === 0) return null;
  const top = Math.min(...vidljivi.map((r) => r.top));
  const left = Math.min(...vidljivi.map((r) => r.left));
  const desno = Math.max(...vidljivi.map((r) => r.left + r.width));
  const dno = Math.max(...vidljivi.map((r) => r.top + r.height));
  return { top, left, width: desno - left, height: dno - top };
}

export type StrelicaSpotlighta = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

/** Strelica od ruba kartice do središta ciljne tipke. */
export function odrediStrelicuDoCilja(ulaz: {
  kartica: Pravokutnik;
  cilj: Pravokutnik;
}): StrelicaSpotlighta | null {
  if (ulaz.kartica.width <= 0 || ulaz.kartica.height <= 0) return null;
  if (ulaz.cilj.width <= 0 || ulaz.cilj.height <= 0) return null;
  const ciljX = ulaz.cilj.left + ulaz.cilj.width / 2;
  const ciljY = ulaz.cilj.top + ulaz.cilj.height / 2;
  const karticaSredinaX = ulaz.kartica.left + ulaz.kartica.width / 2;
  const karticaSredinaY = ulaz.kartica.top + ulaz.kartica.height / 2;
  const dx = ciljX - karticaSredinaX;
  const dy = ciljY - karticaSredinaY;
  if (dx === 0 && dy === 0) return null;
  const polaSirine = ulaz.kartica.width / 2;
  const polaVisine = ulaz.kartica.height / 2;
  const skalaX = dx === 0 ? Number.POSITIVE_INFINITY : polaSirine / Math.abs(dx);
  const skalaY = dy === 0 ? Number.POSITIVE_INFINITY : polaVisine / Math.abs(dy);
  const skala = Math.min(skalaX, skalaY);
  const x1 = karticaSredinaX + dx * skala;
  const y1 = karticaSredinaY + dy * skala;
  const duljina = Math.hypot(ciljX - x1, ciljY - y1) || 1;
  const odmak = Math.min(18, Math.max(10, Math.min(ulaz.cilj.width, ulaz.cilj.height) / 2));
  return {
    x1,
    y1,
    x2: ciljX - ((ciljX - x1) / duljina) * odmak,
    y2: ciljY - ((ciljY - y1) / duljina) * odmak,
  };
}

export function prviVidljiviElement(
  korijen: ParentNode,
  selektor: string,
): HTMLElement | null {
  for (const cvor of korijen.querySelectorAll(selektor)) {
    if (!(cvor instanceof HTMLElement) || !cvor.isConnected) continue;
    const rect = cvor.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return cvor;
  }
  return null;
}

export function vidljiviElementi(korijen: ParentNode, selektori: string[]): HTMLElement[] {
  const nadjeni: HTMLElement[] = [];
  for (const selektor of selektori) {
    const el = prviVidljiviElement(korijen, selektor);
    if (el) nadjeni.push(el);
  }
  return nadjeni;
}
