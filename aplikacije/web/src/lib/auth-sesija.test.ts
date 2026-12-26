import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const stanje = vi.hoisted(() => ({
  token: 'gost.izvorni',
  zavrsi: vi.fn(),
  spremi: vi.fn(),
  zapocni: vi.fn(),
  osvjezi: vi.fn(),
}));

vi.mock('./identitet.js', () => ({
  dohvatiAuthToken: () => stanje.token,
  jeRegistriranKorisnik: () => !stanje.token.startsWith('gost.'),
  spremiSesijskiToken: (token: string) => {
    stanje.token = token;
    stanje.spremi(token);
  },
  zapocniAuthPrijelaz: () => {
    stanje.zapocni();
    return stanje.zavrsi;
  },
}));

vi.mock('./socket.js', () => ({
  osvjeziSocketIdentitet: () => stanje.osvjezi(),
}));

import { primijeniAutentificiranuSesiju } from './auth-sesija.js';

describe('primjenjivanje autentificirane sesije', () => {
  beforeEach(() => {
    stanje.token = 'gost.izvorni';
    stanje.zavrsi.mockReset();
    stanje.spremi.mockReset();
    stanje.zapocni.mockReset();
    stanje.osvjezi.mockReset().mockResolvedValue(undefined);
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200 })));
    vi.stubGlobal('window', { dispatchEvent: vi.fn() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('primjenjuje isti token samo jednom uz auth prijelaz i novi socket', async () => {
    await primijeniAutentificiranuSesiju('sesija.novi', 'gost.izvorni');
    await primijeniAutentificiranuSesiju('sesija.novi', 'gost.izvorni');

    expect(stanje.spremi).toHaveBeenCalledTimes(1);
    expect(stanje.zapocni).toHaveBeenCalledTimes(1);
    expect(stanje.osvjezi).toHaveBeenCalledTimes(1);
    expect(stanje.zavrsi).toHaveBeenCalledTimes(1);
    expect(window.dispatchEvent).toHaveBeenCalledTimes(1);
  });

  it('ne prepisuje identitet koji je u međuvremenu postavila druga kartica', async () => {
    stanje.token = 'sesija.druga-kartica';

    await expect(
      primijeniAutentificiranuSesiju('sesija.zakasnjeli-odgovor', 'gost.izvorni'),
    ).resolves.toBe(false);

    expect(stanje.spremi).not.toHaveBeenCalled();
    expect(stanje.zapocni).not.toHaveBeenCalled();
    expect(window.dispatchEvent).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/racuni/sesija/opozovi-zastarjelu'),
      expect.objectContaining({
        method: 'POST',
        keepalive: true,
        headers: expect.objectContaining({
          authorization: 'Bearer sesija.zakasnjeli-odgovor',
        }),
      }),
    );
  });

  it('ne čeka spor socket za primjenu sesije, ali zadržava auth lock', async () => {
    let otpustiSocket!: () => void;
    stanje.osvjezi.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          otpustiSocket = resolve;
        }),
    );

    const primjena = primijeniAutentificiranuSesiju('sesija.zakasnjeni', 'gost.izvorni');
    await expect(primjena).resolves.toBe(true);
    expect(stanje.zavrsi).not.toHaveBeenCalled();
    expect(window.dispatchEvent).toHaveBeenCalledTimes(1);
    otpustiSocket();
    await vi.waitFor(() => {
      expect(stanje.zavrsi).toHaveBeenCalledTimes(1);
    });
  });

  it('primjenjuje izdanu sesiju i nakon odlaska vlasnika callback prikaza', async () => {
    let otpustiOdgovor!: (token: string) => void;
    const odgovor = new Promise<string>((resolve) => {
      otpustiOdgovor = resolve;
    });
    let prikazAktivan = true;
    const obrada = odgovor.then((token) =>
      primijeniAutentificiranuSesiju(token, 'gost.izvorni'),
    );

    prikazAktivan = false;
    otpustiOdgovor('sesija.nakon-unmounta');
    await expect(obrada).resolves.toBe(true);

    expect(prikazAktivan).toBe(false);
    expect(stanje.spremi).toHaveBeenCalledWith('sesija.nakon-unmounta');
    expect(window.dispatchEvent).toHaveBeenCalledTimes(1);
  });

  it('ne proglašava odbijeni prijelaz sigurnim ako opoziv zakašnjele sesije pada', async () => {
    stanje.token = 'sesija.druga-kartica';
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503 })));

    await expect(
      primijeniAutentificiranuSesiju(
        'sesija.zakasnjeli-odgovor',
        'gost.izvorni',
      ),
    ).rejects.toThrow('zastarjela sesija nije sigurno opozvana');
    expect(stanje.token).toBe('sesija.druga-kartica');
    expect(window.dispatchEvent).not.toHaveBeenCalled();
  });
});
