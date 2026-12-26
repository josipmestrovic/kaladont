/**
 * Brojač stvarnih igara u browser sesiji kartice (#323).
 * `sessionStorage` ostaje lokalno; Umami ne dobiva `partijaId` ni drugi PII.
 * Sve operacije pohrane idu kroz try/catch (private/incognito, blokirani storage).
 */

export type KontekstStvarneIgre = 'javna' | 'privatna' | 'trening' | 'izazov';
export type RedniIgreSesije = '1' | '2' | '3plus';

export const KLJUC_SESIJA_POCETAK_MS = 'kaladont_sesija_pocetak_ms';
export const KLJUC_SESIJA_BROJ_IGARA = 'kaladont_sesija_broj_igara';
export const KLJUC_SESIJA_ZADNJA_IGRA = 'kaladont_sesija_zadnja_igra';
export const KLJUC_TUTORIAL_PRVA_IGRA = 'kaladont_tutorial_prva_igra';

const memorija = new Map<string, string>();

export function citajSesijskuVrijednost(kljuc: string): string | null {
  if (typeof sessionStorage !== 'undefined') {
    try {
      const vrijednost = sessionStorage.getItem(kljuc);
      if (vrijednost != null) return vrijednost;
    } catch {
      // private/incognito ili blokirani storage — pad na memoriju
    }
  }
  return memorija.get(kljuc) ?? null;
}

export function zapisiSesijskuVrijednost(kljuc: string, vrijednost: string): void {
  memorija.set(kljuc, vrijednost);
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(kljuc, vrijednost);
  } catch {
    // private/incognito ili blokirani storage — memorija i dalje vrijedi u kartici
  }
}

export function jeKontekstStvarneIgre(
  kontekst: string | null | undefined,
): kontekst is KontekstStvarneIgre {
  return kontekst === 'javna'
    || kontekst === 'privatna'
    || kontekst === 'trening'
    || kontekst === 'izazov';
}

export function redniIzBrojaIgara(broj: number): RedniIgreSesije {
  if (broj <= 1) return '1';
  if (broj === 2) return '2';
  return '3plus';
}

/** Prvi ulaz u karticu; kasniji pozivi ne prepisuju početak. */
export function oznaciPocetakSesijeAkoTreba(sadaMs = Date.now()): void {
  if (citajSesijskuVrijednost(KLJUC_SESIJA_POCETAK_MS)) return;
  zapisiSesijskuVrijednost(KLJUC_SESIJA_POCETAK_MS, String(sadaMs));
}

/**
 * Pripremi payload za `igra-zapoceta`.
 * Vraća `null` za tutorial, nepoznati kontekst, prazan id ili ponovljeni `partijaId`
 * (reconnect / ponovni `partija:pocetak` iste partije).
 */
export function pripremiDogadjajIgreZapocete(ulaz: {
  partijaId: string;
  kontekst: string | null | undefined;
}): { kontekst: KontekstStvarneIgre; redni: RedniIgreSesije } | null {
  if (!ulaz.partijaId || !jeKontekstStvarneIgre(ulaz.kontekst)) return null;
  if (citajSesijskuVrijednost(KLJUC_SESIJA_ZADNJA_IGRA) === ulaz.partijaId) return null;

  oznaciPocetakSesijeAkoTreba();
  const prethodni = Number.parseInt(citajSesijskuVrijednost(KLJUC_SESIJA_BROJ_IGARA) ?? '0', 10);
  const broj = Number.isFinite(prethodni) && prethodni > 0 ? prethodni + 1 : 1;
  zapisiSesijskuVrijednost(KLJUC_SESIJA_BROJ_IGARA, String(broj));
  zapisiSesijskuVrijednost(KLJUC_SESIJA_ZADNJA_IGRA, ulaz.partijaId);
  return { kontekst: ulaz.kontekst, redni: redniIzBrojaIgara(broj) };
}

/** Postojeći jednokratni ključ prve igre nakon tutoriala; sada uz try/catch. */
export function oznaciTutorialPrvuIgruAkoTreba(): boolean {
  if (citajSesijskuVrijednost(KLJUC_TUTORIAL_PRVA_IGRA) === '1') return false;
  zapisiSesijskuVrijednost(KLJUC_TUTORIAL_PRVA_IGRA, '1');
  return true;
}

/** Samo za testove: očisti memorijski fallback između slučajeva. */
export function resetirajMemorijuSesijeIgaraZaTest(): void {
  memorija.clear();
}
