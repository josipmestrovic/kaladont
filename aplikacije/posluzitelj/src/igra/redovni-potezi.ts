/** Broj razriješenih redovnih poteza po igraču. Isti token se ne broji dvaput. */

export interface BrojacRedovnihPoteza {
  brojevi: Map<string, number>;
  zadnjiToken: string | null;
  zadnjiIgracId: string | null;
}

export function noviBrojacRedovnihPoteza(): BrojacRedovnihPoteza {
  return { brojevi: new Map(), zadnjiToken: null, zadnjiIgracId: null };
}

export function zabiljeziZavrsenRedovniPotez(
  brojac: BrojacRedovnihPoteza,
  igracId: string,
  token: string,
): void {
  if (brojac.zadnjiToken === token && brojac.zadnjiIgracId === igracId) return;
  brojac.zadnjiToken = token;
  brojac.zadnjiIgracId = igracId;
  brojac.brojevi.set(igracId, (brojac.brojevi.get(igracId) ?? 0) + 1);
}

export function zavrseniRedovniPotezi(brojac: BrojacRedovnihPoteza, igracId: string | null): number {
  if (!igracId) return 0;
  return brojac.brojevi.get(igracId) ?? 0;
}
