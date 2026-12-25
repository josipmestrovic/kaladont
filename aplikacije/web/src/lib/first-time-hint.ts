/** First-time hint za zadnja 2 slova — samo prva javna Brza igra. */

export function tekstFirstTimeHinta(trazenaSlova: string): string {
  const slova = trazenaSlova.normalize('NFC').trim().toLocaleUpperCase('hr');
  return `Zadnja 2 slova su ${slova}. Upiši riječ koja počinje na ${slova}.`;
}

export function odigraneJavneJeEksplicitnaNula(odigraneJavne: unknown): boolean {
  return odigraneJavne === 0;
}

export function smijePrikazatiFirstTimeHint(ulaz: {
  prikazRutePartije: string | null | undefined;
  gameplayZavrsen: boolean;
  kontekst: string | null | undefined;
  profilSpreman: boolean;
  odigraneJavne: unknown;
  lokalniPrihvatioRijec: boolean;
  prviLokalniPotezZavrsenBezRijeci: boolean;
  trazenaSlova: string | null | undefined;
}): boolean {
  if (ulaz.prikazRutePartije !== 'aktivna' || ulaz.gameplayZavrsen) return false;
  if (ulaz.kontekst !== 'javna') return false;
  if (!ulaz.profilSpreman) return false;
  if (!odigraneJavneJeEksplicitnaNula(ulaz.odigraneJavne)) return false;
  if (ulaz.lokalniPrihvatioRijec) return false;
  if (ulaz.prviLokalniPotezZavrsenBezRijeci) return false;
  const slova = ulaz.trazenaSlova?.normalize('NFC').trim() ?? '';
  return slova.length > 0;
}

export function kljucGasenjaFirstTimeHinta(partijaId: string): string {
  return `kaladont-first-time-hint:${partijaId}`;
}
