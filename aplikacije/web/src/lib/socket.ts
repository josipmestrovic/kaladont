import { io, type Socket } from 'socket.io-client';
import type { DogadajiKlijentPoslužitelj, DogadajiPosluziteljKlijent } from 'zajednicko';
import { ADRESA_POSLUZITELJA } from './konfiguracija.js';
import {
  dohvatiAuthToken,
  jeAuthPrijelazAktivan,
  jeAuthKljucPohrane,
  osigurajAuthToken,
  pricekajZavrsetakAuthPrijelaza,
  prijediNaGostujucuSesiju,
} from './identitet.js';
import {
  pricekajSocketSpajanje,
  pripremiSocketAutorizaciju,
  smijeOporavitiSocketSesiju,
  SocketSpajanjeOtkazanoError,
  type AutorizacijaSocketa,
} from './socket-auth.js';
export { dohvatiStanjeVeze } from './stanje-veze.svelte.js';
export { oznaciPartijuDostupnom } from './stanje-veze.svelte.js';
export type { StanjeSocketVeze, StanjeVeze } from './stanje-veze.svelte.js';
import {
  postaviStanjeVeze,
  stanjeVeze,
} from './stanje-veze.svelte.js';

export type KaladontSocket = Socket<DogadajiPosluziteljKlijent, DogadajiKlijentPoslužitelj>;

let socket: KaladontSocket | null = null;
let slusateljiPostavljeni = false;
let oporavakSesijeUTijeku = false;
let authVeze: AutorizacijaSocketa | null = null;
let revizijaSocketAutorizacije = 0;
let socketPovezivanjeUTijeku: Promise<AutorizacijaSocketa | null> | null = null;
let otkaziSocketPovezivanjeUTijeku: (() => void) | null = null;
let storageSlusateljPostavljen = false;
let promjenaAuthaZahtijevaReload = false;
let tokenPriStvaranjuSocketa = '';

function kodIzGreske(greska: Error & { data?: { kod?: string } }): string | null {
  return greska.data?.kod ?? (greska.message.includes('sesija') || greska.message.includes('istekao') ? 'SESIJA_ISTEKLA' : null);
}

function authGeneracijaIzGreske(
  greska: Error & { data?: { authGeneracija?: string } },
): string | undefined {
  return greska.data?.authGeneracija;
}

async function pokreniOporavakNakonIstekaSesije(
  aktivniSocket: KaladontSocket,
  kod: string,
  poruka: string,
  authGeneracijaDogadjaja?: string,
): Promise<void> {
  if (jeAuthPrijelazAktivan()) await pricekajZavrsetakAuthPrijelaza();
  if (aktivniSocket !== socket || !authVeze || jeAuthPrijelazAktivan()) return;

  const trenutniToken = dohvatiAuthToken();
  const odluka = smijeOporavitiSocketSesiju({
    tokenVeze: authVeze.token,
    authGeneracijaVeze: authVeze.authGeneracija,
    trenutniToken,
    authGeneracijaDogadjaja,
    authPrijelazAktivan: jeAuthPrijelazAktivan(),
  });
  if (!odluka) {
    const odgovaraGeneraciji =
      !authGeneracijaDogadjaja || authGeneracijaDogadjaja === authVeze.authGeneracija;
    if (
      odgovaraGeneraciji
      && trenutniToken
      && trenutniToken !== authVeze.token
    ) {
      await osvjeziSocketIdentitet().catch(() => {});
    }
    return;
  }

  await oporaviNakonIstekaSesije(aktivniSocket, kod, poruka, authVeze);
}

/** Istekla/nevaljana sesija → novi gost + socket; veza ide u spremno, banner je zaseban flag. */
async function oporaviNakonIstekaSesije(
  aktivniSocket: KaladontSocket,
  kod: string,
  poruka: string,
  vezaniAuth: { token: string; authGeneracija: string },
): Promise<void> {
  if (oporavakSesijeUTijeku) return;
  oporavakSesijeUTijeku = true;
  try {
    const prebaceno = await prijediNaGostujucuSesiju(vezaniAuth.token);
    if (!prebaceno || jeAuthPrijelazAktivan()) return;
    aktivniSocket.io.reconnection(false);
    // Banner flag prije reconnecta — inače bi connect→spremno na trenutak maknuo obavijest.
    stanjeVeze.obavijestIstekaSesije = true;
    postaviStanjeVeze('sesija_istekla', kod, poruka);
    await osvjeziSocketIdentitet();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kaladont:identitet-promijenjen'));
    }
  } catch {
    // Oporavak nije uspio — ostavi sesija_istekla da korisnik ide na prijavu.
    postaviStanjeVeze('sesija_istekla', kod, poruka);
  } finally {
    oporavakSesijeUTijeku = false;
  }
}

