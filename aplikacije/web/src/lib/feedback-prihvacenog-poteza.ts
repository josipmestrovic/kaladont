/**
 * Autoritativni feedback lokalnog autora iz jednog potez:prihvacen payloada (#189).
 * Ne čita globalno stanje naknadno i ne spaja događaje timeoutom.
 */
import {
  sastaviToastNagradePoteza,
  type NagradaZaRijec,
  type OtkljucavanjeRijeci,
  type SadrzajToastaNagrade,
  type StavkaIskustva,
} from 'zajednicko';

export type FeedbackPrihvacenogPoteza = {
  dogadajId: string;
  sadrzaj: SadrzajToastaNagrade;
};

export function izracunajFeedbackPrihvacenogPoteza(ulaz: {
  mojPotez: boolean;
  dozvvoliJednokratniEfekt: boolean;
  dogadajId: string | null | undefined;
  rijec?: string | null;
  pravila?: string | null;
  nagrada: NagradaZaRijec | null | undefined;
  iskustvo: readonly StavkaIskustva[] | null | undefined;
  otkljucavanje: OtkljucavanjeRijeci | null | undefined;
}): FeedbackPrihvacenogPoteza | null {
  if (!ulaz.mojPotez || !ulaz.dozvvoliJednokratniEfekt) return null;
  if (!ulaz.dogadajId) return null;
  const sadrzaj = sastaviToastNagradePoteza({
    rijec: ulaz.rijec ?? null,
    pravila: ulaz.pravila ?? null,
    nagrada: ulaz.nagrada ?? null,
    otkljucavanje: ulaz.otkljucavanje ?? null,
    stavke: ulaz.iskustvo ?? [],
  });
  if (!sadrzaj) return null;
  return { dogadajId: ulaz.dogadajId, sadrzaj };
}
