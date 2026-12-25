import { describe, expect, it, vi } from 'vitest';
import {
  stvoriProfilResurs,
  type ProfilApiOdgovor,
  type ProfilSnapshot,
} from './profil-resurs.js';
import { sljedecaRevizijaDohvata } from './revizija-dohvata.js';

const AUTH_TOKEN = 'gost.test';

function authOdgovor(
  tijelo: ProfilSnapshot,
  authToken = AUTH_TOKEN,
): ProfilApiOdgovor {
  return { tijelo, authToken };
}

function bazaProfila(nadimak: string): ProfilSnapshot {
  return {
    igracId: 'igrac-test',
    nadimak,
    avatarId: 1,
    rang: 'Piskaralo',
    rang1v1: null,
    email: null,
    vrsta: 'gost',
    avatarConfig: null,
    iskustvo: { razina: 1, ukupno: 0, uRazini: 0, doIduce: 240 },
  };
}

describe('profil-resurs', () => {
  it('dijeli jedan in-flight GET između paralelnih poziva', async () => {
    let pozivi = 0;
    let otkazi!: (v: ProfilSnapshot) => void;
    const api = vi.fn(async () => {
      pozivi += 1;
      const tijelo = await new Promise<ProfilSnapshot>((resolve) => {
        otkazi = resolve;
      });
      return authOdgovor(tijelo);
    });
    const resurs = stvoriProfilResurs({
      api,
      oporavi401: async () => null,
      jeApiGreska401: () => false,
      dohvatiAuthTokenZa401: () => null,
      dohvatiTrenutniAuthToken: () => AUTH_TOKEN,
    });

    const a = resurs.osiguraj();
    const b = resurs.osiguraj();
    expect(pozivi).toBe(1);
    otkazi(bazaProfila('Gost'));
    await Promise.all([a, b]);
    expect(pozivi).toBe(1);
    expect(resurs.snapshot?.nadimak).toBe('Gost');
    expect(resurs.status).toBe('spreman');
    expect(resurs.potpun).toBe(true);
  });

  it('zanemaruje kasni odgovor nakon invalidacije', async () => {
    let otkazi!: (v: ProfilSnapshot) => void;
    const api = vi.fn(async () => {
      const tijelo = await new Promise<ProfilSnapshot>((resolve) => {
        otkazi = resolve;
      });
      return authOdgovor(tijelo);
    });
    const resurs = stvoriProfilResurs({
      api,
      oporavi401: async () => null,
      jeApiGreska401: () => false,
      dohvatiAuthTokenZa401: () => null,
      dohvatiTrenutniAuthToken: () => AUTH_TOKEN,
    });

    const prvi = resurs.osiguraj();
    resurs.invalidiraj();
    expect(resurs.snapshot).toBeNull();
    expect(resurs.status).toBe('prazno');

    otkazi(bazaProfila('Stari'));
    await prvi;
    expect(resurs.snapshot).toBeNull();
    expect(resurs.status).toBe('prazno');
  });

  it('forsirani refresh zamjenjuje snapshot novim profilom', async () => {
    const api = vi
      .fn()
      .mockResolvedValueOnce(authOdgovor(bazaProfila('Prvi')))
      .mockResolvedValueOnce(authOdgovor({
        ...bazaProfila('Drugi'),
        email: 'a@b.c',
        vrsta: 'registriran',
      }));
    const resurs = stvoriProfilResurs({
      api,
      oporavi401: async () => null,
      jeApiGreska401: () => false,
      dohvatiAuthTokenZa401: () => null,
      dohvatiTrenutniAuthToken: () => AUTH_TOKEN,
    });

    await resurs.osiguraj();
    expect(resurs.snapshot?.nadimak).toBe('Prvi');
    await resurs.osiguraj({ forsaj: true });
    expect(resurs.snapshot?.nadimak).toBe('Drugi');
    expect(api).toHaveBeenCalledTimes(2);
  });

  it('nakon 401 oporavka uspijeva bez petlje', async () => {
    const oporavi401 = vi.fn(async () => 'gost.novi');
    const api = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('401'), { status: 401 }))
      .mockResolvedValueOnce(authOdgovor(
        bazaProfila('Oporavljen'),
        'gost.novi',
      ));
    const resurs = stvoriProfilResurs({
      api,
      oporavi401,
      jeApiGreska401: (g) => typeof g === 'object' && g !== null && 'status' in g && (g as { status: number }).status === 401,
      dohvatiAuthTokenZa401: () => 'gost.stari',
      dohvatiTrenutniAuthToken: () => 'gost.novi',
    });

    await resurs.osiguraj({ pokusaji: 2 });
    expect(oporavi401).toHaveBeenCalledTimes(1);
    expect(oporavi401).toHaveBeenCalledWith('gost.stari');
    expect(api).toHaveBeenCalledTimes(2);
    expect(resurs.snapshot?.nadimak).toBe('Oporavljen');
  });

  it('401 bez izvornog tokena ne pokreće auth oporavak', async () => {
    const oporavi401 = vi.fn(async () => null);
    const api = vi.fn(async () => {
      throw Object.assign(new Error('401'), { status: 401 });
    });
    const resurs = stvoriProfilResurs({
      api,
      oporavi401,
      jeApiGreska401: () => true,
      dohvatiAuthTokenZa401: () => null,
      dohvatiTrenutniAuthToken: () => AUTH_TOKEN,
    });

    await resurs.osiguraj({ pokusaji: 1 });
    expect(oporavi401).not.toHaveBeenCalled();
    expect(resurs.status).toBe('greska');
  });

  it('ne ponavlja 401 kada je drugi token preuzeo identitet', async () => {
    const oporavi401 = vi.fn(async () => null);
    const api = vi
      .fn()
      .mockRejectedValueOnce(Object.assign(new Error('401'), { status: 401 }))
      .mockResolvedValueOnce(authOdgovor({
        ...bazaProfila('Drugi račun'),
        vrsta: 'registriran' as const,
      }));
    const resurs = stvoriProfilResurs({
      api,
      oporavi401,
      jeApiGreska401: () => true,
      dohvatiAuthTokenZa401: () => 'gost.stari',
      dohvatiTrenutniAuthToken: () => 'sesija.novi-racun',
    });

    await resurs.osiguraj({ pokusaji: 2 });
    expect(oporavi401).toHaveBeenCalledWith('gost.stari');
    expect(api).toHaveBeenCalledTimes(1);
    expect(resurs.snapshot).toBeNull();
    expect(resurs.status).toBe('greska');
  });

  it('odbacuje stari odgovor i ponavlja dohvat za novi auth token', async () => {
    let trenutniToken = 'gost.stari';
    let otkazi!: (v: ProfilApiOdgovor) => void;
    const api = vi.fn()
      .mockImplementationOnce(async () =>
        await new Promise<ProfilApiOdgovor>((resolve) => {
          otkazi = resolve;
        })
      )
      .mockResolvedValueOnce(authOdgovor(
        { ...bazaProfila('Novi profil'), igracId: 'igrac-novi' },
        'sesija.novi-racun',
      ));
    const resurs = stvoriProfilResurs({
      api,
      oporavi401: async () => null,
      jeApiGreska401: () => false,
      dohvatiAuthTokenZa401: () => null,
      dohvatiTrenutniAuthToken: () => trenutniToken,
    });

    const dohvat = resurs.osiguraj();
    trenutniToken = 'sesija.novi-racun';
    otkazi(authOdgovor(bazaProfila('Stari profil'), 'gost.stari'));
    await dohvat;

    expect(resurs.snapshot).toMatchObject({
      igracId: 'igrac-novi',
      nadimak: 'Novi profil',
    });
    expect(resurs.status).toBe('spreman');
    expect(resurs.potpun).toBe(true);
    expect(api).toHaveBeenCalledTimes(2);
  });

  it('zastareli late odgovor čisti privatni snapshot i dohvaća novi identitet', async () => {
    let trenutniToken = 'sesija.stari';
    let otkaziDrugi!: (v: ProfilApiOdgovor) => void;
    const api = vi.fn()
      .mockResolvedValueOnce(authOdgovor(bazaProfila('Stari'), trenutniToken))
      .mockImplementationOnce(async () =>
        await new Promise<ProfilApiOdgovor>((resolve) => {
          otkaziDrugi = resolve;
        })
      )
      .mockResolvedValueOnce(authOdgovor(
        { ...bazaProfila('Novi'), igracId: 'igrac-novi' },
        'gost.novi',
      ));
    const resurs = stvoriProfilResurs({
      api,
      oporavi401: async () => null,
      jeApiGreska401: () => false,
      dohvatiAuthTokenZa401: () => null,
      dohvatiTrenutniAuthToken: () => trenutniToken,
    });

    await resurs.osiguraj();
    expect(resurs.snapshot?.nadimak).toBe('Stari');
    const osvjezenje = resurs.osiguraj({ forsaj: true });
    trenutniToken = 'gost.novi';
    otkaziDrugi(authOdgovor(bazaProfila('Prestar odgovor'), 'sesija.stari'));
    await osvjezenje;

    expect(resurs.snapshot).toMatchObject({
      igracId: 'igrac-novi',
      nadimak: 'Novi',
    });
    expect(resurs.status).toBe('spreman');
    expect(resurs.potpun).toBe(true);
  });

  it('zastarjeli 401 oporavak ne poništava profil novog identiteta', async () => {
    let otkaziOporavak!: (token: string | null) => void;
    const oporavi401 = vi.fn(async () =>
      await new Promise<string | null>((resolve) => {
        otkaziOporavak = resolve;
      })
    );
    const api = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('401'), { status: 401 }))
      .mockResolvedValueOnce(authOdgovor(bazaProfila('Novi identitet')));
    const resurs = stvoriProfilResurs({
      api,
      oporavi401,
      jeApiGreska401: (greska) =>
        typeof greska === 'object'
        && greska !== null
        && 'status' in greska
        && (greska as { status: number }).status === 401,
      dohvatiAuthTokenZa401: () => AUTH_TOKEN,
      dohvatiTrenutniAuthToken: () => AUTH_TOKEN,
    });

    const zastarjeli = resurs.osiguraj();
    await vi.waitFor(() => expect(oporavi401).toHaveBeenCalledTimes(1));
    resurs.invalidiraj();
    await resurs.osiguraj();
    expect(resurs.snapshot?.nadimak).toBe('Novi identitet');

    otkaziOporavak(null);
    await zastarjeli;
    expect(resurs.snapshot?.nadimak).toBe('Novi identitet');
    expect(resurs.status).toBe('spreman');
    expect(resurs.potpun).toBe(true);
  });

  it('forsirani refresh usred loada zanemaruje stari odgovor i dohvaća novi', async () => {
    let otkaziPrvi!: (v: ProfilSnapshot) => void;
    let pozivi = 0;
    const api = vi.fn(async () => {
      pozivi += 1;
      if (pozivi === 1) {
        const tijelo = await new Promise<ProfilSnapshot>((resolve) => {
          otkaziPrvi = resolve;
        });
        return authOdgovor(tijelo);
      }
      return authOdgovor(bazaProfila('Novi'));
    });
    const resurs = stvoriProfilResurs({
      api,
      oporavi401: async () => null,
      jeApiGreska401: () => false,
      dohvatiAuthTokenZa401: () => null,
      dohvatiTrenutniAuthToken: () => AUTH_TOKEN,
    });

    const prvi = resurs.osiguraj();
    const forsaj = resurs.osiguraj({ forsaj: true });
    otkaziPrvi(bazaProfila('Stari'));
    await Promise.all([prvi, forsaj]);
    expect(resurs.snapshot?.nadimak).toBe('Novi');
    expect(pozivi).toBe(2);
  });

  it('postaviIzSazetka hidrira snapshot bez HTTP-a', () => {
    const api = vi.fn();
    const resurs = stvoriProfilResurs({
      api,
      oporavi401: async () => null,
      jeApiGreska401: () => false,
      dohvatiAuthTokenZa401: () => null,
      dohvatiTrenutniAuthToken: () => AUTH_TOKEN,
    });
    resurs.postaviIzSazetka(
      bazaProfila('IzSazetka'),
      AUTH_TOKEN,
      sljedecaRevizijaDohvata(),
    );
    expect(api).not.toHaveBeenCalled();
    expect(resurs.status).toBe('spreman');
    expect(resurs.snapshot?.nadimak).toBe('IzSazetka');
    expect(resurs.potpun).toBe(false);
  });

  it('kasni sažetak ne poništava puni profil niti dohvat u tijeku', async () => {
    let otkaziPuniProfil!: (odgovor: ProfilApiOdgovor) => void;
    const api = vi.fn(async () =>
      await new Promise<ProfilApiOdgovor>((resolve) => {
        otkaziPuniProfil = resolve;
      })
    );
    const resurs = stvoriProfilResurs({
      api,
      oporavi401: async () => null,
      jeApiGreska401: () => false,
      dohvatiAuthTokenZa401: () => null,
      dohvatiTrenutniAuthToken: () => AUTH_TOKEN,
    });

    const puniDohvat = resurs.osiguraj();
    resurs.postaviIzSazetka(bazaProfila('Sažetak'), AUTH_TOKEN, 0);
    expect(resurs.snapshot).toBeNull();

    otkaziPuniProfil(authOdgovor(bazaProfila('Puni profil')));
    await puniDohvat;
    expect(resurs.snapshot?.nadimak).toBe('Puni profil');
    expect(resurs.status).toBe('spreman');
    expect(resurs.potpun).toBe(true);

    resurs.postaviIzSazetka({
      ...bazaProfila('Ažurirani sažetak'),
      rang: 'Zlatni',
    }, AUTH_TOKEN, 0);
    expect(resurs.snapshot?.nadimak).toBe('Puni profil');
    expect(resurs.snapshot?.rang).toBe('Piskaralo');
    expect(resurs.potpun).toBe(true);

    resurs.postaviIzSazetka({
      ...bazaProfila('Svježi sažetak'),
      rang: 'Zlatni',
    }, AUTH_TOKEN, sljedecaRevizijaDohvata());
    expect(resurs.snapshot?.nadimak).toBe('Svježi sažetak');
    expect(resurs.snapshot?.rang).toBe('Zlatni');
    expect(resurs.potpun).toBe(true);
  });

  it('zadržava noviji sažetak kada stariji puni dohvat padne', async () => {
    let odbij!: (greska: Error) => void;
    const api = vi.fn(async () =>
      await new Promise<ProfilApiOdgovor>((_resolve, reject) => {
        odbij = reject;
      })
    );
    const resurs = stvoriProfilResurs({
      api,
      oporavi401: async () => null,
      jeApiGreska401: () => false,
      dohvatiAuthTokenZa401: () => null,
      dohvatiTrenutniAuthToken: () => AUTH_TOKEN,
    });

    const dohvat = resurs.osiguraj({ pokusaji: 1 });
    resurs.postaviIzSazetka(
      bazaProfila('Valjan sažetak'),
      AUTH_TOKEN,
      sljedecaRevizijaDohvata(),
    );
    odbij(new Error('Mreža'));
    await dohvat;

    expect(resurs.snapshot?.nadimak).toBe('Valjan sažetak');
    expect(resurs.status).toBe('greska');
    expect(resurs.potpun).toBe(false);
  });

  it('sažetak drugog identiteta ne miješa pune podatke starog profila', async () => {
    let trenutniToken = 'sesija.stari';
    const api = vi.fn()
      .mockResolvedValueOnce(authOdgovor({
        ...bazaProfila('Stari registriran'),
        igracId: 'igrac-stari',
      }, trenutniToken))
      .mockResolvedValueOnce(authOdgovor({
        ...bazaProfila('Novi gost'),
        igracId: 'igrac-novi',
      }, 'gost.novi'));
    const resurs = stvoriProfilResurs({
      api,
      oporavi401: async () => null,
      jeApiGreska401: () => false,
      dohvatiAuthTokenZa401: () => null,
      dohvatiTrenutniAuthToken: () => trenutniToken,
    });
    await resurs.osiguraj();
    expect(resurs.potpun).toBe(true);

    trenutniToken = 'gost.novi';
    resurs.postaviIzSazetka({
      ...bazaProfila('Sažetak gosta'),
      igracId: 'igrac-novi',
    }, trenutniToken, sljedecaRevizijaDohvata());
    expect(resurs.potpun).toBe(false);
    await vi.waitFor(() => expect(resurs.potpun).toBe(true));

    expect(resurs.snapshot).toMatchObject({
      igracId: 'igrac-novi',
      nadimak: 'Novi gost',
    });
    expect(api).toHaveBeenCalledTimes(2);
  });

  it('paralelni forsaj dijeljenja završava u spreman statusu', async () => {
    let otkazi!: (v: ProfilSnapshot) => void;
    let pozivi = 0;
    const api = vi.fn(async () => {
      pozivi += 1;
      if (pozivi === 1) {
        const tijelo = await new Promise<ProfilSnapshot>((resolve) => {
          otkazi = resolve;
        });
        return authOdgovor(tijelo);
      }
      return authOdgovor(bazaProfila('Zajednicki'));
    });
    const resurs = stvoriProfilResurs({
      api,
      oporavi401: async () => null,
      jeApiGreska401: () => false,
      dohvatiAuthTokenZa401: () => null,
      dohvatiTrenutniAuthToken: () => AUTH_TOKEN,
    });

    const a = resurs.osiguraj({ forsaj: true });
    const b = resurs.osiguraj({ forsaj: true });
    otkazi(bazaProfila('Privremeni'));
    await Promise.all([a, b]);
    expect(resurs.status).toBe('spreman');
    expect(resurs.snapshot?.nadimak).toBe('Zajednicki');
    expect(pozivi).toBe(2);
  });

  it('prekinuti forsaj ne završava prije zamjenskog dohvata', async () => {
    let otkaziPrvi!: (v: ProfilSnapshot) => void;
    let otkaziDrugi!: (v: ProfilSnapshot) => void;
    let pozivi = 0;
    const api = vi.fn(async () => {
      pozivi += 1;
      const tijelo = await new Promise<ProfilSnapshot>((resolve) => {
        if (pozivi === 1) otkaziPrvi = resolve;
        else otkaziDrugi = resolve;
      });
      return authOdgovor(tijelo);
    });
    const resurs = stvoriProfilResurs({
      api,
      oporavi401: async () => null,
      jeApiGreska401: () => false,
      dohvatiAuthTokenZa401: () => null,
      dohvatiTrenutniAuthToken: () => AUTH_TOKEN,
    });

    const prvi = resurs.osiguraj({ forsaj: true });
    await vi.waitFor(() => expect(pozivi).toBe(1));
    const drugi = resurs.osiguraj({ forsaj: true });
    let prviGotov = false;
    void prvi.then(() => {
      prviGotov = true;
    });
    otkaziPrvi(bazaProfila('Stari'));
    await vi.waitFor(() => expect(pozivi).toBe(2));
    expect(prviGotov).toBe(false);
    expect(resurs.snapshot?.nadimak).not.toBe('Stari');
    otkaziDrugi(bazaProfila('Novi'));
    await Promise.all([prvi, drugi]);
    expect(prviGotov).toBe(true);
    expect(resurs.snapshot?.nadimak).toBe('Novi');
  });

  it('invalidacija gasi odspojenu petlju prije zamjenskog dohvata', async () => {
    let otkaziPrvi!: (v: ProfilSnapshot) => void;
    let otkaziDrugi!: (v: ProfilSnapshot) => void;
    let pozivi = 0;
    const api = vi.fn(async () => {
      pozivi += 1;
      const tijelo = await new Promise<ProfilSnapshot>((resolve) => {
        if (pozivi === 1) otkaziPrvi = resolve;
        else otkaziDrugi = resolve;
      });
      return authOdgovor(tijelo);
    });
    const resurs = stvoriProfilResurs({
      api,
      oporavi401: async () => null,
      jeApiGreska401: () => false,
      dohvatiAuthTokenZa401: () => null,
      dohvatiTrenutniAuthToken: () => AUTH_TOKEN,
    });

    const prvi = resurs.osiguraj();
    await vi.waitFor(() => expect(pozivi).toBe(1));
    resurs.invalidiraj();
    const drugi = resurs.osiguraj();
    await vi.waitFor(() => expect(pozivi).toBe(2));
    otkaziPrvi(bazaProfila('Stari'));
    await prvi;
    expect(pozivi).toBe(2);
    expect(resurs.snapshot?.nadimak).not.toBe('Stari');
    otkaziDrugi(bazaProfila('Novi'));
    await drugi;
    expect(resurs.snapshot?.nadimak).toBe('Novi');
    expect(resurs.potpun).toBe(true);
  });
});
