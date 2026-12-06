import { describe, expect, it } from 'vitest';
import { tekstUvjetaBezPogreske } from './izazovi-klijent.js';

describe('tekstUvjetaBezPogreske', () => {
  it('objašnjava samo prekršen uvjet bez pogrešne riječi', () => {
    expect(tekstUvjetaBezPogreske('nevaljana_rijec')).toBe(
      'Prekršen je uvjet izazova: ne smiješ pogriješiti nijednu riječ.',
    );
  });

  it('ne izmišlja razlog za uspjeh ni za druge završetke', () => {
    expect(tekstUvjetaBezPogreske(null)).toBeNull();
    expect(tekstUvjetaBezPogreske('eliminiran')).toBeNull();
    expect(tekstUvjetaBezPogreske('cilj_neispunjen')).toBeNull();
    expect(tekstUvjetaBezPogreske('zavrsio_na_ka')).toBeNull();
    expect(tekstUvjetaBezPogreske('odustao')).toBeNull();
  });
});
