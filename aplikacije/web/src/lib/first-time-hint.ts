/** First-time hint za zadnja 2 slova — samo prva javna Brza igra. */

export function tekstFirstTimeHinta(trazenaSlova: string): string {
  const slova = trazenaSlova.normalize('NFC').trim().toLocaleUpperCase('hr');
  return `Zadnja 2 slova su ${slova}. Upiši riječ koja počinje na ${slova}.`;
}

export function odigraneJavneJeEksplicitnaNula(odigraneJavne: unknown): boolean {
  return odigraneJavne === 0;
}

/** Stari snapshot s 0 ne smije paliti hint dok osvježenje za ovu partiju nije gotovo. */
export function profilSpremanZaFirstTimeHint(ulaz: {
  status: string | null | undefined;
  potpun: boolean | null | undefined;
  osvjezenZaPartijaId: string | null | undefined;
  partijaId: string | null | undefined;
}): boolean {
  return (
    ulaz.status === 'spreman' &&
    ulaz.potpun === true &&
    Boolean(ulaz.partijaId) &&
    ulaz.osvjezenZaPartijaId === ulaz.partijaId
  );
}

/** Nakon prekinutog forsa treba pričekati naknadni dohvat, npr. nakon promjene identiteta. */
export function trebaPricekatiNaknadniProfilZaHint(ulaz: {
  status: string | null | undefined;
  potpun: boolean | null | undefined;
}): boolean {
  return ulaz.status !== 'spreman' || ulaz.potpun !== true;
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
