/** Korisnički naziv bota. Interni nadimak ostaje u podacima. */
export const PRIKAZ_BOTA = 'BOT';

export function prikazImenaIgraca(
  jeBot: boolean | null | undefined,
  nadimak: string,
): string {
  return jeBot === true ? PRIKAZ_BOTA : nadimak;
}

/** Oznaka „Gost” uz nadimak koji je već „Gost” samo ponavlja istu riječ. */
export function nadimakJeVecGost(nadimak: string | null | undefined): boolean {
  return nadimak?.trim().toLocaleLowerCase('hr') === 'gost';
}
