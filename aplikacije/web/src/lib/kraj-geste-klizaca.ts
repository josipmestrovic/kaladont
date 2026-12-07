/** Uzastopna očitanja bez pomaka prije nego što se gesta zaključi. */
export const UZASTOPNIH_MIRNIH_OCITANJA = 3;

/** Pomak manji od ovoga smatra se mirom, ne novim slajdom. */
export const PRAG_MIRA_SCROLLA_PX = 0.5;

export type PratiteljScrolla = {
  otkazi: () => void;
};

/**
 * Prati `scrollLeft` dok se ne umiri, pa jednom zove `onStabilno`.
 * Ne oslanja se na `scrollend` (Safari prije 26.2 ga ne šalje za smooth `scrollTo`).
 * Međupoložaji animacije ne zaključuju gestu.
 */
export function pratiKrajGesteScrolla(
  procitaj: () => number,
  onStabilno: () => void,
  zakaziOkvir: (korak: () => void) => number = (korak) => requestAnimationFrame(korak),
  otkaziOkvir: (id: number) => void = (id) => cancelAnimationFrame(id),
): PratiteljScrolla {
  let otkazano = false;
  let id = 0;
  let zadnji = procitaj();
  let mirni = 0;

  const korak = () => {
    if (otkazano) return;
    const sada = procitaj();
    if (Math.abs(sada - zadnji) <= PRAG_MIRA_SCROLLA_PX) {
      mirni += 1;
    } else {
      mirni = 0;
      zadnji = sada;
    }
    if (mirni >= UZASTOPNIH_MIRNIH_OCITANJA) {
      onStabilno();
      return;
    }
    id = zakaziOkvir(korak);
  };

  id = zakaziOkvir(korak);

  return {
    otkazi() {
      otkazano = true;
      otkaziOkvir(id);
    },
  };
}
