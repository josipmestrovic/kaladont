/**
 * C07: zajednički flag potiskivanja prolaznih mobilnih efekata
 * (toast nagrade, dostignuća, reakcije) tijekom aktivne igre / završnog tijeka.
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
/** True nakon što je page barem jednom pozvao postavi… za trenutni lifecycle. */
let kontekstPotvrdjenSPagea = false;

type SlušateljPromjene = (ulaz: {
  aktivan: boolean;
  bioAktivan: boolean;
  /** Prvi postavi s pagea u ovom lifecycleu — flush hold race. */
  prvaPotvrda: boolean;
}) => void;
const slušatelji = new Set<SlušateljPromjene>();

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
 * Page sync. Vraća gen za cleanup vlasništva — stari effect ne smije ugasiti novu partiju.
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
      slušatelj({ aktivan: ulaz.aktivan, bioAktivan, prvaPotvrda });
    }
  }
  return { gen };
}

/**
 * Cleanup starog effecta / unmount: gasi samo ako gen i partijaId još pripadaju tom vlasniku.
 */
export function invalidirajPotiskivanjeProlaznihEfekata(ulaz: {
  gen: number;
  partijaId: string | null;
}): void {
  if (token.gen !== ulaz.gen) return;
  if (token.partijaId !== ulaz.partijaId) return;
  const bioAktivan = token.aktivan;
  token = { ...token, aktivan: false };
  kontekstPotvrdjenSPagea = false;
  if (bioAktivan) {
    for (const slušatelj of slušatelji) {
      slušatelj({ aktivan: false, bioAktivan, prvaPotvrda: false });
    }
  } else {
    // Napuštanje prije potvrde / hold: odbaci neprikazano bez ACK-a.
    for (const slušatelj of slušatelji) {
      slušatelj({ aktivan: false, bioAktivan: false, prvaPotvrda: false });
    }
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
