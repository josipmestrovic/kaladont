export type CursorKolekcije = { rijec: string; kljuc?: string };

export interface StavkaKolekcije {
  kljuc: string;
  rijec: string;
}

export interface StranicaKolekcije {
  rijeci: string[];
  imaJos: boolean;
  sljedeciCursor: CursorKolekcije | null;
}

function usporediHr(lijevo: string, desno: string): number {
  return lijevo.localeCompare(desno, 'hr');
}

function jeNakonCursora(stavka: StavkaKolekcije, cursor: CursorKolekcije): boolean {
  const rijeci = usporediHr(stavka.rijec, cursor.rijec);
  if (rijeci !== 0) return rijeci > 0;
  if (!cursor.kljuc) return false;
  return usporediHr(stavka.kljuc, cursor.kljuc) > 0;
}

/** Stranica jedinstvenih kolekcijskih stavki. Poredak: hrvatska riječ, zatim ključ. */
export function stranicaKolekcije(
  stavke: readonly StavkaKolekcije[],
  limit: number,
  cursor: CursorKolekcije | null,
): StranicaKolekcije {
  const poredane = [...stavke].sort((a, b) => {
    const rijeci = usporediHr(a.rijec, b.rijec);
    return rijeci !== 0 ? rijeci : usporediHr(a.kljuc, b.kljuc);
  });
  const filtrirane = cursor ? poredane.filter((stavka) => jeNakonCursora(stavka, cursor)) : poredane;
  const stranica = filtrirane.slice(0, limit + 1);
  const imaJos = stranica.length > limit;
  const prikazane = imaJos ? stranica.slice(0, limit) : stranica;
  const zadnja = prikazane.at(-1);
  return {
    rijeci: prikazane.map((stavka) => stavka.rijec),
    imaJos,
    sljedeciCursor: imaJos && zadnja ? { rijec: zadnja.rijec, kljuc: zadnja.kljuc } : null,
  };
}
