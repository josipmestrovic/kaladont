/**
 * Lokalni gate onboarding tutoriala (#317).
 * Pamti se na uređaju. Prijava postojećeg računa i odjava ne forsiraju tutorial.
 * Nova registracija ostavlja tutorial dok ga igrač ne završi.
 */
import { KLJUC_TUTORIAL_ODRADEN } from 'zajednicko';

export { KLJUC_TUTORIAL_ODRADEN };

const KLJUC_SESIJSKI_TOKEN = 'kaladont_sesijski_token';
const KLJUC_GOST_TOKEN = 'kaladont_gost_token';
/** Jednokratno: uređaj koji je već imao gosta prije ovog gatea. */
export const KLJUC_TUTORIAL_MIGRACIJA = 'kaladont_tutorial_migracija_v1';
/** Jednokratno: sesija koja je već postojala prije razdvajanja registracije i prijave. */
export const KLJUC_TUTORIAL_SESIJA_MIGRACIJA = 'kaladont_tutorial_sesija_migracija_v1';
/** Čitljiv kolačić da SSR odmah zna je li tutorial odrađen. */
export const KOLACIC_TUTORIAL_ODRADEN = 'kaladont_tutorial_odraden';

const UZORAK_CRAWLERA =
  /googlebot|bingbot|slurp|duckduckbot|baiduspider|yandex(?:bot|images)|facebookexternalhit|twitterbot|linkedinbot|applebot|semrushbot|ahrefsbot|petalbot|bytespider|gptbot|claudebot|ia_archiver/i;

export function jeCrawlerKorisnickiAgent(userAgent: string | null | undefined): boolean {
  return Boolean(userAgent && UZORAK_CRAWLERA.test(userAgent));
}

export function trebaSsrTutorialGate(ulaz: {
  putanja: string;
  userAgent: string | null | undefined;
  tutorialOdradenKolacic: boolean;
}): boolean {
  if (ulaz.putanja !== '/' && ulaz.putanja !== '') return false;
  if (jeCrawlerKorisnickiAgent(ulaz.userAgent)) return false;
  if (ulaz.tutorialOdradenKolacic) return false;
  return true;
}

export function zapisiTutorialKolacic(): void {
  if (typeof document === 'undefined') return;
  const secure = typeof location !== 'undefined' && location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${KOLACIC_TUTORIAL_ODRADEN}=1; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

export type UlazTutorialGatea = {
  putanja: string;
  tutorialOdraden: boolean;
  imaPostojeciGostToken: boolean;
};

export function jePutanjaPrivatneSobe(putanja: string): boolean {
  if (!putanja.startsWith('/soba/')) return false;
  const kod = putanja.slice('/soba/'.length).split('/')[0] ?? '';
  return kod.length > 0 && kod !== 'kreiraj';
}

export function trebaPrikazatiTutorialGate(ulaz: UlazTutorialGatea): boolean {
  if (ulaz.tutorialOdraden) return false;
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
  zapisiTutorialKolacic();
}

/** Stari gost ili localStorage bez kolačića: upiši kolačić da sljedeći SSR ne bljesne. */
export function sinkronizirajTutorialKolacicIzPohrane(
  pohrana: Pick<Storage, 'getItem' | 'setItem'> | null | undefined,
): void {
  if (!pohrana) return;
  uskladiTutorialSaPostojecimIgracem(pohrana);
  if (tutorialOdradenIzPohrane(pohrana)) {
    oznaciTutorialOdradenim(pohrana);
  }
}

/**
 * Gost token nastaje na prvom posjetu, pa sam po sebi ne skriva tutorial.
 * Postojeći gost s uređaja prije ovog gatea migrira se samo jednom.
 * Sesija koja je već bila na uređaju prije ovog pravila također se migrira jednom.
 * Kasnija nova registracija ne označava tutorial odrađenim.
 */
export function uskladiTutorialSaPostojecimIgracem(
  pohrana: Pick<Storage, 'getItem' | 'setItem'> | null | undefined,
): void {
  if (!pohrana) return;
  if (!pohrana.getItem(KLJUC_TUTORIAL_SESIJA_MIGRACIJA)) {
    pohrana.setItem(KLJUC_TUTORIAL_SESIJA_MIGRACIJA, '1');
    if (pohrana.getItem(KLJUC_SESIJSKI_TOKEN) && !tutorialOdradenIzPohrane(pohrana)) {
      oznaciTutorialOdradenim(pohrana);
    }
  }
  if (pohrana.getItem(KLJUC_TUTORIAL_MIGRACIJA)) return;
  const postojeciGost = Boolean(pohrana.getItem(KLJUC_GOST_TOKEN));
  pohrana.setItem(KLJUC_TUTORIAL_MIGRACIJA, '1');
  if (postojeciGost && !tutorialOdradenIzPohrane(pohrana)) {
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
