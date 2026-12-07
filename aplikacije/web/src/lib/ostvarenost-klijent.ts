import { api } from '$lib/api.js';

export interface StavkaOstvarenosti {
  id: string;
  razina: number;
}

export async function ucitajOstvarenost(
  stavke: readonly StavkaOstvarenosti[],
): Promise<Record<string, number | null>> {
  if (stavke.length === 0) return {};
  const upit = stavke.map((stavka) => `${stavka.id}:${stavka.razina}`).join(',');
  try {
    const odgovor = await api<{
      ok: boolean;
      stavke: { id: string; razina: number; postotak: number | null }[];
    }>(`/dostignuca/ostvarenost?stavke=${encodeURIComponent(upit)}`);
    const mapa: Record<string, number | null> = {};
    for (const stavka of odgovor.stavke ?? []) {
      mapa[`${stavka.id}:${stavka.razina}`] = stavka.postotak;
    }
    return mapa;
  } catch {
    return {};
  }
}
