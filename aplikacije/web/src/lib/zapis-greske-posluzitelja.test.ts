import { describe, expect, it } from 'vitest';
import { urlZaZapisGreske } from './zapis-greske-posluzitelja.js';

describe('urlZaZapisGreske', () => {
  it('zadržava parametre čekaonice', () => {
    expect(urlZaZapisGreske('/red', '?mod=tri_igraca&pravila=klasicni')).toBe(
      '/red?mod=tri_igraca&pravila=klasicni',
    );
  });

  it('skriva token iz adrese', () => {
    expect(urlZaZapisGreske('/racuni/resetiraj-lozinku', '?token=tajna')).toBe(
      '/racuni/resetiraj-lozinku?token=[skriveno]',
    );
  });
});
