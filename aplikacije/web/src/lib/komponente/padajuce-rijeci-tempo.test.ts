import { describe, expect, it } from 'vitest';
import {
  BRZINA_BOCNIH_RIJECI_PX_S,
  INTERVAL_BOCNIH_RIJECI_MS,
  odgodaSljedeceRijeciMs,
  trajanjePadanjaSekundi,
} from './padajuce-rijeci-tempo.js';

describe('tempo bočnih riječi', () => {
  it('traje točno onoliko koliko treba za put i izlazak iz zone', () => {
    expect(trajanjePadanjaSekundi(1100)).toBe((1100 + 40) / BRZINA_BOCNIH_RIJECI_PX_S);
    expect(BRZINA_BOCNIH_RIJECI_PX_S).toBe(30);
    expect(INTERVAL_BOCNIH_RIJECI_MS).toBe(4000);
  });

  it('ne pušta novu riječ dok prethodna nije dobila razmak', () => {
    expect(odgodaSljedeceRijeciMs(0)).toBe(4000);
    expect(odgodaSljedeceRijeciMs(1500)).toBe(2500);
    expect(odgodaSljedeceRijeciMs(4000)).toBe(0);
    expect(odgodaSljedeceRijeciMs(9000)).toBe(0);
  });
});
