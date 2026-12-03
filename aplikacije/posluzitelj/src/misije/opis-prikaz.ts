/**
 * Ciljano mapiranje starih korisničkih opisa iz snapshotova dodjele.
 * Ne mijenja napredak, kriterije ni XP — samo copy na izlazu (#216).
 */
const ZAMJENE_STARIH_OPISA: ReadonlyMap<string, string> = new Map([
  [
    'Odigraj 1 riječ bilo kojeg postojećeg tiera rijetkosti.',
    'Odigraj 1 rijetku riječ.',
  ],
  [
    'Odigraj 1 riječ koja je istodobno duga (≥10 slova) i rijetka (bilo koji tier).',
    'Odigraj 1 riječ koja je istodobno duga (≥10 slova) i rijetka.',
  ],
  [
    'Odigraj 1 riječ koja je istodobno duga (≥10 grafema) i rijetka (bilo koji tier).',
    'Odigraj 1 riječ koja je istodobno duga (≥10 grafema) i rijetka.',
  ],
  [
    'Odigraj 10 rijetkih riječi, bilo kojeg postojećeg tiera.',
    'Odigraj 10 rijetkih riječi.',
  ],
]);

export function prikazniOpisMisije(opis: string): string {
  return ZAMJENE_STARIH_OPISA.get(opis) ?? opis;
}
