/**
 * Lokalni gate onboarding tutoriala (#317).
 * Pamti se na uređaju; odjava i postojeći identitet ne smiju ponovno forsirati tutorial.
 */
import { KLJUC_TUTORIAL_ODRADEN } from 'zajednicko';

export { KLJUC_TUTORIAL_ODRADEN };

const KLJUC_SESIJSKI_TOKEN = 'kaladont_sesijski_token';

export type UlazTutorialGatea = {
  putanja: string;
  tutorialOdraden: boolean;
  imaSesijskiToken: boolean;
  imaPostojeciGostToken: boolean;
};

export function jePutanjaPrivatneSobe(putanja: string): boolean {
  if (!putanja.startsWith('/soba/')) return false;
  const kod = putanja.slice('/soba/'.length).split('/')[0] ?? '';
  return kod.length > 0 && kod !== 'kreiraj';
}

export function trebaPrikazatiTutorialGate(ulaz: UlazTutorialGatea): boolean {
  if (ulaz.tutorialOdraden) return false;
  if (ulaz.imaSesijskiToken) return false;
  if (ulaz.imaPostojeciGostToken) return false;
  if (jePutanjaPrivatneSobe(ulaz.putanja)) return false;
  return ulaz.putanja === '/' || ulaz.putanja === '';
}

export function tutorialOdradenIzPohrane(pohrana: Pick<Storage, 'getItem'> | null | undefined): boolean {
  if (!pohrana) return false;
  return pohrana.getItem(KLJUC_TUTORIAL_ODRADEN) === '1';
}

export function oznaciTutorialOdradenim(pohrana: Pick<Storage, 'setItem'> | null | undefined): void {
  pohrana?.setItem(KLJUC_TUTORIAL_ODRADEN, '1');
}

/**
 * Registrirana sesija znači da uređaj već igra.
 * Gost token se stvara na prvom posjetu i ne smije sakriti tutorial.
 */
export function uskladiTutorialSaPostojecimIgracem(
  pohrana: Pick<Storage, 'getItem' | 'setItem'> | null | undefined,
): void {
  if (!pohrana) return;
  if (tutorialOdradenIzPohrane(pohrana)) return;
  if (pohrana.getItem(KLJUC_SESIJSKI_TOKEN)) {
    oznaciTutorialOdradenim(pohrana);
  }
}

export function trebaPreskocitiTutorialZbogPutanje(
  putanja: string,
  pohrana: Pick<Storage, 'setItem'> | null | undefined,
): boolean {
  if (!jePutanjaPrivatneSobe(putanja)) return false;
  oznaciTutorialOdradenim(pohrana);
  return true;
}
