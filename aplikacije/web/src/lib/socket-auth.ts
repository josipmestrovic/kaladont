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