function postaviSlusatelje(aktivniSocket: KaladontSocket): void {
  if (slusateljiPostavljeni) return;
  slusateljiPostavljeni = true;
  aktivniSocket.io.on('reconnect_attempt', () => {
    stanjeVeze.brojPokusaja += 1;
    postaviStanjeVeze('ponovno_spajanje');
  });
  aktivniSocket.io.on('reconnect', () => postaviStanjeVeze('spremno'));
  aktivniSocket.io.on('reconnect_error', (greska: Error) => {
    const kod = kodIzGreske(greska as Error & { data?: { kod?: string } });
    if (kod === 'SESIJA_ISTEKLA' || kod === 'NEVALJAN_TOKEN') {
      void pokreniOporavakNakonIstekaSesije(
        aktivniSocket,
        kod,
        greska.message,
        authGeneracijaIzGreske(greska),
      );
    } else {
      postaviStanjeVeze('ponovno_spajanje', kod, greska.message);
    }
  });
  aktivniSocket.io.on('reconnect_failed', () => postaviStanjeVeze('prekid', 'RECONNECT_NEUSPJEO'));
  aktivniSocket.on('connect', () => {
    stanjeVeze.brojPokusaja = 0;
    postaviStanjeVeze('spremno');
  });
  aktivniSocket.on('veza:zatvorena', (p) => {
    if (p.kod === 'DRUGA_KARTICA') {
      aktivniSocket.io.reconnection(false);
      postaviStanjeVeze('druga_kartica', p.kod, p.poruka);
    }
    if (p.kod === 'SESIJA_ISTEKLA') {
      void pokreniOporavakNakonIstekaSesije(
        aktivniSocket,
        p.kod,
        p.poruka,
        p.authGeneracija,
      );
    }
  });
  aktivniSocket.on('disconnect', (razlog) => {
    if (razlog === 'io client disconnect') {
      if (
        stanjeVeze.stanje !== 'druga_kartica'
        || stanjeVeze.kod !== 'AUTH_IDENTITET_PROMIJENJEN'
      ) {
        postaviStanjeVeze('rucno_iskljuceno');
      }
    } else if (stanjeVeze.stanje !== 'sesija_istekla' && stanjeVeze.stanje !== 'druga_kartica') {
      postaviStanjeVeze('prekid', razlog);
    }
  });
  aktivniSocket.on('connect_error', (greska: Error & {
    data?: { kod?: string; authGeneracija?: string };
  }) => {
    const kod = kodIzGreske(greska);
    if (kod === 'DRUGA_KARTICA') {
      aktivniSocket.io.reconnection(false);
      postaviStanjeVeze('druga_kartica', kod, greska.message);
    } else if (kod === 'SESIJA_ISTEKLA' || kod === 'NEVALJAN_TOKEN') {
      void pokreniOporavakNakonIstekaSesije(
        aktivniSocket,
        kod,
        greska.message,
        authGeneracijaIzGreske(greska),
      );
    } else postaviStanjeVeze('ponovno_spajanje', kod, greska.message);
  });
}

/** Jedinstvena Socket.IO veza prema poslužitelju (jedna aktivna veza po identitetu). */
export function dohvatiSocket(): KaladontSocket {
  if (!socket) {
    tokenPriStvaranjuSocketa = dohvatiAuthToken();
    socket = io(ADRESA_POSLUZITELJA, {
      autoConnect: false,
      transports: ['websocket', 'polling'],
      tryAllTransports: true,
    });
    postaviSlusatelje(socket);
    postaviSlusateljPromjeneAuthPohrane();
  }
  if (!promjenaAuthaZahtijevaReload && !socket.connected) {
    void osigurajPocetnoSocketSpajanje(socket);
  }
  return socket;
}

async function pokreniSocketSAutorizacijom(
  aktivniSocket: KaladontSocket,
  mojaRevizija: number,
  signal: AbortSignal,
): Promise<AutorizacijaSocketa | null> {
  return pripremiSocketAutorizaciju({
    osigurajToken: osigurajAuthToken,
    dohvatiTrenutniToken: dohvatiAuthToken,
    jeJosAktivno: () =>
      aktivniSocket === socket
      && !promjenaAuthaZahtijevaReload
      && mojaRevizija === revizijaSocketAutorizacije,
    spoji: async (auth) => {
      if (aktivniSocket.connected) aktivniSocket.disconnect();
      aktivniSocket.io.reconnection(true);
      const prethodniToken = authVeze?.token ?? tokenPriStvaranjuSocketa;
      if (prethodniToken && prethodniToken !== auth.token) {
        aktivniSocket.sendBuffer.length = 0;
        aktivniSocket.receiveBuffer.length = 0;
      }
      aktivniSocket.auth = auth;
      authVeze = auth;
      tokenPriStvaranjuSocketa = auth.token;
      postaviStanjeVeze('ponovno_spajanje');
      await pricekajSocketSpajanje({
        get connected() {
          return aktivniSocket.connected;
        },
        connect: () => aktivniSocket.connect(),
        disconnect: () => aktivniSocket.disconnect(),
        registrirajSlusatelje: ({
          priSpajanju,
          priGresci,
          priPrekidu,
        }) => {
          aktivniSocket.once('connect', priSpajanju);
          aktivniSocket.once('connect_error', priGresci);
          aktivniSocket.once('disconnect', priPrekidu);
          return () => {
            aktivniSocket.off('connect', priSpajanju);
            aktivniSocket.off('connect_error', priGresci);
            aktivniSocket.off('disconnect', priPrekidu);
          };
        },
      }, signal);
    },
    signal,
  });
}

