import { describe, expect, it } from 'vitest';
import { OPCIJE_BRZE_IGRE, putanjaZaFormatBrzeIgre } from './brza-igra-popup.js';

describe('brza-igra-popup', () => {
  it('nudi samo Dvoboj i Troboj, bez predodabira u podacima', () => {
    expect(OPCIJE_BRZE_IGRE.map((o) => o.format)).toEqual(['dvoboj', 'troboj']);
    expect(OPCIJE_BRZE_IGRE).toHaveLength(2);
  });

  it('vodi na Klasični javni red odabranog formata', () => {
    expect(putanjaZaFormatBrzeIgre('dvoboj')).toBe('/red?mod=dva_igraca&pravila=klasicni');
    expect(putanjaZaFormatBrzeIgre('troboj')).toBe('/red?mod=tri_igraca&pravila=klasicni');
  });
});
