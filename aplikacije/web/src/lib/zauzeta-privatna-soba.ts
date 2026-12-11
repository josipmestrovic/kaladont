/**
 * Kad nova igra naiđe na članstvo u privatnoj sobi (#292):
 * jedan dijalog, pa izlazak i točno jedan nastavak prvotne akcije.
 */

let nastavak: (() => void) | null = null;
let otvoren = false;
let potvrdaUTijeku = false;
const slusatelji = new Set<() => void>();

function objavi(): void {
  for (const slusatelj of slusatelji) slusatelj();
}

export function jeDijalogZauzeteSobeOtvoren(): boolean {
  return otvoren;
}

export function pretplatiDijalogZauzeteSobe(slusatelj: () => void): () => void {
  slusatelji.add(slusatelj);
  return () => {
    slusatelji.delete(slusatelj);
  };
}

export function zabiljeziNastavakNakonSobe(akcija: () => void): void {
  nastavak = akcija;
}

export function ponistiNastavakNakonSobe(): void {
  if (otvoren || potvrdaUTijeku) return;
  nastavak = null;
}

export function obavijestOZauzetojSobi(): void {
  if (!nastavak || otvoren) return;
  otvoren = true;
  objavi();
}

export function zatvoriDijalogZauzeteSobe(): void {
  if (potvrdaUTijeku) return;
  otvoren = false;
  nastavak = null;
  objavi();
}

export function potvrdiIzlazakIzZauzeteSobe(emitirajIzlazak: () => void): void {
  if (potvrdaUTijeku || !otvoren) return;
  potvrdaUTijeku = true;
  const akcija = nastavak;
  nastavak = null;
  otvoren = false;
  objavi();
  try {
    emitirajIzlazak();
    akcija?.();
  } finally {
    potvrdaUTijeku = false;
  }
}
