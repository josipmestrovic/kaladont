/**
 * Tutorial „aha”: prva igriva Pool 1 riječ na trenutačni prefiks
 * koja nakon odigravanja ostavlja mrtva slova (sljedeći igrač ispada).
 */
import {
  odrediRazlogMrtvihSlova,
  validirajPotez,
  zadnjaDva,
  type RjecnikSucelje,
  type VrstaRijeci,
} from 'zajednicko';

export function nadjiTutorialPrilikuPool1(ulaz: {
  prefiks: string;
  kandidati: readonly string[];
  iskoristeneGrupe: ReadonlySet<string>;
  dopusteneVrste?: ReadonlySet<VrstaRijeci>;
  rjecnik: RjecnikSucelje;
}): string | null {
  const prefiks = ulaz.prefiks.normalize('NFC').trim().toLowerCase();
  if (!prefiks) return null;

  const poredani = [...ulaz.kandidati]
    .map((rijec) => rijec.normalize('NFC').trim().toLowerCase())
    .filter((rijec, indeks, sve) => rijec.length > 0 && sve.indexOf(rijec) === indeks)
    .sort((a, b) => a.localeCompare(b, 'hr'));

  for (const rijec of poredani) {
    const provjera = validirajPotez({
      rijec,
      trazenaSlova: prefiks,
      iskoristeneGrupe: ulaz.iskoristeneGrupe,
      potrosioGrupu: new Map(),
      dopusteneVrste: ulaz.dopusteneVrste,
      rjecnik: ulaz.rjecnik,
    });
    if (!provjera.valjano) continue;

    const zavrsetak = zadnjaDva(rijec);
    // „ka” nije mrtvo slovo: sljedeći igrač odgovara s kaladont.
    if (zavrsetak === 'ka') continue;

    const potrosene = new Set(ulaz.iskoristeneGrupe);
    for (const grupa of ulaz.rjecnik.grupeZa(rijec)) potrosene.add(grupa);
    const razlog = odrediRazlogMrtvihSlova(
      zavrsetak,
      potrosene,
      ulaz.rjecnik,
      ulaz.dopusteneVrste,
    );
    if (razlog) return rijec;
  }

  return null;
}
