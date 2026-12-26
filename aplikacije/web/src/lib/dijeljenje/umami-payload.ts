import type { UmamiIzvor } from '../umami.js';
import type { NacinDijeljenja, PayloadUmamiDijeljenja, VrstaDijeljenja } from './tipovi.js';

/** Umami payload bez PII-ja: samo vrsta, izvor i način. */
export function payloadUmamiDijeljenja(
  vrsta: VrstaDijeljenja,
  izvor: UmamiIzvor,
  nacin: NacinDijeljenja,
): PayloadUmamiDijeljenja {
  return { vrsta, izvor, nacin };
}