async function zapocniSocketSpajanje(
  aktivniSocket: KaladontSocket,
): Promise<AutorizacijaSocketa | null> {
  if (promjenaAuthaZahtijevaReload) return null;
  const mojaRevizija = ++revizijaSocketAutorizacije;
  const prethodno = socketPovezivanjeUTijeku;
  if (prethodno) {
    otkaziSocketPovezivanjeUTijeku?.();
    aktivniSocket.io.reconnection(false);
    aktivniSocket.disconnect();
  }

  const kontroler = new AbortController();
  const pokusaj = pokreniSocketSAutorizacijom(
    aktivniSocket,
    mojaRevizija,
    kontroler.signal,
  );
  socketPovezivanjeUTijeku = pokusaj;
  otkaziSocketPovezivanjeUTijeku = () => kontroler.abort();
  try {
    const auth = await pokusaj;
    if (!auth && mojaRevizija !== revizijaSocketAutorizacije) {
      aktivniSocket.disconnect();
    }
    return auth;
  } catch (greska) {
    if (
      greska instanceof SocketSpajanjeOtkazanoError
      && mojaRevizija !== revizijaSocketAutorizacije
    ) {
      return null;
    }
    throw greska;
  } finally {
    if (socketPovezivanjeUTijeku === pokusaj) {
      socketPovezivanjeUTijeku = null;
      otkaziSocketPovezivanjeUTijeku = null;
    }
  }
}

async function osigurajPocetnoSocketSpajanje(
  aktivniSocket: KaladontSocket,
): Promise<void> {
  if (socketPovezivanjeUTijeku || aktivniSocket.connected) return;
  try {
    const auth = await zapocniSocketSpajanje(aktivniSocket);
    if (!auth && aktivniSocket === socket && !dohvatiAuthToken()) {
      postaviStanjeVeze('prekid', 'AUTH_BOOTSTRAP_NEUSPJEH');
    }
  } catch (greska) {
    if (stanjeVeze.kod === 'AUTH_IDENTITET_PROMIJENJEN') return;
    if (greska instanceof SocketSpajanjeOtkazanoError) return;
    const kod = greska instanceof Error ? kodIzGreske(greska as Error & { data?: { kod?: string } }) : null;
    if (kod !== 'SESIJA_ISTEKLA' && kod !== 'NEVALJAN_TOKEN') {
      postaviStanjeVeze('prekid', kod ?? 'SERVIS_NEDOSTUPAN');
    }
  }
}

/** Ponovno spaja postojeću vezu kako bi poslužitelj učitao svježi token i profilne podatke. */
export async function osvjeziSocketIdentitet(): Promise<void> {
  const aktivniSocket = dohvatiSocket();
  const auth = await zapocniSocketSpajanje(aktivniSocket);
  if (!auth && socketPovezivanjeUTijeku) return;
  if (!auth) {
    throw new Error('Socket.IO identitet nije uspio pripremiti valjan auth token.');
  }
}

function postaviSlusateljPromjeneAuthPohrane(): void {
  if (storageSlusateljPostavljen || typeof window === 'undefined') return;
  storageSlusateljPostavljen = true;
  window.addEventListener('storage', (dogadaj) => {
    const trenutniToken = dohvatiAuthToken();
    if (
      !jeAuthKljucPohrane(dogadaj.key)
      || !socket
    ) {
      return;
    }
    if (!authVeze) {
      if (trenutniToken === tokenPriStvaranjuSocketa) return;
      const dijeliPrviGostToken =
        !tokenPriStvaranjuSocketa && /^gost\./.test(trenutniToken);
      if (dijeliPrviGostToken) return;
    } else if (trenutniToken === authVeze.token) {
      return;
    }
    promjenaAuthaZahtijevaReload = true;
    revizijaSocketAutorizacije += 1;
    socket.io.reconnection(false);
    socket.sendBuffer.length = 0;
    socket.receiveBuffer.length = 0;
    socket.disconnect();
    authVeze = null;
    postaviStanjeVeze(
      'druga_kartica',
      'AUTH_IDENTITET_PROMIJENJEN',
      'Identitet je promijenjen u drugoj kartici.',
    );
  });
}

export function oznaciNamjernoIskljucenje(): void {
  stanjeVeze.obavijestIstekaSesije = false;
  postaviStanjeVeze('rucno_iskljuceno');
}

/** Korisnik zatvorio banner / otišao na prijavu. */
export function otpustiBannerIstekaSesije(): void {
  stanjeVeze.obavijestIstekaSesije = false;
}
