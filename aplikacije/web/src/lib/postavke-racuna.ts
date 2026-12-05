export interface MogucnostiRacuna {
  imaLozinku: boolean;
  googlePovezan: boolean;
  nedavnaGoogleProvjera: boolean;
}

export interface PodaciRacunaZaPostavke {
  email: string | null;
  emailNaCekanju: string | null;
  emailPotvrdjen: boolean;
  autentikacija: MogucnostiRacuna;
}

export function dostupniDokaziRacuna(
  mogucnosti: MogucnostiRacuna,
): { lozinka: boolean; google: boolean } {
  return {
    lozinka: mogucnosti.imaLozinku,
    google:
      mogucnosti.googlePovezan
      && mogucnosti.nedavnaGoogleProvjera,
  };
}

export function tijeloDokazaRacuna(
  mogucnosti: MogucnostiRacuna,
  lozinka?: string,
): { lozinka: string } | Record<string, never> | null {
  const vrijednost = lozinka ?? '';
  if (vrijednost) return { lozinka: vrijednost };
  if (mogucnosti.googlePovezan && mogucnosti.nedavnaGoogleProvjera) return {};
  return null;
}
