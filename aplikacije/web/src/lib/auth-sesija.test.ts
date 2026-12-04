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
  });

  it('ne objavljuje prijelaz ako druga kartica promijeni token tijekom socket osvježavanja', async () => {
    let otpustiSocket!: () => void;
    stanje.osvjezi.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          otpustiSocket = resolve;
        }),
    );

    const primjena = primijeniAutentificiranuSesiju('sesija.zakasnjeni', 'gost.izvorni');
    stanje.token = 'sesija.druga-kartica';
    otpustiSocket();

    await expect(primjena).resolves.toBe(false);
    expect(stanje.spremi).toHaveBeenCalledTimes(1);
    expect(window.dispatchEvent).not.toHaveBeenCalled();
  });
});
