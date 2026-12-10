export interface RedRjeciZaSpoj {
  vrste: readonly string[];
  grupe: readonly string[];
  rucnoDodaneGrupe?: readonly string[];
}

export interface UvozZaSpoj {
  vrste: readonly string[];
  grupe: readonly string[];
}

function jedinstvenoSortirano(vrijednosti: readonly string[]): string[] {
  return [...new Set(vrijednosti)].sort();
}

/** Grupe koje je `agregirajHrLex` već složio za PROPN. Nema drugog parsera. */
export function grupeVlastitogImena(grupe: readonly string[]): string[] {
  return grupe.filter((grupa) => grupa.startsWith('vlastito_ime:'));
}

/**
 * Postojećem retku dodaje samo vrstu `vlastito_ime` i pripadne grupe iz uvoza.
 * Ručne grupe ostaju u skupu. `aktivna`, napomena i frekvencija nisu dio rezultata.
 */
export function spojiVlastitoIme(
  postojeci: RedRjeciZaSpoj,
  uvoz: UvozZaSpoj,
): { vrste: string[]; grupe: string[] } {
  return {
    vrste: jedinstvenoSortirano([...postojeci.vrste, 'vlastito_ime']),
    grupe: jedinstvenoSortirano([
      ...postojeci.grupe,
      ...grupeVlastitogImena(uvoz.grupe),
      ...(postojeci.rucnoDodaneGrupe ?? []),
    ]),
  };
}

export function trebaAzurirati(
  postojeci: { vrste: readonly string[]; grupe: readonly string[] },
  spojeno: { vrste: readonly string[]; grupe: readonly string[] },
): boolean {
  return (
    jedinstvenoSortirano(postojeci.vrste).join('\0') !== spojeno.vrste.join('\0')
    || jedinstvenoSortirano(postojeci.grupe).join('\0') !== spojeno.grupe.join('\0')
  );
}
