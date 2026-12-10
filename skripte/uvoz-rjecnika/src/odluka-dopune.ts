/** Isti prag kao `PRAG_PUNOG_RJECNIKA` u poslužitelju. CI fixture ostaje ispod. */
export const PRAG_ZA_DOPUNU_PROPN = 1_000_000;

/** Jedna oznaka za hrLex 1.3 PROPN dopunu. Ručno, samo ako je skup već potpun:
 *  INSERT INTO oznake_uvoza (kljuc) VALUES ('propn_hrlex_1_3') ON CONFLICT DO NOTHING;
 */
export const OZNAKA_DOPUNE_PROPN = 'propn_hrlex_1_3';

export type OdlukaDopunePropn = 'preskoci' | 'pokreni';

/**
 * Odluka ne gleda koliko je PROPN redaka već upisano.
 * Pola upisano i bez oznake znači nastavak; oznaka se piše tek na kraju.
 */
export function odlukaDopunePropn(ulaz: {
  brojRijeci: number;
  oznakaPostoji: boolean;
}): OdlukaDopunePropn {
  if (ulaz.brojRijeci < PRAG_ZA_DOPUNU_PROPN) return 'preskoci';
  if (ulaz.oznakaPostoji) return 'preskoci';
  return 'pokreni';
}
