export type DijeloviTrenutneRijeci = {
  tijelo: string | null;
  zavrsetak: string | null;
};

export function podijeliTrenutnuRijec(
  rijec: string | null | undefined,
  trazenaSlova: string | null | undefined,
): DijeloviTrenutneRijeci {
  const vrijednost = rijec?.normalize('NFC') ?? '';
  if (!vrijednost) return { tijelo: null, zavrsetak: null };

  const trazeniNastavak = trazenaSlova?.normalize('NFC').trim().toLocaleLowerCase('hr-HR') ?? '';
  const zavrsetak = vrijednost.slice(-trazeniNastavak.length);
  if (
    !trazeniNastavak ||
    zavrsetak.toLocaleLowerCase('hr-HR') !== trazeniNastavak
  ) {
    return { tijelo: vrijednost, zavrsetak: null };
  }

  return {
    tijelo: vrijednost.slice(0, -trazeniNastavak.length),
    zavrsetak,
  };
}
