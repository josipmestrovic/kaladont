import { io, type Socket } from 'socket.io-client';
import type { DogadajiKlijentPoslužitelj, DogadajiPosluziteljKlijent } from 'zajednicko';
import { ADRESA_POSLUZITELJA } from './konfiguracija.js';
import {
  dohvatiAuthToken,
  jeAuthPrijelazAktivan,
  osigurajAuthToken,
  pricekajZavrsetakAuthPrijelaza,
  prijediNaGostujucuSesiju,
} from './identitet.js';
import { smijeOporavitiSocketSesiju } from './socket-auth.js';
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
let authVeze: { token: string; authGeneracija: string } | null = null;

function kodIzGreske(greska: Error & { data?: { kod?: string } }): string | null {
  return greska.data?.kod ?? (greska.message.includes('sesija') || greska.message.includes('istekao') ? 'SESIJA_ISTEKLA' : null);
}

function authGeneracijaIzGreske(
  greska: Error & { data?: { authGeneracija?: string } },
): string | undefined {
  return greska.data?.authGeneracija;
}

function stvoriAuthVeze(token: string): { token: string; authGeneracija: string } {
  return {
    token,
    authGeneracija: crypto.randomUUID(),
  };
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
      postaviStanjeVeze('rucno_iskljuceno');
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
    authVeze = stvoriAuthVeze(dohvatiAuthToken());
    socket = io(ADRESA_POSLUZITELJA, {
      auth: authVeze,
      transports: ['polling', 'websocket'],
    });
    postaviSlusatelje(socket);
  }
  return socket;
}

/** Ponovno spaja postojeću vezu kako bi poslužitelj učitao svježi token i profilne podatke. */
export async function osvjeziSocketIdentitet(): Promise<void> {
  await osigurajAuthToken();
  const token = dohvatiAuthToken();
  const aktivniSocket = dohvatiSocket();
  aktivniSocket.io.reconnection(true);
  postaviStanjeVeze('ponovno_spajanje');
  authVeze = stvoriAuthVeze(token);
  aktivniSocket.auth = authVeze;

  if (aktivniSocket.connected) aktivniSocket.disconnect();

  await new Promise<void>((resolve, reject) => {
    const priSpajanju = () => {
      ocisti();
      resolve();
    };
    const priGresci = (greska: Error) => {
      ocisti();
      reject(greska);
    };
    const ocisti = () => {
      aktivniSocket.off('connect', priSpajanju);
      aktivniSocket.off('connect_error', priGresci);
    };

    aktivniSocket.once('connect', priSpajanju);
    aktivniSocket.once('connect_error', priGresci);
    aktivniSocket.connect();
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
