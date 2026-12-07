import { describe, expect, it } from 'vitest';
import { politikaZaKontekst } from '../src/igra/politika-ucinka.js';

describe('povijest partije za prijavu riječi', () => {
  it('sva četiri moda upisuju partiju i poteze', () => {
    for (const kontekst of ['javna', 'privatna', 'trening', 'izazov'] as const) {
      expect(politikaZaKontekst(kontekst).zapisujePovijest).toBe(true);
    }
  });
});
