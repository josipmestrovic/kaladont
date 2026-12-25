/** Gost identitet - opaque token u localStorageu; javni igracId nikad nije bearer token. */
import { apiUrl } from './api-url.js';
import { oznaciTutorialOdradenim } from './tutorial-stanje.js';

const KLJUC_GOST_TOKEN = 'kaladont_gost_token';
const KLJUC_SESIJSKI_TOKEN = 'kaladont_sesijski_token';
// Naslijedeni kljuc ukinutog onboardinga gostiju; brise se da ne ostane u pregledniku.
const KLJUC_ONBORDING_ZAVRSEN = 'kaladont_onboarding_zavrsen';

export function jeAuthKljucPohrane(kljuc: string | null): boolean {
  return kljuc === KLJUC_GOST_TOKEN || kljuc === KLJUC_SESIJSKI_TOKEN;
}

export function dohvatiGostToken(): string {
  if (typeof localStorage === 'undefined') {
    // SSR/build faza - privremeni; klijent koristi samo token iz gost-sesije.
    return `gost.${crypto.randomUUID().replaceAll('-', '')}`;
  }
  // Sync read — može biti prazan prije gost-sesije. Za HTTP/socket koristi osigurajAuthToken().
  return localStorage.getItem(KLJUC_GOST_TOKEN) ?? '';
}

export function imaRegistriraniSesijskiToken(): boolean {
  return typeof localStorage !== 'undefined'
    && Boolean(localStorage.getItem(KLJUC_SESIJSKI_TOKEN));
}

/** Gost token koji je u ovoj kartici prošao /profil (ili tek stigao iz gost-sesije). */
let zadnjiValjaniGostToken: string | null = null;

const aktivniAuthPrijelazi = new Set<Promise<void>>();

/** Sprječava da zakašnjeli Socket.IO odgovor preuzme identitet tijekom HTTP auth prijelaza. */
export function zapocniAuthPrijelaz(): () => void {
  let zavrsi!: () => void;
  const prijelaz = new Promise<void>((resolve) => {
    zavrsi = resolve;
  });
  aktivniAuthPrijelazi.add(prijelaz);
  let zavrsen = false;
  return () => {
    if (zavrsen) return;
    zavrsen = true;
    aktivniAuthPrijelazi.delete(prijelaz);
    zavrsi();
  };
}

export function jeAuthPrijelazAktivan(): boolean {
  return aktivniAuthPrijelazi.size > 0;
}

export async function pricekajZavrsetakAuthPrijelaza(): Promise<void> {
  while (aktivniAuthPrijelazi.size > 0) {
    await Promise.all([...aktivniAuthPrijelazi]);
  }
}

/** Vraća bearer token; nevaljani leftover gost.* se zamijeni prije HTTP/socket poziva. */
export async function osigurajAuthToken(): Promise<string> {
  if (typeof localStorage === 'undefined') return dohvatiAuthToken();
  const sesijski = localStorage.getItem(KLJUC_SESIJSKI_TOKEN);
  if (sesijski) return sesijski;

  const gost = localStorage.getItem(KLJUC_GOST_TOKEN) ?? '';
  if (gost && gost === zadnjiValjaniGostToken) return gost;

  // Cache puni samo init (uspješan /profil ili novi token) — 5xx ne smije cacheirati slijepo.
  await inicijalizirajGostSesiju();
  return dohvatiAuthToken();
}

/**
 * Nakon 401/neuspjelog /profil — zamijeni nevaljani gost token i uskladi socket/sandučic.
 * `emitirajIdentitet` default true; pozivatelj ga gasi samo kad upravlja vlastitim invalidacijama.
 * @returns novi token samo ako ga je ovaj recovery stvorio; inače null
 */
export async function osvjeziGostSesijuNakon401(
  opcije: {
    ocekivaniToken: string | null;
    emitirajIdentitet?: boolean;
  },
): Promise<string | null> {
  if (typeof localStorage === 'undefined' || !opcije.ocekivaniToken) return null;
  await pricekajZavrsetakAuthPrijelaza();
  if (dohvatiAuthToken() !== opcije.ocekivaniToken) return null;

  const emitirajIdentitet = opcije.emitirajIdentitet !== false;
  const prije = dohvatiAuthToken();
  const zavrsiPrijelaz = zapocniAuthPrijelaz();
  try {
    if (dohvatiAuthToken() !== opcije.ocekivaniToken) return null;
    zadnjiValjaniGostToken = null;
    // Istekla/opozvana registrirana sesija blokira mintanje gosta dok sesijski token stoji.
    if (localStorage.getItem(KLJUC_SESIJSKI_TOKEN)) {
      if (!(await prijediNaGostujucuSesiju(opcije.ocekivaniToken))) return null;
    } else {
      await inicijalizirajGostSesiju(opcije.ocekivaniToken);
    }
    const poslije = dohvatiAuthToken();
    if (!poslije || poslije === prije || poslije !== zadnjiValjaniGostToken) return null;
    if (typeof window === 'undefined') return poslije;
    // Dinamički import — socket.ts već uvozi identitet (nema kružni graph na loadu).
    const { osvjeziSocketIdentitet } = await import('./socket.js');
    await osvjeziSocketIdentitet().catch(() => {});
    if (dohvatiAuthToken() !== poslije) return null;
    if (emitirajIdentitet) window.dispatchEvent(new CustomEvent('kaladont:identitet-promijenjen'));
    return poslije;
  } finally {
    zavrsiPrijelaz();
  }
}

