/** HTTP helper s izričitim Bearer, cookie-only ili postojećim-token ugovorom. */
import { apiUrl } from './api-url.js';
import { dohvatiAuthToken, osigurajAuthToken } from './identitet.js';

export class ApiGreska extends Error {
  readonly status: number;
  readonly kod?: string;
  readonly tijelo: Record<string, unknown>;
  readonly #authTokenZaZahtjev: string | null;

  constructor(
    status: number,
    poruka: string,
    tijelo: Record<string, unknown> = {},
    authTokenZaZahtjev: string | null = null,
  ) {
    super(poruka);
    this.name = 'ApiGreska';
    this.status = status;
    this.kod = typeof tijelo.kod === 'string' ? tijelo.kod : undefined;
    this.tijelo = tijelo;
    this.#authTokenZaZahtjev = authTokenZaZahtjev;
  }

  dohvatiAuthTokenZaZahtjev(): string | null {
    return this.#authTokenZaZahtjev;
  }
}

export interface ApiOdgovorSAuthTokenom<T> {
  tijelo: T;
  authToken: string;
}

export async function apiSAuthTokenom<T>(
  putanja: string,
  opcije: RequestInit = {},
): Promise<ApiOdgovorSAuthTokenom<T>> {
  const token = await osigurajAuthToken();
  const odgovor = await posaljiApiZahtjev<T>(putanja, opcije, token);
  return { tijelo: odgovor.tijelo, authToken: token };
}

export async function apiSKolacicima<T>(putanja: string, opcije: RequestInit = {}): Promise<T> {
  return (await posaljiApiZahtjev<T>(putanja, opcije, null)).tijelo;
}

export async function apiSOdgovoromSPostojecimTokenom<T>(
  putanja: string,
  opcije: RequestInit = {},
): Promise<ApiOdgovorSAuthTokenom<T>> {
  const token = dohvatiAuthToken();
  if (!token) {
    throw new ApiGreska(409, 'Izvorni identitet više nije dostupan. Pokreni postupak ponovno.', {
      ok: false,
      kod: 'IDENTITET_NEODGOVARA',
      greska: 'Izvorni identitet više nije dostupan. Pokreni postupak ponovno.',
    });
  }
  const odgovor = await posaljiApiZahtjev<T>(putanja, opcije, token);
  return { tijelo: odgovor.tijelo, authToken: token };
}

async function posaljiApiZahtjev<T>(
  putanja: string,
  opcije: RequestInit,
  token: string | null,
): Promise<{ tijelo: T; authToken: string | null }> {
  const odgovor = await fetch(apiUrl(putanja), {
    ...opcije,
    credentials: 'include',
    headers: {
      ...(opcije.body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...opcije.headers,
    },
  });
  const tijelo = (await odgovor.json()) as T & { ok: boolean; greska?: string; kod?: string };
  if (!odgovor.ok || tijelo.ok === false) {
    const zapis = tijelo as unknown as Record<string, unknown>;
    throw new ApiGreska(
      odgovor.status,
      (typeof tijelo.greska === 'string' ? tijelo.greska : null) ??
        `Zahtjev nije uspio (${odgovor.status})`,
      zapis,
      token,
    );
  }
  return { tijelo, authToken: token };
}

export async function api<T>(putanja: string, opcije: RequestInit = {}): Promise<T> {
  return (await apiSAuthTokenom<T>(putanja, opcije)).tijelo;
}
