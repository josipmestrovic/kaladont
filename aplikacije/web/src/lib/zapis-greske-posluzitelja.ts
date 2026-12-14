const SKRIVENI_KLJUCEVI = /token|secret|password|lozinka|kljuc|code|state/i;

export function urlZaZapisGreske(putanja: string, upit: string): string {
  const params = new URLSearchParams(upit.startsWith('?') ? upit.slice(1) : upit);
  const dijelovi: string[] = [];
  for (const [kljuc, vrijednost] of params) {
    const prikaz = SKRIVENI_KLJUCEVI.test(kljuc) ? '[skriveno]' : vrijednost;
    dijelovi.push(`${kljuc}=${prikaz}`);
  }
  return dijelovi.length > 0 ? `${putanja}?${dijelovi.join('&')}` : putanja;
}

export function zapisGreskePosluzitelja(ulaz: {
  status: number;
  metoda: string;
  putanja: string;
  upit: string;
  userAgent: string | null;
  poruka: string;
  stack?: string;
}): void {
  console.error('sveltekit-greska', {
    status: ulaz.status,
    metoda: ulaz.metoda,
    url: urlZaZapisGreske(ulaz.putanja, ulaz.upit),
    userAgent: ulaz.userAgent?.slice(0, 300) ?? null,
    poruka: ulaz.poruka,
    stack: ulaz.stack,
  });
}
