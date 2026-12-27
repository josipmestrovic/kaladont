/**
 * Lokalni brojač završenih stvarnih igara za onboarding CTA (#327, #322).
 * Tutorial se ne broji. Upis je idempotentan po `igracId` + `partijaId`.
 */

export const KLJUC_STVARNIH_IGARA = 'kaladont_stvarne_igre_v1';
const MAX_PARTIJA_IDEVA = 40;

export type KontekstStvarneZavrseneIgre = 'javna' | 'privatna' | 'trening' | 'izazov';

export type PohranaStvarnihIgaraV1 = {
  verzija: 1;
  igracId: string;
  broj: number;
  partijaIdovi: string[];
};

interface PohranaCitanja {
  getItem(kljuc: string): string | null;
}

interface PohranaPisanja {
  setItem(kljuc: string, vrijednost: string): void;
}

export function jeKontekstStvarneZavrseneIgre(
  kontekst: string | null | undefined,
): kontekst is KontekstStvarneZavrseneIgre {
  return kontekst === 'javna'
    || kontekst === 'privatna'
    || kontekst === 'trening'
    || kontekst === 'izazov';
}

function pohranaCitanja(
  pohrana: Pick<PohranaCitanja, 'getItem'> | null | undefined,
): Pick<PohranaCitanja, 'getItem'> | null {
  if (pohrana) return pohrana;
  if (typeof localStorage === 'undefined') return null;
  return localStorage;
}

function pohranaPisanja(
  pohrana: Pick<PohranaPisanja, 'setItem'> | null | undefined,
): Pick<PohranaPisanja, 'setItem'> | null {
  if (pohrana) return pohrana;
  if (typeof localStorage === 'undefined') return null;
  return localStorage;
}

function praznaPohrana(igracId: string): PohranaStvarnihIgaraV1 {
  return { verzija: 1, igracId, broj: 0, partijaIdovi: [] };
}

export function procitajPohranuStvarnihIgara(
  igracId: string,
  pohrana?: Pick<PohranaCitanja, 'getItem'> | null,
): PohranaStvarnihIgaraV1 {
  const izvor = pohranaCitanja(pohrana);
  if (!izvor || !igracId) return praznaPohrana(igracId);
  try {
    const sirovo = izvor.getItem(KLJUC_STVARNIH_IGARA);
    if (!sirovo) return praznaPohrana(igracId);
    const parsed = JSON.parse(sirovo) as Partial<PohranaStvarnihIgaraV1>;
    if (parsed?.verzija !== 1 || parsed.igracId !== igracId) return praznaPohrana(igracId);
    const partijaIdovi = Array.isArray(parsed.partijaIdovi)
      ? parsed.partijaIdovi.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [];
    const broj = typeof parsed.broj === 'number' && Number.isFinite(parsed.broj)
      ? Math.max(0, Math.floor(parsed.broj))
      : partijaIdovi.length;
    return { verzija: 1, igracId, broj, partijaIdovi };
  } catch {
    return praznaPohrana(igracId);
  }
}

export function procitajBrojStvarnihIgara(
  igracId: string | null | undefined,
  pohrana?: Pick<PohranaCitanja, 'getItem'> | null,
): number {
  if (!igracId) return 0;
  return procitajPohranuStvarnihIgara(igracId, pohrana).broj;
}

/** Zabilježi završetak; isti `partijaId` ne diže brojač drugi put. */
export function zabiljeziZavrsenuStvarnuIgru(ulaz: {
  igracId: string | null | undefined;
  partijaId: string | null | undefined;
  kontekst: string | null | undefined;
  pohrana?: (PohranaCitanja & PohranaPisanja) | null;
}): number {
  if (!ulaz.igracId || !ulaz.partijaId || !jeKontekstStvarneZavrseneIgre(ulaz.kontekst)) {
    return procitajBrojStvarnihIgara(ulaz.igracId, ulaz.pohrana);
  }
  const citanje = pohranaCitanja(ulaz.pohrana);
  const pisanje = pohranaPisanja(ulaz.pohrana);
  const trenutna = procitajPohranuStvarnihIgara(ulaz.igracId, citanje);
  if (trenutna.partijaIdovi.includes(ulaz.partijaId)) return trenutna.broj;
  const partijaIdovi = [...trenutna.partijaIdovi, ulaz.partijaId].slice(-MAX_PARTIJA_IDEVA);
  const sljedeca: PohranaStvarnihIgaraV1 = {
    verzija: 1,
    igracId: ulaz.igracId,
    broj: trenutna.broj + 1,
    partijaIdovi,
  };
  if (!pisanje) return sljedeca.broj;
  try {
    pisanje.setItem(KLJUC_STVARNIH_IGARA, JSON.stringify(sljedeca));
  } catch {
    /* lokalni brojač nije uvjet za prikaz rezultata */
  }
  return sljedeca.broj;
}
