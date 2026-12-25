/** Prikaz stanja dok je bot na potezu — samo u aktivnoj fazi. */

export const TEKST_BOT_RAZMISLJA = 'Bot razmišlja…';

export function aktivniIgracJeBot(ulaz: {
  aktivniIgracId: string | null | undefined;
  sjedala: ReadonlyArray<{ igracId: string; jeBot?: boolean }>;
}): boolean {
  if (!ulaz.aktivniIgracId) return false;
  return ulaz.sjedala.find((sjedalo) => sjedalo.igracId === ulaz.aktivniIgracId)?.jeBot === true;
}

export function botRazmislja(ulaz: {
  aktivnaFaza: boolean;
  aktivniIgracJeBot: boolean;
}): boolean {
  return ulaz.aktivnaFaza && ulaz.aktivniIgracJeBot;
}

export function tekstCekanjaPoteza(ulaz: {
  botRazmislja: boolean;
  zadaniTekst: string;
}): string {
  return ulaz.botRazmislja ? TEKST_BOT_RAZMISLJA : ulaz.zadaniTekst;
}

export function tekstLabeleBotSjedala(ulaz: {
  botRazmislja: boolean;
  aktivno: boolean;
  jeBot: boolean;
  zadaniTekst: string;
}): string {
  if (ulaz.botRazmislja && ulaz.aktivno && ulaz.jeBot) return TEKST_BOT_RAZMISLJA;
  return ulaz.zadaniTekst;
}

export function tekstMobilneLabeleBotSjedala(ulaz: {
  botRazmislja: boolean;
  aktivno: boolean;
  jeBot: boolean;
}): string | null {
  if (ulaz.botRazmislja && ulaz.aktivno && ulaz.jeBot) return TEKST_BOT_RAZMISLJA;
  return null;
}
