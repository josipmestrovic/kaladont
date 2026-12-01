import { describe, expect, it } from 'vitest';
import {
  jeZavrsnaEliminacija,
  smijePrikazatiPromatraca,
  smijePrikazatiSpremanje,
} from './zavrsni-prijelaz.js';

describe('zavrsni-prijelaz (#211)', () => {
  it('završna elim: plasman 2 ili partijaZavrsava (rani stop)', () => {
    expect(jeZavrsnaEliminacija({ plasman: 2 })).toBe(true);
    expect(jeZavrsnaEliminacija({ plasman: 3, partijaZavrsava: true })).toBe(true);
    expect(jeZavrsnaEliminacija({ plasman: 3 })).toBe(false);
    expect(jeZavrsnaEliminacija({ plasman: 4 })).toBe(false);
  });

  it('promatrač: ne na terminalnoj elim / kraju', () => {
    expect(
      smijePrikazatiPromatraca({
        jeEliminiran: true,
        imaKraj: false,
        partijaZavrsava: false,
        statusSpremanja: 'nije_zavrsena',
        ponistena: false,
      }),
    ).toBe(true);
    expect(
      smijePrikazatiPromatraca({
        jeEliminiran: true,
        imaKraj: false,
        partijaZavrsava: true,
        statusSpremanja: 'nije_zavrsena',
        ponistena: false,
      }),
    ).toBe(false);
    expect(
      smijePrikazatiPromatraca({
        jeEliminiran: true,
        imaKraj: true,
        partijaZavrsava: false,
        statusSpremanja: 'nije_zavrsena',
        ponistena: false,
      }),
    ).toBe(false);
  });

  it('Spremanje: samo bez kraja (recovery)', () => {
    expect(
      smijePrikazatiSpremanje({ imaKraj: false, statusSpremanja: 'spremanje_rezultata' }),
    ).toBe(true);
    expect(
      smijePrikazatiSpremanje({ imaKraj: true, statusSpremanja: 'spremanje_rezultata' }),
    ).toBe(false);
    expect(
      smijePrikazatiSpremanje({ imaKraj: false, statusSpremanja: 'nije_zavrsena' }),
    ).toBe(false);
  });
});