/** Jedan in-flight init — paralelni pozivi ne smiju oboje obrisati tuđi valjani token. */
let gostSesijaUTijeku: Promise<void> | null = null;

export async function inicijalizirajGostSesiju(ocekivaniToken?: string): Promise<void> {
  if (typeof localStorage === 'undefined') return;
  if (ocekivaniToken !== undefined && dohvatiAuthToken() !== ocekivaniToken) return;
  if (localStorage.getItem(KLJUC_SESIJSKI_TOKEN)) return;
  if (gostSesijaUTijeku) return gostSesijaUTijeku;

  gostSesijaUTijeku = (async () => {
    const postojeci = localStorage.getItem(KLJUC_GOST_TOKEN);
    if (postojeci?.startsWith('gost.')) {
      try {
        const provjera = await fetch(apiUrl('/profil'), {
          headers: { authorization: `Bearer ${postojeci}` },
        });
        if (provjera.ok) {
          if (
            !localStorage.getItem(KLJUC_SESIJSKI_TOKEN)
            && localStorage.getItem(KLJUC_GOST_TOKEN) === postojeci
          ) {
            zadnjiValjaniGostToken = postojeci;
          }
          return;
        }
        // 401 → lokalni/nevaljani token; ostale greške — ostavi token i kasnije retryaj profil.
        if (provjera.status !== 401) return;
      } catch {
        // Mreža pala — ne briši token, boot ide dalje.
        return;
      }
      // Briši samo ako je još isti token — inače bi obrisali valjanu sesiju koju je drugi poziv upravo spremio.
      if (localStorage.getItem(KLJUC_GOST_TOKEN) === postojeci) {
        localStorage.removeItem(KLJUC_GOST_TOKEN);
        localStorage.removeItem(KLJUC_ONBORDING_ZAVRSEN);
        zadnjiValjaniGostToken = null;
      } else {
        return;
      }
    }

    const gostPrijeStvaranja = localStorage.getItem(KLJUC_GOST_TOKEN);
    for (let pokusaj = 0; pokusaj < 3; pokusaj += 1) {
      try {
        const odgovor = await fetch(apiUrl('/racuni/gost-sesija'), { method: 'POST' });
        if (!odgovor.ok) {
          if (pokusaj < 2) await new Promise((r) => setTimeout(r, 200 * (pokusaj + 1)));
          continue;
        }
        const tijelo = (await odgovor.json()) as { token?: string };
        if (tijelo.token) {
          if (
            localStorage.getItem(KLJUC_SESIJSKI_TOKEN)
            || localStorage.getItem(KLJUC_GOST_TOKEN) !== gostPrijeStvaranja
          ) {
            return;
          }
          localStorage.setItem(KLJUC_GOST_TOKEN, tijelo.token);
          zadnjiValjaniGostToken = tijelo.token;
          return;
        }
      } catch {
        if (pokusaj < 2) await new Promise((r) => setTimeout(r, 200 * (pokusaj + 1)));
      }
    }
  })().finally(() => {
    gostSesijaUTijeku = null;
  });

  return gostSesijaUTijeku;
}

/** Sprema nečitljivi sesijski token nakon prijave/registracije (racuni/sesije.ts na serveru). */
export function spremiSesijskiToken(
  token: string,
  opcije: { postojeciRacun?: boolean } = {},
): void {
  localStorage.setItem(KLJUC_SESIJSKI_TOKEN, token);
  localStorage.removeItem(KLJUC_GOST_TOKEN);
  if (opcije.postojeciRacun) oznaciTutorialOdradenim(localStorage);
}

/** Samo sesijski token. Za odjavu + novi gost koristi `prijediNaGostujucuSesiju`. */
export function obrisiSesijskiToken(): void {
  localStorage.removeItem(KLJUC_SESIJSKI_TOKEN);
}

/** Odjavljuje račun i stvara potpuno novi gostujući identitet za samostalnu igru. */
export async function prijediNaGostujucuSesiju(ocekivaniToken?: string): Promise<boolean> {
  if (typeof localStorage === 'undefined') return false;
  const trenutniToken = dohvatiAuthToken();
  if (ocekivaniToken !== undefined && trenutniToken !== ocekivaniToken) return false;
  oznaciTutorialOdradenim(localStorage);
  localStorage.removeItem(KLJUC_SESIJSKI_TOKEN);
  localStorage.removeItem(KLJUC_GOST_TOKEN);
  localStorage.removeItem(KLJUC_ONBORDING_ZAVRSEN);
  zadnjiValjaniGostToken = null;
  await inicijalizirajGostSesiju();
  return true;
}

/** Token koji se koristi za autentikaciju - sesijski (nakon prijave) ili gost UUID. */
export function dohvatiAuthToken(): string {
  if (typeof localStorage === 'undefined') return dohvatiGostToken();
  return localStorage.getItem(KLJUC_SESIJSKI_TOKEN) ?? dohvatiGostToken();
}

/** Ima li korisnik sesijski token (registriran/admin) ili je gost. */
export function jeRegistriranKorisnik(): boolean {
  if (typeof localStorage === 'undefined') return false;
  return localStorage.getItem(KLJUC_SESIJSKI_TOKEN) !== null;
}

