import { describe, expect, it, vi } from 'vitest';
import {
  stvoriProfilResurs,
  type ProfilApiOdgovor,
  type ProfilSnapshot,
} from './profil-resurs.js';

const AUTH_TOKEN = 'gost.test';

function authOdgovor(
  tijelo: ProfilSnapshot,
  authToken = AUTH_TOKEN,
): ProfilApiOdgovor {
  return { tijelo, authToken };
}

function bazaProfila(nadimak: string): ProfilSnapshot {
  return {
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

  it('odbacuje uspješan odgovor ako se auth token promijeni tijekom zahtjeva', async () => {
    let trenutniToken = 'gost.stari';
    let otkazi!: (v: ProfilApiOdgovor) => void;
    const api = vi.fn(async () => await new Promise<ProfilApiOdgovor>((resolve) => {
      otkazi = resolve;
    }));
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

    expect(resurs.snapshot).toBeNull();
    expect(resurs.status).toBe('greska');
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
    resurs.postaviIzSazetka(bazaProfila('IzSazetka'));
    expect(api).not.toHaveBeenCalled();
    expect(resurs.status).toBe('spreman');
    expect(resurs.snapshot?.nadimak).toBe('IzSazetka');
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
});
