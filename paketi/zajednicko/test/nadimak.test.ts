import { describe, expect, it } from 'vitest';
import {
  jeValjanNadimak,
  KANON_MALA_SLOVA,
  KANON_VELIKA_SLOVA,
  kanonizirajNadimak,
} from '../src/nadimak.js';

describe('pravila nadimka', () => {
  it('dopušta slova, hrvatske znakove, brojeve, crticu i donju crtu', () => {
    expect(jeValjanNadimak('Ana')).toBe(true);
    expect(jeValjanNadimak('Čedo_42')).toBe(true);
    expect(jeValjanNadimak('Marko-7')).toBe(true);
  });

  it('odbija praznine, interpunkciju i pogrešnu duljinu', () => {
    expect(jeValjanNadimak('An')).toBe(false);
    expect(jeValjanNadimak('Ana Marko')).toBe(false);
    expect(jeValjanNadimak('Ana!')).toBe(false);
    expect(jeValjanNadimak('A'.repeat(13))).toBe(false);
  });
});

describe('kanonizirajNadimak', () => {
  it('izjednačuje ASCII i hrvatski case, a dijakritike drži različite', () => {
    expect(kanonizirajNadimak('Marko')).toBe('marko');
    expect(kanonizirajNadimak('MARKO')).toBe('marko');
    expect(kanonizirajNadimak('Čedo')).toBe('čedo');
    expect(kanonizirajNadimak('čedo')).toBe('čedo');
    expect(kanonizirajNadimak('Čedo')).not.toBe(kanonizirajNadimak('Cedo'));
    expect(kanonizirajNadimak('Đuro')).toBe('đuro');
    expect(kanonizirajNadimak('Šime_1')).toBe('šime_1');
    expect(kanonizirajNadimak('Željko-2')).toBe('željko-2');
  });

  it('ima paritet duljine mapa za SQL translate', () => {
    expect(KANON_VELIKA_SLOVA).toHaveLength(KANON_MALA_SLOVA.length);
    expect([...KANON_VELIKA_SLOVA]).toHaveLength(31);
  });
});
