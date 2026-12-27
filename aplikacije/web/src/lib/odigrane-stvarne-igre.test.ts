import { describe, expect, it } from 'vitest';
import {
  KLJUC_STVARNIH_IGARA,
  jeKontekstStvarneZavrseneIgre,
  procitajBrojStvarnihIgara,
  zabiljeziZavrsenuStvarnuIgru,
} from './odigrane-stvarne-igre.js';

function memorija(pocetno: Record<string, string> = {}) {
  const mapa = new Map(Object.entries(pocetno));
  return {
    getItem(kljuc: string) {
      return mapa.get(kljuc) ?? null;
    },
    setItem(kljuc: string, vrijednost: string) {
      mapa.set(kljuc, vrijednost);
    },
    mapa,
  };
}

describe('odigrane stvarne igre', () => {
  it('broji javnu, trening, izazov i privatnu, ne tutorial', () => {
    expect(jeKontekstStvarneZavrseneIgre('javna')).toBe(true);
    expect(jeKontekstStvarneZavrseneIgre('trening')).toBe(true);
    expect(jeKontekstStvarneZavrseneIgre('izazov')).toBe(true);
    expect(jeKontekstStvarneZavrseneIgre('privatna')).toBe(true);
    expect(jeKontekstStvarneZavrseneIgre('tutorial')).toBe(false);
  });

  it('isti partijaId ne diže brojač drugi put', () => {
    const pohrana = memorija();
    expect(
      zabiljeziZavrsenuStvarnuIgru({
        igracId: 'igrac-1',
        partijaId: 'p1',
        kontekst: 'trening',
        pohrana,
      }),
    ).toBe(1);
    expect(
      zabiljeziZavrsenuStvarnuIgru({
        igracId: 'igrac-1',
        partijaId: 'p1',
        kontekst: 'trening',
        pohrana,
      }),
    ).toBe(1);
    expect(procitajBrojStvarnihIgara('igrac-1', pohrana)).toBe(1);
  });

  it('predaja i poraz se broje kao završena igra', () => {
    const pohrana = memorija();
    zabiljeziZavrsenuStvarnuIgru({
      igracId: 'igrac-1',
      partijaId: 'p1',
      kontekst: 'javna',
      pohrana,
    });
    zabiljeziZavrsenuStvarnuIgru({
      igracId: 'igrac-1',
      partijaId: 'p2',
      kontekst: 'javna',
      pohrana,
    });
    expect(procitajBrojStvarnihIgara('igrac-1', pohrana)).toBe(2);
  });

  it('drugi igrač ne nasljeđuje tuđi brojač', () => {
    const pohrana = memorija();
    zabiljeziZavrsenuStvarnuIgru({
      igracId: 'igrac-1',
      partijaId: 'p1',
      kontekst: 'privatna',
      pohrana,
    });
    expect(procitajBrojStvarnihIgara('igrac-2', pohrana)).toBe(0);
  });

  it('tutorial i prazan id ne mijenjaju pohranu', () => {
    const pohrana = memorija();
    expect(
      zabiljeziZavrsenuStvarnuIgru({
        igracId: 'igrac-1',
        partijaId: 'p1',
        kontekst: 'tutorial',
        pohrana,
      }),
    ).toBe(0);
    expect(pohrana.mapa.get(KLJUC_STVARNIH_IGARA)).toBeUndefined();
  });
});
