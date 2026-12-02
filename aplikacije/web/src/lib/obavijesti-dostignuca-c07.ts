/**
 * C07: čista logika potiskivanja / holda / odbacivanja reda dostignuća (bez ACK-a).
 * Reactive omotač ostaje u obavijesti-dostignuca.svelte.ts.
 */
import type { ObavijestOtkljucanogDostignuca } from 'zajednicko';

export type StanjeRedaDostignucaC07 = {
  poznati: Set<string>;
  red: ObavijestOtkljucanogDostignuca[];
  stavke: ObavijestOtkljucanogDostignuca[];
};

export type OdlukaUbacajaDostignuca =
  | { vrsta: 'potisni'; poznatiIds: string[] }
  | { vrsta: 'hold'; svjeze: ObavijestOtkljucanogDostignuca[] }
  | { vrsta: 'prikazi'; svjeze: ObavijestOtkljucanogDostignuca[] }
  | { vrsta: 'preskoci' };

export function odlukaUbacajaDostignuca(ulaz: {
  nove: readonly ObavijestOtkljucanogDostignuca[];
  poznati: ReadonlySet<string>;
  potiskivanje: boolean;
  cekamoPotvrduNaPartiji: boolean;
}): OdlukaUbacajaDostignuca {
  const svjeze = ulaz.nove.filter((o) => o.id && !ulaz.poznati.has(o.id));
  if (svjeze.length === 0) return { vrsta: 'preskoci' };
  if (ulaz.potiskivanje) {
    return { vrsta: 'potisni', poznatiIds: svjeze.map((o) => o.id) };
  }
  if (ulaz.cekamoPotvrduNaPartiji) {
    return { vrsta: 'hold', svjeze };
  }
  return { vrsta: 'prikazi', svjeze };
}

/**
 * Isprazni red i vidljive popupove bez ACK-a.
 * ID-evi ulaze u poznati; već poslane potvrde (potvrdeni) se ne diraju ovdje.
 */
export function odbaciRedDostignucaBezAck(
  stanje: StanjeRedaDostignucaC07,
  opcije: { ukloniVidljive?: boolean } = {},
): StanjeRedaDostignucaC07 {
  const ukloniVidljive = opcije.ukloniVidljive === true;
  const poznati = new Set(stanje.poznati);
  for (const obavijest of stanje.red) poznati.add(obavijest.id);
  if (ukloniVidljive) {
    for (const obavijest of stanje.stavke) poznati.add(obavijest.id);
  }
  return {
    poznati,
    red: [],
    stavke: ukloniVidljive ? [] : [...stanje.stavke],
  };
}
