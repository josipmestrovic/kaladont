import {
  api,
  ApiGreska,
  apiSKolacicima,
  apiSOdgovoromSPostojecimTokenom,
  type ApiOdgovorSAuthTokenom,
} from './api.js';
import { apiUrl } from './api-url.js';
import { osvjeziGostSesijuNakon401 } from './identitet.js';
import { jeSiguranPovratniPut } from 'zajednicko';

const KLJUC_REVIJE_REGISTRACIJE = 'kaladont_registracija_revizija';

function objaviPromjenuRegistracije(referenca: string): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(
    KLJUC_REVIJE_REGISTRACIJE,
    `${referenca}:${Date.now()}:${Math.random().toString(36).slice(2)}`,
  );
}

export interface AuthKonfiguracija {
  emailOnboardingOmogucen: boolean;
  googleAuthOmogucen: boolean;
  googleNovaRegistracijaOmogucena: boolean;
}

export type StatusRegistracijeNaCekanju =
  | {
      aktivan: true;
      registracijaId: string;
      status: string;
      emailPotvrdjen: boolean;
      maskiraniEmail: string | null;
      istice: string;
      smijeResendati: boolean;
      resendCooldownMs: number;
      metoda: 'email' | 'google' | string;
      trebaLozinku: boolean;
      trebaUvjete: boolean;
      predlozeniNadimak: string | null;
    }
  | {
      aktivan: false;
    };

export type GoogleNamjera = 'prijava' | 'registracija' | 'povezivanje';

export type GoogleHandoffIshod =
  | 'prijavljen'
  | 'potrebno_dovrsavanje_registracije'
  | 'potrebna_potvrda_emaila'
  | 'potrebno_povezivanje'
  | 'istekao_ili_neuspjesan';

export interface GoogleHandoffOdgovor {
  tip: GoogleHandoffIshod;
  sesijskiToken?: string;
}

export async function dohvatiAuthKonfiguraciju(): Promise<AuthKonfiguracija> {
  const odgovor = await fetch(apiUrl('/racuni/auth-konfiguracija'), {
    credentials: 'include',
  });
  const sirovo: unknown = await odgovor.json();
  const tijelo: Partial<AuthKonfiguracija> & {
    ok?: boolean;
    greska?: string;
  } =
    sirovo && typeof sirovo === 'object'
      ? (sirovo as Partial<AuthKonfiguracija> & {
          ok?: boolean;
          greska?: string;
        })
      : {};
  if (
    !odgovor.ok ||
    tijelo.ok !== true ||
    typeof tijelo.emailOnboardingOmogucen !== 'boolean' ||
    typeof tijelo.googleAuthOmogucen !== 'boolean' ||
    typeof tijelo.googleNovaRegistracijaOmogucena !== 'boolean'
  ) {
    throw new Error(tijelo.greska ?? 'Načini prijave nisu dostupni.');
  }
  return {
    emailOnboardingOmogucen: tijelo.emailOnboardingOmogucen,
    googleAuthOmogucen: tijelo.googleAuthOmogucen,
    googleNovaRegistracijaOmogucena: tijelo.googleNovaRegistracijaOmogucena,
  };
}

export async function dohvatiStatusRegistracije(): Promise<StatusRegistracijeNaCekanju> {
  return apiSKolacicima<StatusRegistracijeNaCekanju>('/racuni/registracija/status');
}

export async function zapocniEmailRegistraciju(ulaz: {
  email: string;
  potvrdaDob16: true;
  prihvacamUvjete: true;
}): Promise<{
  registracijaId: string;
  slanjeEmaila: 'poslano' | 'nepotvrdeno';
  istice: string;
  uvjetiVerzija: string;
}> {
  const odgovor = await api<{
    registracijaId: string;
    slanjeEmaila: 'poslano' | 'nepotvrdeno';
    istice: string;
    uvjetiVerzija: string;
  }>('/racuni/registracija/pocetak', {
    method: 'POST',
    body: JSON.stringify(ulaz),
  });
  objaviPromjenuRegistracije(odgovor.registracijaId);
  return odgovor;
}

