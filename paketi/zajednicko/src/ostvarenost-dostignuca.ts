/**
 * Globalna ostvarenost dostignuća (#194.2) — čisti helperi bez DB.
 *
 * Nazivnik (serverski): registrirani (+admin) ljudi s ≥1 dovršenom partijom.
 * Brojnik: isti skup s razinom dostignuća ≥ prikazanom zvjezdicom.
 * Zaključano → prikazuje se udio prve zvjezdice; otključano → udio trenutne razine.
 */

/** Koju zvjezdicu (1-based) koristiti za globalni postotak na kartici. */
export function razinaZaGlobalnuOstvarenost(razinaIgraca: number): number {
  return Math.max(1, Math.floor(razinaIgraca));
}

/**
 * Lokalizirani prikaz udjela. `null` = nedostupan podatak / prazan nazivnik.
 * Mali pozitivni udio ne smije ispasti kao „0 %”.
 */
export function formatirajOstvarenostPostotak(posto: number | null | undefined): string | null {
  if (posto == null || !Number.isFinite(posto)) return null;
  if (posto <= 0) return '0 %';
  if (posto < 0.1) return '< 0,1 %';
  return `${posto.toLocaleString('hr-HR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
}

export function tekstOstvarenostiIgraca(posto: number | null | undefined): string | null {
  const format = formatirajOstvarenostPostotak(posto);
  return format == null ? null : `Ostvarilo ${format} igrača`;
}
