export type NacinPuneVerzije = 'href' | 'reload';

/**
 * Kad je deploy ostavio staru verziju u pregledniku, sljedeća navigacija
 * ide punim učitavanjem. Isti dokument (npr. pushState) ne prekida igru.
 * Popstate je URL već promijenio, pa dodjela `location.href` ne učitava ponovo.
 */
export function nacinPuneVerzije(ulaz: {
  novaVerzija: boolean;
  willUnload: boolean;
  tip: string;
  odrediste: string | undefined;
  trenutno: string | undefined;
}): NacinPuneVerzije | null {
  if (!ulaz.novaVerzija || ulaz.willUnload || !ulaz.odrediste) return null;
  if (ulaz.trenutno && bezOznake(ulaz.odrediste) === bezOznake(ulaz.trenutno)) return null;
  return ulaz.tip === 'popstate' ? 'reload' : 'href';
}

export type AkcijaPuneVerzije =
  | { vrsta: 'href'; href: string; zamijeni: boolean }
  | { vrsta: 'reload' };

let navigacijaOtkazana = false;

/** Poziva se prije ostalih beforeNavigate handlera i pamti cancel() odmah, ne u microtasku. */
export function umotajOtkazNavigacije(nav: { cancel: () => void }): void {
  navigacijaOtkazana = false;
  const izvorni = nav.cancel.bind(nav);
  nav.cancel = () => {
    navigacijaOtkazana = true;
    izvorni();
  };
}

export function jeNavigacijaOtkazana(): boolean {
  return navigacijaOtkazana;
}

/**
 * Otkazan izlazak ne smije učitati stranicu.
 * Povratak koji bi SPA-om otišao na naslovnicu ide punim učitavanjem `/`,
 * jer stari chunkovi mogu pasti prije afterNavigate.
 */
export function akcijaPuneVerzije(ulaz: {
  nacin: NacinPuneVerzije | null;
  otkazano: boolean;
  povratakNaNaslovnicu: boolean;
  href: string;
}): AkcijaPuneVerzije | null {
  if (!ulaz.nacin || ulaz.otkazano || !ulaz.href) return null;
  if (ulaz.povratakNaNaslovnicu) {
    // replace, ne push: Back ne smije vratiti rutu koju je zaštita maknula.
    return { vrsta: 'href', href: new URL('/', ulaz.href).href, zamijeni: true };
  }
  if (ulaz.nacin === 'reload') return { vrsta: 'reload' };
  return { vrsta: 'href', href: ulaz.href, zamijeni: false };
}

function bezOznake(href: string): string {
  try {
    const url = new URL(href);
    url.hash = '';
    return url.href;
  } catch {
    return href.split('#')[0] ?? href;
  }
}
