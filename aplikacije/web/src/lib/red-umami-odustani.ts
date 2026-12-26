/**
 * Odluka za Umami `red-odustani` (#323).
 * Šalje se jednom na klik Odustani ili odlazak na drugu rutu.
 * Ne šalje se na match (`/partija/...`) ni na refresh koji ostaje na `/red`.
 */

export function trebaPoslatiRedOdustani(ulaz: {
  vecPoslano: boolean;
  usaoURed: boolean;
  napustaRadiPartije: boolean;
  prijelazNaPartiju: boolean;
  razlog: 'odustani' | 'navigacija';
  toPathname?: string | null;
  willUnload?: boolean;
  type?: string | null;
}): boolean {
  if (ulaz.vecPoslano) return false;
  if (!ulaz.usaoURed) return false;
  if (ulaz.napustaRadiPartije || ulaz.prijelazNaPartiju) return false;
  if (ulaz.razlog === 'odustani') return true;

  // Refresh / zatvaranje kartice: beforeNavigate type leave ili willUnload.
  if (ulaz.willUnload === true || ulaz.type === 'leave') return false;

  const putanja = ulaz.toPathname;
  if (!putanja) return false;
  if (putanja === '/red' || putanja.startsWith('/red/')) return false;
  if (putanja.startsWith('/partija/')) return false;
  return true;
}
