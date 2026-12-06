/** Korisnički naziv bota. Interni nadimak ostaje u podacima. */
export const PRIKAZ_BOTA = 'BOT';

export function prikazImenaIgraca(
  jeBot: boolean | null | undefined,
  nadimak: string,
): string {
  return jeBot === true ? PRIKAZ_BOTA : nadimak;
}
