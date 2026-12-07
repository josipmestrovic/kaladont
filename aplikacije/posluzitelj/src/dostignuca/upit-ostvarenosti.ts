const ID_DOSTIGNUCA = /^[a-z0-9_]{1,40}$/;
const NAJVISE_STAVKI = 24;

export interface StavkaUpitaOstvarenosti {
  id: string;
  razina: number;
}

/** Rastavlja `id:razina,id:razina`. Neispravne stavke preskače. */
export function rastaviUpitOstvarenosti(ulaz: string | undefined): StavkaUpitaOstvarenosti[] {
  if (!ulaz) return [];
  const rezultat: StavkaUpitaOstvarenosti[] = [];
  const vidjeno = new Set<string>();
  for (const dio of ulaz.split(',')) {
    if (rezultat.length >= NAJVISE_STAVKI) break;
    const [id, razinaTekst] = dio.split(':');
    const razina = Number(razinaTekst);
    if (!id || !ID_DOSTIGNUCA.test(id) || !Number.isInteger(razina) || razina < 1 || razina > 20) continue;
    const kljuc = `${id}:${razina}`;
    if (vidjeno.has(kljuc)) continue;
    vidjeno.add(kljuc);
    rezultat.push({ id, razina });
  }
  return rezultat;
}

export function kljucOstvarenosti(id: string, razina: number): string {
  return `${id}:${razina}`;
}
