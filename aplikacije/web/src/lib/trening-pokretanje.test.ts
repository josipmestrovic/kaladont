import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  idiNaPartiju,
  postaviNavigacijaOvisnostiZaTestove,
  resetirajNavigacijuPartijeZaTestove,
} from './navigacija-partija.js';
import { stvoriPokretanjeTreninga, type TreningSocket } from './trening-pokretanje.js';

afterEach(() => {
  resetirajNavigacijuPartijeZaTestove();
  postaviNavigacijaOvisnostiZaTestove(null);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function mockSocket() {
  const handleri = new Map<string, Set<(...args: unknown[]) => void>>();
  let zadnjiEmit: {
    payload: unknown;
    potvrda: (ishod: unknown) => void;
  } | null = null;
  const socket: TreningSocket = {
    emit: (_dogadaj, payload, potvrda) => {
      zadnjiEmit = { payload, potvrda: potvrda as (ishod: unknown) => void };
    },
    on: (dogadaj, handler) => {
      const skup = handleri.get(dogadaj) ?? new Set();
      skup.add(handler as (...args: unknown[]) => void);
      handleri.set(dogadaj, skup);
    },
    off: (dogadaj, handler) => {
      handleri.get(dogadaj)?.delete(handler as (...args: unknown[]) => void);
    },
  };
  return {
    socket,
    emitaj: (dogadaj: string, payload: unknown) => {
      for (const h of handleri.get(dogadaj) ?? []) h(payload);
    },
    zadnjiEmit: () => zadnjiEmit,
  };
}

describe('stvoriPokretanjeTreninga', () => {
  it('jedan emit; drugi klik tijekom pending je no-op', () => {
    const { socket, zadnjiEmit } = mockSocket();
    const onPending = vi.fn();
    const kontroler = stvoriPokretanjeTreninga({
      dohvatiSocket: () => socket,
      dohvatiPartijaId: () => null,
      dohvatiKontekst: () => null,
      onPending,
      onPoruka: vi.fn(),
    });

    kontroler.zapocni({ profileId: 'iskusni', brojRacunala: 1, izvor: 'trening' });
    kontroler.zapocni({ profileId: 'iskusni', brojRacunala: 2, izvor: 'trening' });

    expect(onPending).toHaveBeenCalledWith(true);
    expect(zadnjiEmit()?.payload).toMatchObject({ brojRacunala: 1, profileId: 'iskusni' });
    expect(kontroler.dohvatiPokusajZaTestove()).toBe(1);
  });

  it('ACK timeout otključava pending; zakašnjeli ACK i događaj starog pokušaja ne navigiraju', async () => {
    vi.useFakeTimers();
    const goto = vi.fn(() => Promise.resolve());
    postaviNavigacijaOvisnostiZaTestove({
      goto,
      preloadCode: vi.fn(() => Promise.resolve()),
    });
    const { socket, zadnjiEmit, emitaj } = mockSocket();
    const onPoruka = vi.fn();
    const kontroler = stvoriPokretanjeTreninga({
      dohvatiSocket: () => socket,
      dohvatiPartijaId: () => null,
      dohvatiKontekst: () => 'trening',
      onPending: vi.fn(),
      onPoruka,
    });
    kontroler.pretplatiSocket();

    kontroler.zapocni({ profileId: 'iskusni', brojRacunala: 1, izvor: 'trening' });
    const stariAck = zadnjiEmit()!.potvrda;
    await vi.advanceTimersByTimeAsync(8_000);
    expect(onPoruka).toHaveBeenCalledWith('Poslužitelj ne odgovara. Pokušaj ponovno.');
    expect(kontroler.jeAktivan()).toBe(false);

    stariAck({ pokrenut: true });
    emitaj('partija:pocetak', {
      partijaId: 'p-stara',
      kontekst: 'trening',
      pocetakIso: null,
    });
    await Promise.resolve();
    expect(goto).not.toHaveBeenCalled();
  });

  it('valjan pocetak gasi ACK timeout, drži pending i navigira bez replaceState za trening', async () => {
    vi.useFakeTimers();
    const goto = vi.fn(() => Promise.resolve());
    postaviNavigacijaOvisnostiZaTestove({
      goto,
      preloadCode: vi.fn(() => Promise.resolve()),
    });
    const { socket, zadnjiEmit, emitaj } = mockSocket();
    const onPending = vi.fn();
    const onPoruka = vi.fn();
    const kontroler = stvoriPokretanjeTreninga({
      dohvatiSocket: () => socket,
      dohvatiPartijaId: () => 'p-trening',
      dohvatiKontekst: () => 'trening',
      onPending,
      onPoruka,
    });
    kontroler.pretplatiSocket();
    kontroler.zapocni({ profileId: 'iskusni', brojRacunala: 1, izvor: 'trening', replaceState: false });
    zadnjiEmit()!.potvrda({ pokrenut: true });
    expect(kontroler.jeAktivan()).toBe(true);

    emitaj('partija:pocetak', {
      partijaId: 'p-trening',
      kontekst: 'trening',
      pocetakIso: null,
      fazaPocetka: 'priprema',
    });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));
    expect(goto).toHaveBeenCalledWith('/partija/p-trening', undefined);
    expect(kontroler.jeAktivan()).toBe(true);

    await vi.advanceTimersByTimeAsync(8_000);
    expect(onPoruka).not.toHaveBeenCalledWith('Poslužitelj ne odgovara. Pokušaj ponovno.');
  });

  it('tuđi kontekst i zakašnjeli događaj nakon odustajanja ne navigiraju', async () => {
    const goto = vi.fn(() => Promise.resolve());
    postaviNavigacijaOvisnostiZaTestove({
      goto,
      preloadCode: vi.fn(() => Promise.resolve()),
    });
    const { socket, emitaj } = mockSocket();
    const kontroler = stvoriPokretanjeTreninga({
      dohvatiSocket: () => socket,
      dohvatiPartijaId: () => 'p1',
      dohvatiKontekst: () => 'izazov',
      onPending: vi.fn(),
      onPoruka: vi.fn(),
    });
    kontroler.pretplatiSocket();
    kontroler.zapocni({ profileId: 'iskusni', brojRacunala: 1, izvor: 'trening' });
    emitaj('partija:pocetak', {
      partijaId: 'p-izazov',
      kontekst: 'izazov',
      pocetakIso: null,
    });
    await Promise.resolve();
    expect(goto).not.toHaveBeenCalled();

    kontroler.odustani();
    emitaj('partija:pocetak', {
      partijaId: 'p-trening',
      kontekst: 'trening',
      pocetakIso: null,
    });
    await Promise.resolve();
    expect(goto).not.toHaveBeenCalled();
  });

  it('VEC_U_PARTIJI navigira na postojeću partiju', async () => {
    const goto = vi.fn(() => Promise.resolve());
    postaviNavigacijaOvisnostiZaTestove({
      goto,
      preloadCode: vi.fn(() => Promise.resolve()),
    });
    const { socket, zadnjiEmit } = mockSocket();
    const kontroler = stvoriPokretanjeTreninga({
      dohvatiSocket: () => socket,
      dohvatiPartijaId: () => 'p-stara',
      dohvatiKontekst: () => 'trening',
      onPending: vi.fn(),
      onPoruka: vi.fn(),
    });
    kontroler.zapocni({
      profileId: 'iskusni',
      brojRacunala: 1,
      izvor: 'zagrijavanje',
      replaceState: true,
    });
    zadnjiEmit()!.potvrda({
      pokrenut: false,
      kod: 'VEC_U_PARTIJI',
      poruka: 'Već si u partiji.',
    });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));
    expect(goto).toHaveBeenCalledWith('/partija/p-stara', { replaceState: true });
  });

  it('neuspješan goto otključava pending aktualnog pokušaja', async () => {
    const goto = vi.fn(() => Promise.reject(new Error('mreza')));
    postaviNavigacijaOvisnostiZaTestove({
      goto,
      preloadCode: vi.fn(() => Promise.resolve()),
    });
    const { socket, emitaj } = mockSocket();
    const onPending = vi.fn();
    const onPoruka = vi.fn();
    const kontroler = stvoriPokretanjeTreninga({
      dohvatiSocket: () => socket,
      dohvatiPartijaId: () => null,
      dohvatiKontekst: () => 'trening',
      onPending,
      onPoruka,
    });
    kontroler.pretplatiSocket();
    kontroler.zapocni({ profileId: 'iskusni', brojRacunala: 1, izvor: 'trening' });
    emitaj('partija:pocetak', {
      partijaId: 'p-fail',
      kontekst: 'trening',
      pocetakIso: null,
    });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(kontroler.jeAktivan()).toBe(false));
    expect(onPoruka).toHaveBeenCalledWith('Prijelaz na partiju nije uspio. Pokušaj ponovno.');
  });
});

