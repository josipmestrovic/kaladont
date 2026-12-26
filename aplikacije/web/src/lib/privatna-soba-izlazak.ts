/**
 * Izlazak iz privatne sobe pri odlasku sa završenih privatnih rezultata
 * prema ruti koja nije isti lobby. Živa privatna partija se ne dira.
 */

/** Živa partija i prozor spremanja rezultata prije `kraj` ne smiju skinuti članstvo. */
export function jePrivatnaPartijaJosAktivna(ulaz: {
  jePrivatna: boolean;
  partijaId: string | null | undefined;
  imaKraj: boolean;
  statusSpremanja: string | null | undefined;
}): boolean {
  if (!ulaz.jePrivatna || !ulaz.partijaId || ulaz.imaKraj) return false;
  return ulaz.statusSpremanja !== 'rezultati_spremljeni';
}

export function trebaNapustitiPrivatnuSobuPriOdlasku(ulaz: {
  jePrivatna: boolean;
  zivaPrivatnaPartija: boolean;
  kodSobe: string | null | undefined;
  odredistePathname: string | null | undefined;
}): boolean {
  if (!ulaz.jePrivatna) return false;
  if (ulaz.zivaPrivatnaPartija) return false;
  const odrediste = ulaz.odredistePathname ?? '';
  if (!odrediste) return true;
  const kod = ulaz.kodSobe?.trim();
  if (kod && odrediste === `/soba/${kod}`) return false;
  if (odrediste.startsWith('/partija/')) return false;
  return true;
}

export function emitirajIzlazakIzPrivatneSobe(
  emitiraj: (dogadaj: 'soba:izadji') => void,
): void {
  try {
    emitiraj('soba:izadji');
  } catch {
    /* socket još nije spreman */
  }
}
