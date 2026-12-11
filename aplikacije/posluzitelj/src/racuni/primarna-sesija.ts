/**
 * Odabir sesije kad zahtjev nosi i Bearer i kolačić.
 * Ostatak aplikacije Beareru daje prednost i ne tretira drugi kolačić kao grešku.
 * Ovdje nema pristupa bazi: pozivatelj već donosi razriješene sesije.
 */

export interface OpisSesijaZaLog {
  brojSesija: number;
  vrste: string[];
  /** Razriješene sesije, redom: podudaraju li se s Bearerom ili dolaze iz kolačića. */
  izvori: Array<'bearer' | 'kolacic'>;
  imaBearer: boolean;
  imaKolacic: boolean;
}

export function odrediPrimarnuSesiju<T extends { token: string }>(
  sesije: readonly T[],
  bearerToken: string | null,
): T | null {
  // Prisutan Bearer se ne zamjenjuje kolačićem, čak i kad je Bearer nevaljan.
  if (bearerToken) {
    return sesije.find((sesija) => sesija.token === bearerToken) ?? null;
  }
  return sesije.length === 1 ? sesije[0]! : null;
}

export function trebaUklonitiDrugiSesijskiKolacic(
  kolacic: string | null | undefined,
  primarniToken: string,
): boolean {
  return typeof kolacic === 'string' && kolacic.length > 0 && kolacic !== primarniToken;
}

/** Briše kolačić samo kad je to baš sesija koja se odjavljuje, ne novija sesija druge kartice. */
export function trebaObrisatiKolacicOdjave(
  opozvaniToken: string | null,
  kolacic: string | null | undefined,
): boolean {
  return typeof opozvaniToken === 'string'
    && opozvaniToken.length > 0
    && typeof kolacic === 'string'
    && kolacic === opozvaniToken;
}

export function opisSesijaZaLog(
  sesije: readonly { token: string; vrsta: string }[],
  bearerToken: string | null,
  kolacic: string | null,
): OpisSesijaZaLog {
  return {
    brojSesija: sesije.length,
    vrste: sesije.map((sesija) => sesija.vrsta),
    izvori: sesije.map((sesija) =>
      bearerToken !== null && sesija.token === bearerToken ? 'bearer' : 'kolacic',
    ),
    imaBearer: Boolean(bearerToken),
    imaKolacic: Boolean(kolacic),
  };
}
