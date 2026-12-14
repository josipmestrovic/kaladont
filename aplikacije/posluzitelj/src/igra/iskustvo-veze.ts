/**
 * Razina u redu, sobi i na stolu čita se iz iskustva na živoj vezi.
 * Handshake ga postavi jednom; nakon partije treba upisati ukupno iz baze.
 */

export function zapamtiIskustvoVeze(
  veza: { data: { iskustvoUkupno?: number } } | null | undefined,
  iskustvoUkupno: number | undefined,
): void {
  if (!veza || typeof iskustvoUkupno !== 'number' || !Number.isFinite(iskustvoUkupno)) return;
  veza.data.iskustvoUkupno = iskustvoUkupno;
}

/**
 * Završni zbroj za vezu. `ukupnoNakonMisija` već uključuje partijski i misijski XP.
 * Bez misija, `dodatniXp` je npr. XP izazova koji ide na zbroj nakon riječi.
 */
export function konacnoIskustvoZaVezu(
  ukupnoNakonMisija: number | undefined,
  ukupnoNakonRijeci: number | undefined,
  dodatniXp = 0,
): number | undefined {
  if (typeof ukupnoNakonMisija === 'number' && Number.isFinite(ukupnoNakonMisija)) return ukupnoNakonMisija;
  if (typeof ukupnoNakonRijeci !== 'number' || !Number.isFinite(ukupnoNakonRijeci)) return undefined;
  const dodatak = typeof dodatniXp === 'number' && Number.isFinite(dodatniXp) ? dodatniXp : 0;
  return ukupnoNakonRijeci + dodatak;
}
