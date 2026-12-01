export const MINIMALNA_DULJINA_NADIMKA = 3;
export const MAKSIMALNA_DULJINA_NADIMKA = 12;
export const UZORAK_NADIMKA = /^[A-Za-zČĆĐŠŽčćđšž0-9_-]+$/u;
export const PORUKA_NEVALJANOG_NADIMKA = 'Nadimak mora imati 3–12 znakova i smije sadržavati samo slova, brojeve, - ili _.';
export const PORUKA_ZAUZETOG_NADIMKA = 'Ovaj nadimak je već zauzet.';
export const PORUKA_DOSTUPNOG_NADIMKA = 'Nadimak je dostupan.';

/** Velika slova koja ulaze u determinističku kanonizaciju (ASCII + hrvatski dijakritici). */
export const KANON_VELIKA_SLOVA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZČĆĐŠŽ';
/** Mala slova u istom redoslijedu kao `KANON_VELIKA_SLOVA` — paritet s PostgreSQL `translate`. */
export const KANON_MALA_SLOVA = 'abcdefghijklmnopqrstuvwxyzčćđšž';

const KARTA_KANONIZACIJE = new Map<string, string>(
  [...KANON_VELIKA_SLOVA].map((veliko, i) => [veliko, KANON_MALA_SLOVA[i]!]),
);

export function jeValjanNadimak(nadimak: string): boolean {
  return nadimak.length >= MINIMALNA_DULJINA_NADIMKA
    && nadimak.length <= MAKSIMALNA_DULJINA_NADIMKA
    && UZORAK_NADIMKA.test(nadimak);
}

/**
 * Deterministička kanonizacija za usporedbu jedinstvenosti.
 * Ne ovisi o localeu VPS-a: eksplicitno mapira ASCII i hrvatska velika slova u mala.
 * Čedo i čedo su isti; Čedo i Cedo ostaju različiti. Prikazni case se ne mijenja.
 */
export function kanonizirajNadimak(nadimak: string): string {
  let rezultat = '';
  for (const znak of nadimak) {
    rezultat += KARTA_KANONIZACIJE.get(znak) ?? znak;
  }
  return rezultat;
}
