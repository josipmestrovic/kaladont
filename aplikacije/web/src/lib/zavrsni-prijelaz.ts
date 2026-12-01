/**
 * Završni UI prijelaz — terminalna eliminacija i happy-path sažetak bez flashova.
 */

/** Kraj igre slijedi odmah (javni plasman 2 ili rani stop Trening/Izazov). */
export function jeZavrsnaEliminacija(p: {
  plasman: number;
  partijaZavrsava?: boolean;
}): boolean {
  return p.plasman === 2 || p.partijaZavrsava === true;
}

/** Promatrač traka samo dok igra stvarno traje za ostale. */
export function smijePrikazatiPromatraca(opcije: {
  jeEliminiran: boolean;
  imaKraj: boolean;
  partijaZavrsava: boolean;
  statusSpremanja: 'nije_zavrsena' | 'spremanje_rezultata' | 'rezultati_spremljeni';
  ponistena: boolean;
}): boolean {
  return (
    opcije.jeEliminiran
    && !opcije.ponistena
    && !opcije.imaKraj
    && !opcije.partijaZavrsava
    && opcije.statusSpremanja === 'nije_zavrsena'
  );
}

/** „Spremanje rezultata…” samo recovery — ne happy path s već poznatim krajem/rokom. */
export function smijePrikazatiSpremanje(opcije: {
  imaKraj: boolean;
  statusSpremanja: 'nije_zavrsena' | 'spremanje_rezultata' | 'rezultati_spremljeni';
}): boolean {
  return !opcije.imaKraj && opcije.statusSpremanja === 'spremanje_rezultata';
}
