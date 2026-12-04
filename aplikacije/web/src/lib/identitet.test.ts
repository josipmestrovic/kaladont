import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  dohvatiAuthToken,
  jeAuthPrijelazAktivan,
  pricekajZavrsetakAuthPrijelaza,
  prijediNaGostujucuSesiju,
  spremiSesijskiToken,
  zapocniAuthPrijelaz,
} from './identitet.js';

const KLJUC_GOST_TOKEN = 'kaladont_gost_token';
const KLJUC_SESIJSKI_TOKEN = 'kaladont_sesijski_token';

let pohrana: Map<string, string>;

beforeEach(() => {
  pohrana = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (kljuc: string) => pohrana.get(kljuc) ?? null,
    setItem: (kljuc: string, vrijednost: string) => pohrana.set(kljuc, vrijednost),
    removeItem: (kljuc: string) => pohrana.delete(kljuc),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function kontrolnaVrata() {
  let otvori!: () => void;
  const spremnost = new Promise<void>((resolve) => {
    otvori = resolve;
  });
  return { spremnost, otvori };
}

describe('kontinuitet tokena identiteta', () => {
  it('ne briše noviji token ako je očekivani token već promijenjen', async () => {
    pohrana.set(KLJUC_GOST_TOKEN, 'gost.stari');
    spremiSesijskiToken('sesija.nova');

    await expect(prijediNaGostujucuSesiju('gost.stari')).resolves.toBe(false);
    expect(dohvatiAuthToken()).toBe('sesija.nova');
  });

  it('zakašnjelo mintanje gosta ne prepisuje token spremljen tijekom fetch-a', async () => {
    pohrana.set(KLJUC_SESIJSKI_TOKEN, 'sesija.istekla');
    const pozvan = kontrolnaVrata();
    const nastavi = kontrolnaVrata();
    vi.stubGlobal('fetch', vi.fn(async () => {
      pozvan.otvori();
      await nastavi.spremnost;
      return {
        ok: true,
        json: async () => ({ token: 'gost.zakasnjeli' }),
      };
    }));

    const prijelaz = prijediNaGostujucuSesiju('sesija.istekla');
    await pozvan.spremnost;
    spremiSesijskiToken('sesija.nova');
    nastavi.otvori();
    await prijelaz;

    expect(dohvatiAuthToken()).toBe('sesija.nova');
    expect(pohrana.has(KLJUC_GOST_TOKEN)).toBe(false);
  });

  it('socket oporavak čeka aktivni HTTP auth prijelaz', async () => {
    const zavrsi = zapocniAuthPrijelaz();
    let cekanjeZavrseno = false;
    const cekanje = pricekajZavrsetakAuthPrijelaza().then(() => {
      cekanjeZavrseno = true;
    });

    await Promise.resolve();
    expect(jeAuthPrijelazAktivan()).toBe(true);
    expect(cekanjeZavrseno).toBe(false);
    zavrsi();
    await cekanje;
    expect(jeAuthPrijelazAktivan()).toBe(false);
    expect(cekanjeZavrseno).toBe(true);
  });
});
