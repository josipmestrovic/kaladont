import { formatirajOstvarenostPostotak } from 'zajednicko';
import type { RedGlobalneOstvarenosti } from './tipovi.js';

/** Isti id kao poslužiteljski ID_ISKUSTVA_GLOBALNE_OSTVARENOSTI. */
export const ID_ISKUSTVA_GLOBALNE_OSTVARENOSTI = 'iskustvo';

export type RedPrikazaOstvarenosti = {
  kljuc: string;
  naziv: string;
  razina: string;
  ostvarenost: string;
};

export type GrupaPrikazaOstvarenosti = {
  id: string;
  naziv: string;
  redovi: RedPrikazaOstvarenosti[];
};

export function naslovGrupeOstvarenosti(grupa: { id: string; naziv: string; redovi: readonly unknown[] }): string {
  const broj = grupa.redovi.length;
  if (grupa.id === ID_ISKUSTVA_GLOBALNE_OSTVARENOSTI) {
    const ostatak10 = broj % 10;
    const ostatak100 = broj % 100;
    const rijec = ostatak10 === 1 && ostatak100 !== 11
      ? 'razina'
      : ostatak10 >= 2 && ostatak10 <= 4 && (ostatak100 < 12 || ostatak100 > 14)
        ? 'razine'
        : 'razina';
    return `${grupa.naziv} · ${broj} ${rijec}`;
  }
  return `${grupa.naziv} · ${broj} ★`;
}

export function grupeOstvarenostiZaPrikaz(
  redovi: readonly RedGlobalneOstvarenosti[],
  nazivnik: number,
): GrupaPrikazaOstvarenosti[] {
  const grupe = new Map<string, GrupaPrikazaOstvarenosti>();
  for (const red of redovi) {
    let grupa = grupe.get(red.id);
    if (!grupa) {
      grupa = { id: red.id, naziv: red.naziv, redovi: [] };
      grupe.set(red.id, grupa);
    }
    const razina = red.id === ID_ISKUSTVA_GLOBALNE_OSTVARENOSTI
      ? `LVL ${red.razina}`
      : `${red.razina} ★`;
    const ostvarenost = nazivnik <= 0
      ? '—'
      : (formatirajOstvarenostPostotak(red.postotak) ?? '—');
    grupa.redovi.push({
      kljuc: `${red.id}:${red.razina}`,
      naziv: red.naziv,
      razina,
      ostvarenost,
    });
  }
  return [...grupe.values()];
}
