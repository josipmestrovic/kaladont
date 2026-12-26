/** Zajednička brzina i razmak bočnih riječi na naslovnici. */
export const BRZINA_BOCNIH_RIJECI_PX_S = 30;
export const INTERVAL_BOCNIH_RIJECI_MS = 4000;
/** Ulaz je 40 px iznad zone, izlaz je cijela putanja prema dolje. Trajanje pokriva taj put. */
export const DODATNI_PUT_IZLASKA_PX = 40;

export function trajanjePadanjaSekundi(
  putanjaPx: number,
  brzinaPxPoSekundi: number = BRZINA_BOCNIH_RIJECI_PX_S,
): number {
  return (putanjaPx + DODATNI_PUT_IZLASKA_PX) / brzinaPxPoSekundi;
}

/**
 * Čekanje do sljedeće riječi. Ako je od zadnje prošlo manje od razmaka,
 * nova riječ ne kreće unutar već vidljivih.
 * Pozivatelj mora mjeriti proteklo na zamrznutom satu kolone, ne na zidnom satu.
 */
export function odgodaSljedeceRijeciMs(
  protekloOdZadnjeMs: number,
  intervalMs: number = INTERVAL_BOCNIH_RIJECI_MS,
): number {
  return Math.max(0, intervalMs - protekloOdZadnjeMs);
}
