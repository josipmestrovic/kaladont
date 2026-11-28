import { describe, expect, it } from 'vitest';
import { odlukaPrijemaPocetkaPartije } from './pocetak-partije.js';

describe('odlukaPrijemaPocetkaPartije', () => {
  it('nova partija → primijeni s resetom', () => {
    expect(
      odlukaPrijemaPocetkaPartije({
        trenutniPartijaId: null,
        noviPartijaId: 'p1',
        runda: 0,
        turnToken: null,
        faza: null,
      }),
    ).toBe('nova_partija');

    expect(
      odlukaPrijemaPocetkaPartije({
        trenutniPartijaId: 'p0',
        noviPartijaId: 'p1',
        runda: 3,
        turnToken: 't',
        faza: 'obican_potez',
      }),
    ).toBe('nova_partija');
  });

  it('duplicirani partija:pocetak nakon početka prve runde → ignoriraj', () => {
    expect(
      odlukaPrijemaPocetkaPartije({
        trenutniPartijaId: 'p1',
        noviPartijaId: 'p1',
        runda: 1,
        turnToken: 'turn-1',
        faza: 'obican_potez',
      }),
    ).toBe('ignoriraj');

    expect(
      odlukaPrijemaPocetkaPartije({
        trenutniPartijaId: 'p1',
        noviPartijaId: 'p1',
        runda: 0,
        turnToken: 'vec-otvoren',
        faza: 'sustav_bira',
      }),
    ).toBe('ignoriraj');
  });

  it('ponovljena najava u predstartu → osvjezi bez reseta', () => {
    expect(
      odlukaPrijemaPocetkaPartije({
        trenutniPartijaId: 'p1',
        noviPartijaId: 'p1',
        runda: 0,
        turnToken: null,
        faza: 'sustav_bira',
      }),
    ).toBe('osvjezi_predstart');
  });
});
