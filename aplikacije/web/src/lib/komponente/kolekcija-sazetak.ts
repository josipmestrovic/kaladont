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

/** Isti sažetak dijeli kartica Zbirke i puni prikaz kolekcije. */
export function dohvatiKolekcijuSazetak(putanja: string): Promise<KolekcijaSazetak> {
  const postojeci = predmemorija.get(putanja);
  if (postojeci) return postojeci;
  const zahtjev = api<KolekcijaSazetak>(putanja).catch((greska: unknown) => {
    predmemorija.delete(putanja);
    throw greska;
  });
  predmemorija.set(putanja, zahtjev);
  return zahtjev;
}
