/** Kanonski javni origin i poveznice za tekst dijeljenja. */
export const JAVNI_ORIGIN = 'https://kaladont.hr';
export const POVEZNICA_POCETNA = 'https://kaladont.hr';
export const POVEZNICA_LJESTVICE = 'https://kaladont.hr/ljestvice';
export const POVEZNICA_IZAZOVI = 'https://kaladont.hr/izazovi';

export function poveznicaJavnogProfila(igracId: string): string {
  return `${JAVNI_ORIGIN}/profil/javni/${igracId}`;
}

/** Trajanje inline povratne informacije na gumbu za dijeljenje. */
export const TRAJANJE_POVRATNE_INFORMACIJE_MS = 2_000;

export const UKUPNO_IZAZOVA_ZA_DIJELJENJE = 60;
