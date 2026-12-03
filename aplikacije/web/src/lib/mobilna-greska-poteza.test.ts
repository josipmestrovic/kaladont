import { describe, expect, it } from 'vitest';
import {
  odlukaNakonPovratkaAplikacije,
  odlukaPrikazaMobilneGreske,
  preostaloMs,
  smijeUklonitiTimeoutom,
  TRAJANJE_MOBILNE_GRESKE_MS,
} from './mobilna-greska-poteza.js';

describe('mobilna-greska-poteza', () => {
  it('C04: nova greška zamjenjuje i resetira trajanje; duplikat ne', () => {
    const prva = odlukaPrikazaMobilneGreske({
      trenutna: null,
      nova: {
        requestId: 'r1',
        partijaId: 'p1',
        turnToken: 't1',
        kod: 'RIJEC_NE_POSTOJI',
        tekst: 'Riječ ne postoji.',
      },
      sadaMs: 1000,
    });
    expect(prva.resetTimer).toBe(true);
    expect(prva.stanje?.expiresAt).toBe(1000 + TRAJANJE_MOBILNE_GRESKE_MS);

    const dup = odlukaPrikazaMobilneGreske({
      trenutna: prva.stanje,
      nova: {
        requestId: 'r1',
        partijaId: 'p1',
        turnToken: 't1',
        kod: 'RIJEC_NE_POSTOJI',
        tekst: 'Riječ ne postoji.',
      },
      sadaMs: 1500,
    });
    expect(dup.resetTimer).toBe(false);
    expect(dup.stanje?.expiresAt).toBe(prva.stanje?.expiresAt);

    const druga = odlukaPrikazaMobilneGreske({
      trenutna: prva.stanje,
      nova: {
        requestId: 'r2',
        partijaId: 'p1',
        turnToken: 't1',
        kod: 'RIJEC_ISKORISTENA',
        tekst: 'Riječ je već bila.',
      },
      sadaMs: 2000,
    });
    expect(druga.resetTimer).toBe(true);
    expect(druga.stanje?.requestId).toBe('r2');
  });

  it('C04: stari timeout ne uklanja noviji popup', () => {
    expect(
      smijeUklonitiTimeoutom({
        trenutna: {
          requestId: 'r2',
          partijaId: 'p1',
          turnToken: 't1',
          kod: 'x',
          tekst: 'y',
          startedAt: 1,
          expiresAt: 5000,
        },
        timeoutRequestId: 'r1',
      }),
    ).toBe(false);
  });

  it('C04: povratak iz pozadine skriva isteklo', () => {
    expect(
      odlukaNakonPovratkaAplikacije({
        trenutna: {
          requestId: 'r1',
          partijaId: 'p1',
          turnToken: 't1',
          kod: 'x',
          tekst: 'y',
          startedAt: 0,
          expiresAt: 1000,
        },
        sadaMs: 2000,
      }),
    ).toBeNull();
  });

  it('C04 FIX: povratak zadržava preostalo vrijeme (ne restart 4s)', () => {
    const startedAt = 1000;
    const expiresAt = startedAt + TRAJANJE_MOBILNE_GRESKE_MS;
    const sada = 2500;
    const stanje = odlukaNakonPovratkaAplikacije({
      trenutna: {
        requestId: 'r1',
        partijaId: 'p1',
        turnToken: 't1',
        kod: 'x',
        tekst: 'y',
        startedAt,
        expiresAt,
      },
      sadaMs: sada,
    });
    expect(stanje?.expiresAt).toBe(expiresAt);
    expect(stanje?.startedAt).toBe(startedAt);
    expect(preostaloMs({ expiresAt, sadaMs: sada })).toBe(expiresAt - sada);
  });
});
