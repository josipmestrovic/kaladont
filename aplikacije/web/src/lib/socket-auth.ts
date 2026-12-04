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
}

export async function pripremiSocketAutorizaciju(
  ovisnosti: OvisnostiPripremeSocketa,
): Promise<AutorizacijaSocketa | null> {
  const token = await ovisnosti.osigurajToken();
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
  await ovisnosti.spoji(auth);
  return ovisnosti.jeJosAktivno() ? auth : null;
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
