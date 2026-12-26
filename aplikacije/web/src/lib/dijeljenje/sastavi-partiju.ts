import { RIJECI_KALADONT } from 'zajednicko';
import type {
  KontekstDijeljenjaPartije,
  ModDijeljenjaPartije,
  PotezZaDijeljenje,
  UlazDijeljenjaPartije,
} from './tipovi.js';

function normalizirajRijec(rijec: string): string {
  return rijec.normalize('NFC').trim().toLocaleLowerCase('hr-HR');
}

/**
 * Broj vlastitih prihvaćenih riječi.
 * `null` kad popis ima riječi, ali nijedan potez nema `igracId` (npr. Trening restore).
 */
export function brojMojihPrihvacenihRijeci(
  potezi: readonly PotezZaDijeljenje[],
  mojIgracId: string | null | undefined,
): number | null {
  if (!mojIgracId) return null;
  const sRijeci = potezi.filter((potez) => Boolean(potez.rijec?.trim()));
  if (sRijeci.length === 0) return 0;
  const moje = sRijeci.filter((potez) => potez.igracId === mojIgracId).length;
  if (moje > 0) return moje;
  // Sustavski/bot potezi u treningu često nemaju igracId; ako nijedan potez nije moj, broj je 0.
  if (sRijeci.some((potez) => Boolean(potez.igracId))) return 0;
  return null;
}

export function jaSamOdigraoKaladont(
  potezi: readonly PotezZaDijeljenje[],
  mojIgracId: string | null | undefined,
): boolean {
  if (!mojIgracId) return false;
  return potezi.some((potez) => {
    if (potez.igracId !== mojIgracId || !potez.rijec) return false;
    return RIJECI_KALADONT.has(normalizirajRijec(potez.rijec));
  });
}

/**
 * Pouzdan popis poteza ima prednost pred živim brojačem.
 * Brojač se koristi samo kad popis ne može pripisati riječi igraču.
 */
export function odaberiBrojRijeciZaDijeljenje(
  izPopisa: number | null,
  izBrojaca: number | null,
  popisPotpun = true,
): number | null {
  if (izPopisa !== null && popisPotpun) return izPopisa;
  if (izPopisa !== null && izBrojaca !== null) return Math.max(izPopisa, izBrojaca);
  return izPopisa ?? izBrojaca;
}

/** Ako popis za prijavu izgubi `igracId`, koristi spremljene poteze s identitetom. */
export function odaberiPotezeZaBrojanje(
  poteziPrijave: readonly PotezZaDijeljenje[],
  poteziSIdentitetom: readonly PotezZaDijeljenje[],
): readonly PotezZaDijeljenje[] {
  if (poteziPrijave.some((potez) => Boolean(potez.igracId))) return poteziPrijave;
  if (poteziSIdentitetom.some((potez) => Boolean(potez.igracId))) return poteziSIdentitetom;
  return poteziPrijave;
}

export function sastaviUlazDijeljenjaPartije(ulaz: {
  kontekst: KontekstDijeljenjaPartije;
  mod: ModDijeljenjaPartije;
  mojIgracId: string | null | undefined;
  plasmani: ReadonlyArray<{ igracId: string; plasman: number }>;
  potezi: readonly PotezZaDijeljenje[];
}): UlazDijeljenjaPartije | null {
  if (!ulaz.mojIgracId) return null;
  const ja = ulaz.plasmani.find((igrac) => igrac.igracId === ulaz.mojIgracId);
  if (!ja) return null;
  return {
    kontekst: ulaz.kontekst,
    mod: ulaz.mod,
    pobjeda: ja.plasman === 1,
    mjesto: ja.plasman,
    brojRijeci: brojMojihPrihvacenihRijeci(ulaz.potezi, ulaz.mojIgracId),
    kaladont: jaSamOdigraoKaladont(ulaz.potezi, ulaz.mojIgracId),
  };
}
