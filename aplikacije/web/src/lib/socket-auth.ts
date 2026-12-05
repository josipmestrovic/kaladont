export interface AutorizacijaSocketa {
  token: string;
  authGeneracija: string;
}

export interface OvisnostiPripremeSocketa {
  osigurajToken: () => Promise<string>;
  dohvatiTrenutniToken: () => string;
  spoji: (auth: AutorizacijaSocketa) => void | Promise<void>;
  jeJosAktivno: () => boolean;
  stvoriGeneraciju?: () => string;
  signal?: AbortSignal;
}

export class SocketSpajanjeOtkazanoError extends Error {
  constructor() {
    super('Socket.IO spajanje je opozvano.');
    this.name = 'SocketSpajanjeOtkazanoError';
  }
}

function cekajOtkazivo<T>(
  vrijednost: Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (!signal) return vrijednost;
  if (signal.aborted) return Promise.reject(new SocketSpajanjeOtkazanoError());

  return new Promise<T>((resolve, reject) => {
    const naOtkaz = () => {
      signal.removeEventListener('abort', naOtkaz);
      reject(new SocketSpajanjeOtkazanoError());
    };
    signal.addEventListener('abort', naOtkaz, { once: true });
    void vrijednost.then(
      (rezultat) => {
        signal.removeEventListener('abort', naOtkaz);
        resolve(rezultat);
      },
      (greska: unknown) => {
        signal.removeEventListener('abort', naOtkaz);
        reject(greska);
      },
    );
  });
}

export async function pripremiSocketAutorizaciju(
  ovisnosti: OvisnostiPripremeSocketa,
): Promise<AutorizacijaSocketa | null> {
  const token = await cekajOtkazivo(
    ovisnosti.osigurajToken(),
    ovisnosti.signal,
  );
  if (
    !token
    || token !== ovisnosti.dohvatiTrenutniToken()
    || !ovisnosti.jeJosAktivno()
  ) {
    return null;
  }
  const auth = {
    token,
    authGeneracija: ovisnosti.stvoriGeneraciju?.() ?? crypto.randomUUID(),
  };
  if (!ovisnosti.jeJosAktivno()) return null;
  await cekajOtkazivo(
    Promise.resolve(ovisnosti.spoji(auth)),
    ovisnosti.signal,
  );
  return ovisnosti.jeJosAktivno() ? auth : null;
}

export interface SlusateljiSocketSpajanja {
  priSpajanju: () => void;
  priGresci: (greska: Error) => void;
  priPrekidu: (razlog: string) => void;
}

export interface IzvorSocketSpajanja {
  connected: boolean;
  connect: () => unknown;
  disconnect: () => unknown;
  registrirajSlusatelje: (
    slusatelji: SlusateljiSocketSpajanja,
  ) => () => void;
}

export function pricekajSocketSpajanje(
  aktivniSocket: IzvorSocketSpajanja,
  signal?: AbortSignal,
): Promise<void> {
  if (aktivniSocket.connected) return Promise.resolve();
  if (signal?.aborted) {
    return Promise.reject(new SocketSpajanjeOtkazanoError());
  }

  return new Promise<void>((resolve, reject) => {
    let ukloniSlusatelje = () => {};
    let ocisceno = false;
    const ocisti = () => {
      if (ocisceno) return;
      ocisceno = true;
      ukloniSlusatelje();
      signal?.removeEventListener('abort', priOtkazu);
    };
    const priSpajanju = () => {
      ocisti();
      resolve();
    };
    const priGresci = (greska: Error) => {
      ocisti();
      reject(greska);
    };
    const priPrekidu = (razlog: string) => {
      ocisti();
      reject(new Error(`Socket spajanje je opozvano: ${razlog}`));
    };
    const priOtkazu = () => {
      ocisti();
      aktivniSocket.disconnect();
      reject(new SocketSpajanjeOtkazanoError());
    };

    ukloniSlusatelje = aktivniSocket.registrirajSlusatelje({
      priSpajanju,
      priGresci,
      priPrekidu,
    });
    signal?.addEventListener('abort', priOtkazu, { once: true });
    aktivniSocket.connect();
  });
}

export interface OdlukaSocketOporavka {
  tokenVeze: string;
  authGeneracijaVeze: string;
  trenutniToken: string;
  authGeneracijaDogadjaja?: string;
  authPrijelazAktivan: boolean;
}

export function smijeOporavitiSocketSesiju({
  tokenVeze,
  authGeneracijaVeze,
  trenutniToken,
  authGeneracijaDogadjaja,
  authPrijelazAktivan,
}: OdlukaSocketOporavka): boolean {
  if (authPrijelazAktivan || !tokenVeze || trenutniToken !== tokenVeze) return false;
  return !authGeneracijaDogadjaja || authGeneracijaDogadjaja === authGeneracijaVeze;
}
