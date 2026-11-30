/**
 * #183: pregled sandučića — oznake nepročitanih ostaju tijekom posjeta;
 * trajno označavanje tek pri izlasku s doAt = trenutak ulaska.
 */

export type PorukaZaGranicuPregleda = {
  id: string;
  stvorenaAt: string;
  procitano: boolean;
};

/** Ne označavaj pročitanima ako feed nije uspješno učitan. */
export function smijeOznacitiPregledSanducicaPriIzlasku(ulaz: {
  ucitavanjeUspjelo: boolean;
  granicaUlaska: Date | null;
}): boolean {
  return ulaz.ucitavanjeUspjelo && ulaz.granicaUlaska !== null;
}

/** ISO doAt za POST /sanducic/procitano-sve nakon izlaska. */
export function granicaProcitanoNakonPregledaSanducica(trenutakUlaska: Date): string {
  return trenutakUlaska.toISOString();
}

/**
 * Poruke koje bi serverski `procitano-sve` s danim doAt označio
 * (`!procitano && stvorenaAt <= doAt`). Ostale (novije od ulaska) ostaju nepročitane.
 */
export function porukeKojeOznacavaPregled(
  poruke: PorukaZaGranicuPregleda[],
  granicaUlaska: Date,
): PorukaZaGranicuPregleda[] {
  const granicaMs = granicaUlaska.getTime();
  return poruke.filter(
    (p) => !p.procitano && new Date(p.stvorenaAt).getTime() <= granicaMs,
  );
}

export function porukeKojeOstajuNeprocitaneNakonPregleda(
  poruke: PorukaZaGranicuPregleda[],
  granicaUlaska: Date,
): PorukaZaGranicuPregleda[] {
  const oznacene = new Set(porukeKojeOznacavaPregled(poruke, granicaUlaska).map((p) => p.id));
  return poruke.filter((p) => !p.procitano && !oznacene.has(p.id));
}
