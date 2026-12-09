import { api } from '$lib/api.js';

export interface KolekcijaSazetak {
  ukupnoOtkljucano: number;
  ukupnoDostupno: number;
  kolekcionarskaRazina: {
    naziv: string;
    sljedeciNaziv: string | null;
    sljedeciPrag: number | null;
    doSljedece: number | null;
  };
  kategorije: { vrsta: string; otkljucano: number; ukupno: number }[];
}

const predmemorija = new Map<string, Promise<KolekcijaSazetak>>();

/** Dijeli samo zahtjev koji je još u tijeku. Završeni sažetak se ne pamti. */
export function dohvatiKolekcijuSazetak(putanja: string): Promise<KolekcijaSazetak> {
  const postojeci = predmemorija.get(putanja);
  if (postojeci) return postojeci;
  const zahtjev = api<KolekcijaSazetak>(putanja).finally(() => {
    if (predmemorija.get(putanja) === zahtjev) predmemorija.delete(putanja);
  });
  predmemorija.set(putanja, zahtjev);
  return zahtjev;
}
