import { sanitizirajUmamiPutanju } from './umami-sanitizacija.js';

const GENERICKI_OPISI = new Set(['internal error', 'not found']);

export function podaciKlijentskeGreske(
  status: number,
  pathname: string,
): { status: string; putanja: string } {
  return {
    status: String(status),
    putanja: sanitizirajUmamiPutanju(pathname),
  };
}

/** 4xx s vlastitom porukom ostaje. 500 i goli Internal Error vode na osvježavanje. */
export function tekstGreskeStranice(
  status: number,
  poruka: string | undefined,
): { naslov: string; opis: string } {
  const cista = poruka?.trim() ?? '';
  const genericka = cista === '' || GENERICKI_OPISI.has(cista.toLowerCase());
  const naslov = status === 404 ? 'Stranica nije pronađena' : 'Stranica se nije učitala';
  if (!genericka && status < 500) return { naslov, opis: cista };
  if (status === 404) return { naslov, opis: 'Ova adresa ne vodi na stranicu Kaladonta.' };
  return { naslov, opis: 'Osvježi stranicu da povučeš zadnju verziju.' };
}
