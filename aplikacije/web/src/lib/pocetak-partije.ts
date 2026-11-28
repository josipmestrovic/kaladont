/**
 * Odluka o prijemu partija:pocetak — čista logika za idempotentnost.
 * Reset sata / SFX samo pri stvarnoj novoj partiji.
 */

export type OdlukaPrijemaPocetka = 'nova_partija' | 'osvjezi_predstart' | 'ignoriraj';

export function odlukaPrijemaPocetkaPartije(ulaz: {
  trenutniPartijaId: string | null;
  noviPartijaId: string;
  runda: number;
  turnToken: string | null;
  faza: string | null;
}): OdlukaPrijemaPocetka {
  if (!ulaz.noviPartijaId) return 'ignoriraj';

  if (ulaz.trenutniPartijaId && ulaz.trenutniPartijaId === ulaz.noviPartijaId) {
    const vecUToku =
      ulaz.runda > 0 ||
      Boolean(ulaz.turnToken) ||
      ulaz.faza === 'obican_potez' ||
      ulaz.faza === 'dokaz_nastavka' ||
      ulaz.faza === 'zavrsena';
    if (vecUToku) return 'ignoriraj';
    // Ista partija, još predstart — ne resetiraj sat/SFX; smije osvježiti polja.
    return 'osvjezi_predstart';
  }

  return 'nova_partija';
}
