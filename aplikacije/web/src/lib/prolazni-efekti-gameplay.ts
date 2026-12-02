/**
 * C07: zajednički flag potiskivanja prolaznih mobilnih efekata
 * (toast nagrade, dostignuća, reakcije, gameplay konfeti) tijekom aktivne igre / završnog tijeka.
 */
import type { PrikazRutePartije } from './zavrsene-partije.js';

export type TokenPotiskivanjaProlaznihEfekata = {
  gen: number;
  partijaId: string | null;
  aktivan: boolean;
};

let genBrojac = 0;
let token: TokenPotiskivanjaProlaznihEfekata = {
  gen: 0,
  partijaId: null,
  aktivan: false,
};
/** True tek kad page potvrdi poznati breakpoint i poznatu fazu rute. */
let kontekstPotvrdjenSPagea = false;

export type PromjenaPotiskivanjaProlaznihEfekata = {
  aktivan: boolean;
  bioAktivan: boolean;
  /** Prva potvrda konteksta u ovom lifecycleu (hold → prikaz ili potiskivanje). */
  prvaPotvrda: boolean;
  /** Stvarno napuštanje konteksta (unmount). */
  napustanje: boolean;
  /**
   * Je li kontekst bio potvrđen prije napuštanja.
   * false = cold-open hold → odbaci bez ACK-a;
   * true + !bioAktivan = desktop → flush prikazom.
   */
  bioPotvrdjen: boolean;
};

type SlušateljPromjene = (ulaz: PromjenaPotiskivanjaProlaznihEfekata) => void;
const slušatelji = new Set<SlušateljPromjene>();

/** Smije li page potvrditi suppression kontekst (inače hold ostaje). */
export function smijePotvrditiKontekstProlaznihEfekata(ulaz: {
  potvrdenMobilni: boolean | null;
  prikazRutePartije: PrikazRutePartije;
}): boolean {
  return ulaz.potvrdenMobilni !== null && ulaz.prikazRutePartije !== 'nepoznato';
}

export function trebaPotiskivanjeProlaznihEfekata(ulaz: {
  potvrdenMobilni: boolean | null;
  prikazRutePartije: PrikazRutePartije;
}): boolean {
  return (
    ulaz.potvrdenMobilni === true &&
    (ulaz.prikazRutePartije === 'aktivna' || ulaz.prikazRutePartije === 'zavrsni_tijek')
  );
}

/**
 * Pending reakcije: na mobilnom / potiskivanju discard (preuzmi bez prikaza).
 * Live listener ostaje aktivan pa globalni buffer ne puni pending.
 */
export function trebaPrikazatiPendingReakcije(ulaz: {
  mobilniViewport: boolean;
  potiskivanje: boolean;
}): boolean {
  return !ulaz.mobilniViewport && !ulaz.potiskivanje;
}

export function jePotiskivanjeProlaznihEfekata(): boolean {
  return token.aktivan;
}

/** Page još nije potvrdio breakpoint/fazu — hold race za dostignuća na /partija. */
export function jeKontekstProlaznihEfekataPotvrdjen(): boolean {
  return kontekstPotvrdjenSPagea;
}

export function dohvatiTokenPotiskivanjaProlaznihEfekata(): TokenPotiskivanjaProlaznihEfekata {
  return { ...token };
}

/**
 * Page sync nakon poznatog breakpointa i faze.
 * Vraća gen za vlasnički cleanup — stari effect ne smije ugasiti novu partiju.
 */
export function postaviPotiskivanjeProlaznihEfekata(ulaz: {
  aktivan: boolean;
  partijaId: string | null;
}): { gen: number } {
  const bioAktivan = token.aktivan;
  const prvaPotvrda = !kontekstPotvrdjenSPagea;
  const gen = ++genBrojac;
  token = {
    gen,
    partijaId: ulaz.partijaId,
    aktivan: ulaz.aktivan,
  };
  kontekstPotvrdjenSPagea = true;
  if (prvaPotvrda || bioAktivan !== ulaz.aktivan) {
    for (const slušatelj of slušatelji) {
      slušatelj({
        aktivan: ulaz.aktivan,
        bioAktivan,
        prvaPotvrda,
        napustanje: false,
        bioPotvrdjen: true,
      });
    }
  }
  return { gen };
}

/**
 * Cleanup effecta pri ponovnom izvršavanju: gasi aktivan samo za vlasnika.
 * Ne briše potvrdu konteksta i ne odbacuje desktop red dostignuća.
 */
export function invalidirajPotiskivanjeProlaznihEfekata(ulaz: {
  gen: number;
  partijaId: string | null;
}): void {
  if (token.gen !== ulaz.gen) return;
  if (token.partijaId !== ulaz.partijaId) return;
  const bioAktivan = token.aktivan;
  if (!bioAktivan) return;
  token = { ...token, aktivan: false };
  for (const slušatelj of slušatelji) {
    slušatelj({
      aktivan: false,
      bioAktivan: true,
      prvaPotvrda: false,
      napustanje: false,
      bioPotvrdjen: kontekstPotvrdjenSPagea,
    });
  }
}

/**
 * Stvarno napuštanje konteksta (unmount pagea).
 * Samo vlasnik smije resetirati potvrdu.
 */
export function napustiKontekstProlaznihEfekata(ulaz: {
  gen: number;
  partijaId: string | null;
}): void {
  if (token.gen !== ulaz.gen) return;
  if (token.partijaId !== ulaz.partijaId) return;
  const bioAktivan = token.aktivan;
  const bioPotvrdjen = kontekstPotvrdjenSPagea;
  token = { ...token, aktivan: false };
  // Obavijesti slušatelje PRIJE gašenja potvrde — desktop flush mora moći promovirati red.
  for (const slušatelj of slušatelji) {
    slušatelj({
      aktivan: false,
      bioAktivan,
      prvaPotvrda: false,
      napustanje: true,
      bioPotvrdjen,
    });
  }
  kontekstPotvrdjenSPagea = false;
}

/**
 * Napuštanje prije potvrde konteksta (cold-open unmount) — odbaci hold bez ACK-a.
 */
export function napustiNepotvrdjeniKontekstProlaznihEfekata(): void {
  if (kontekstPotvrdjenSPagea) return;
  for (const slušatelj of slušatelji) {
    slušatelj({
      aktivan: false,
      bioAktivan: false,
      prvaPotvrda: false,
      napustanje: true,
      bioPotvrdjen: false,
    });
  }
}

/** Pretplata na promjenu flaga (npr. dostignuća: odbaci / flush hold). */
export function pretplatiPromjenuPotiskivanjaProlaznihEfekata(
  slušatelj: SlušateljPromjene,
): () => void {
  slušatelji.add(slušatelj);
  return () => {
    slušatelji.delete(slušatelj);
  };
}

/** Test / izolacija: vrati modul u početno stanje. */
export function resetirajPotiskivanjeProlaznihEfekataZaTest(): void {
  genBrojac = 0;
  token = { gen: 0, partijaId: null, aktivan: false };
  kontekstPotvrdjenSPagea = false;
  slušatelji.clear();
}