describe('idiNaPartiju onGreska sekvenca', () => {
  it('otkaz bez rejecta javlja onGreska(otkazano); zastarjeli callback ne dira novi pokušaj', async () => {
    const goto = vi.fn(
      () =>
        new Promise<void>(() => {
          /* visi */
        }),
    );
    postaviNavigacijaOvisnostiZaTestove({
      goto,
      preloadCode: vi.fn(() => Promise.resolve()),
    });
    const onGreskaStari = vi.fn();
    const onGreskaNovi = vi.fn();
    const { otkaziAktivnuNavigacijuPartije } = await import('./navigacija-partija.js');

    idiNaPartiju('p-stara', {
      izvor: 't',
      preload: false,
      onGreska: onGreskaStari,
    });
    await Promise.resolve();
    otkaziAktivnuNavigacijuPartije();
    expect(onGreskaStari).toHaveBeenCalledWith('otkazano');

    idiNaPartiju('p-nova', {
      izvor: 't2',
      preload: false,
      onGreska: onGreskaNovi,
    });
    // Kasni reject starog goto ne postoji; stari callback se ne smije ponovno zvati.
    expect(onGreskaNovi).not.toHaveBeenCalled();
    expect(onGreskaStari).toHaveBeenCalledTimes(1);
  });

  it('reject goto poziva onGreska(reject) samo za aktualnu sekvencu', async () => {
    const goto = vi.fn(() => Promise.reject(new Error('x')));
    postaviNavigacijaOvisnostiZaTestove({
      goto,
      preloadCode: vi.fn(() => Promise.resolve()),
    });
    const onGreska = vi.fn();
    idiNaPartiju('p-rej', { izvor: 't', preload: false, onGreska });
    await vi.waitFor(() => expect(onGreska).toHaveBeenCalledWith('reject'));
  });
});
