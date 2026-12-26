/**
 * Čiste funkcije grafa pozadinskog fonda.
 * Generator i unit testovi dijele isti prune i provjeru dostižnosti.
 */
import { prvaDva, zadnjaDva } from 'zajednicko';

export function indeksirajPoPocetku(rijeci: readonly string[]): Map<string, string[]> {
  const mapa = new Map<string, string[]>();
  for (const rijec of rijeci) {
    const kljuc = prvaDva(rijec);
    const lista = mapa.get(kljuc);
    if (lista) lista.push(rijec);
    else mapa.set(kljuc, [rijec]);
  }
  return mapa;
}

/** Iterativno izbacuje riječi čiji zadnjaDva nema nijedan drugi obični nastavak. */
export function ocistiSlijepeUlice(rijeci: readonly string[]): string[] {
  let trenutne = [...new Set(rijeci)];
  let promjena = true;
  while (promjena) {
    promjena = false;
    const poPocetku = indeksirajPoPocetku(trenutne);
    const sljedece: string[] = [];
    for (const rijec of trenutne) {
      const nastavci = (poPocetku.get(zadnjaDva(rijec)) ?? []).filter((k) => k !== rijec);
      if (nastavci.length === 0) {
        promjena = true;
        continue;
      }
      sljedece.push(rijec);
    }
    trenutne = sljedece;
  }
  return trenutne;
}

export function dostizneMrtveRijeci(
  obicne: readonly string[],
  mrtve: readonly { rijec: string; prvaDva: string }[],
): { rijec: string; prvaDva: string }[] {
  const poZavrsetku = new Set(obicne.map((rijec) => zadnjaDva(rijec)));
  return mrtve.filter((stavka) => poZavrsetku.has(stavka.prvaDva));
}

export function brojDostiznihMrtvihPrefiksa(
  obicne: readonly string[],
  mrtve: readonly { prvaDva: string }[],
): number {
  const poZavrsetku = new Set(obicne.map((rijec) => zadnjaDva(rijec)));
  return new Set(mrtve.filter((stavka) => poZavrsetku.has(stavka.prvaDva)).map((s) => s.prvaDva)).size;
}