export async function potvrdiEmailRegistracije(token: string): Promise<{
  emailPotvrdjen: boolean;
  istice: string;
  novoPotvrden: boolean;
}> {
  const odgovor = await apiSKolacicima<{
    emailPotvrdjen: boolean;
    istice: string;
    novoPotvrden: boolean;
  }>('/racuni/registracija/potvrda', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
  objaviPromjenuRegistracije('potvrdjeno');
  return odgovor;
}

export async function ponovnoPosaljiPotvrduRegistracije(registracijaId: string): Promise<{
  registracijaId: string;
  slanjeEmaila: 'poslano' | 'nepotvrdeno';
  istice: string;
  resendCooldownMs: number;
}> {
  const odgovor = await apiSKolacicima<{
    registracijaId: string;
    slanjeEmaila: 'poslano' | 'nepotvrdeno';
    istice: string;
    resendCooldownMs: number;
  }>('/racuni/registracija/ponovno-poslati', {
    method: 'POST',
    body: JSON.stringify({ registracijaId }),
  });
  objaviPromjenuRegistracije(odgovor.registracijaId);
  return odgovor;
}

export function jeKljucRevizijeRegistracije(kljuc: string | null): boolean {
  return kljuc === KLJUC_REVIJE_REGISTRACIJE;
}

export async function dovrsiRegistraciju(ulaz: {
  nadimak: string;
  lozinka?: string;
  potvrdaDob16?: true;
  prihvacamUvjete?: true;
}): Promise<
  ApiOdgovorSAuthTokenom<{
    igracId: string;
    sesijskiToken: string;
    emailPotvrdjen: true;
  }>
> {
  return apiSOdgovoromSPostojecimTokenom<{
    igracId: string;
    sesijskiToken: string;
    emailPotvrdjen: true;
  }>('/racuni/registracija/dovrsi', {
    method: 'POST',
    body: JSON.stringify(ulaz),
  });
}

export function siguranPovratniPut(put: string | null): string {
  return put && jeSiguranPovratniPut(put) ? put : '/';
}

export function jeDopustenaGoogleAutorizacijskaAdresa(adresa: string): boolean {
  try {
    const url = new URL(adresa);
    if (url.origin === 'https://accounts.google.com' && !url.username && !url.password) {
      return true;
    }
    return Boolean(
      import.meta.env.DEV &&
      url.protocol === 'http:' &&
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]'),
    );
  } catch {
    return false;
  }
}

async function zatraziGooglePocetak(ulaz: {
  namjera: GoogleNamjera;
  povratniPut: string;
  potvrdaDob16?: true;
  prihvacamUvjete?: true;
}): Promise<string> {
  const odgovor = await api<{ preusmjeriNa: string }>('/racuni/google/pocetak', {
    method: 'POST',
    body: JSON.stringify(ulaz),
  });
  if (!jeDopustenaGoogleAutorizacijskaAdresa(odgovor.preusmjeriNa)) {
    throw new Error('Google prijava vratila je neispravno odredište.');
  }
  objaviPromjenuRegistracije('google-pocetak');
  return odgovor.preusmjeriNa;
}

export async function zapocniGoogleAutentikaciju(ulaz: {
  namjera: GoogleNamjera;
  povratniPut: string;
  potvrdaDob16?: true;
  prihvacamUvjete?: true;
}): Promise<string> {
  try {
    return await zatraziGooglePocetak(ulaz);
  } catch (greska) {
    if (!(greska instanceof ApiGreska) || greska.kod !== 'SESIJA_ISTEKLA') throw greska;
    const osvjezen = await osvjeziGostSesijuNakon401({
      ocekivaniToken: greska.dohvatiAuthTokenZaZahtjev(),
    });
    if (!osvjezen) throw greska;
    return zatraziGooglePocetak(ulaz);
  }
}

export async function dovrsiGoogleAutentikaciju(lozinka?: string): Promise<
  ApiOdgovorSAuthTokenom<GoogleHandoffOdgovor>
> {
  const rezultat = await apiSOdgovoromSPostojecimTokenom<GoogleHandoffOdgovor>(
    '/racuni/auth/handoff',
    {
      method: 'POST',
      body: JSON.stringify(lozinka ? { lozinka } : {}),
    },
  );
  const odgovor = rezultat.tijelo;
  const dopusteniIshodi: GoogleHandoffIshod[] = [
    'prijavljen',
    'potrebno_dovrsavanje_registracije',
    'potrebna_potvrda_emaila',
    'potrebno_povezivanje',
    'istekao_ili_neuspjesan',
  ];
  if (!dopusteniIshodi.includes(odgovor.tip)) {
    throw new Error('Google prijava vratila je nepoznat ishod.');
  }
  if (odgovor.tip === 'prijavljen' && typeof odgovor.sesijskiToken !== 'string') {
    throw new Error('Google prijava nije vratila valjanu sesiju.');
  }
  objaviPromjenuRegistracije(`google-${odgovor.tip}`);
  return rezultat;
}
