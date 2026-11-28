import { afterEach, describe, expect, it } from 'vitest';
import {
  cekaClientReady,
  oslobodiPripremuPocetka,
  oznaciSpremanPoslan,
  potvrdiOdbrojavanjePocetka,
  resetirajPripremuPocetkaZaTestove,
  smijePoslatiPartijaSpreman,
  SPREMAN_RETRY_MS,
  vecPoslanSpremanZa,
} from './priprema-pocetka.js';

const baza = {
  rutaPartijaId: 'p1',
  stanjePartijaId: 'p1',
  kontekst: 'trening' as const,
  fazaPocetka: 'priprema' as const,
  runda: 0,
  pocetakPartijeIso: null,
  istekIzboraIso: null,
  overlayMontiran: true,
};

afterEach(() => {
  resetirajPripremuPocetkaZaTestove();
});

describe('priprema-pocetka (#177 Client Ready)', () => {
  it('cekaClientReady samo za trening/izazov bez roka', () => {
    expect(cekaClientReady(baza)).toBe(true);
    expect(cekaClientReady({ ...baza, kontekst: 'izazov' })).toBe(true);
    expect(cekaClientReady({ ...baza, kontekst: 'javna' })).toBe(false);
    expect(cekaClientReady({ ...baza, kontekst: 'privatna' })).toBe(false);
    expect(cekaClientReady({ ...baza, fazaPocetka: 'odbrojavanje', pocetakPartijeIso: '2026-01-01T00:00:03.000Z' })).toBe(false);
    expect(cekaClientReady({ ...baza, istekIzboraIso: '2026-01-01T00:00:03.000Z' })).toBe(false);
  });

  it('smijePoslatiPartijaSpreman zahtijeva podudaranje rute i overlay', () => {
    expect(smijePoslatiPartijaSpreman(baza)).toBe(true);
    expect(smijePoslatiPartijaSpreman({ ...baza, overlayMontiran: false })).toBe(false);
    expect(smijePoslatiPartijaSpreman({ ...baza, stanjePartijaId: 'druga' })).toBe(false);
    expect(smijePoslatiPartijaSpreman({ ...baza, rutaPartijaId: '' })).toBe(false);
  });

  it('cooldown blokira dupli emit; nakon cooldowna retry; potvrda odbrojavanja trajno blokira', () => {
    const t0 = 1_000_000;
    expect(smijePoslatiPartijaSpreman(baza, t0)).toBe(true);
    oznaciSpremanPoslan('p1', t0);
    expect(vecPoslanSpremanZa('p1', t0)).toBe(true);
    expect(smijePoslatiPartijaSpreman(baza, t0 + 10)).toBe(false);
    expect(smijePoslatiPartijaSpreman(baza, t0 + SPREMAN_RETRY_MS)).toBe(true);
    potvrdiOdbrojavanjePocetka('p1');
    expect(smijePoslatiPartijaSpreman(baza, t0 + SPREMAN_RETRY_MS * 2)).toBe(false);
    oslobodiPripremuPocetka('p1');
    expect(smijePoslatiPartijaSpreman(baza, t0 + SPREMAN_RETRY_MS * 3)).toBe(true);
  });
});
