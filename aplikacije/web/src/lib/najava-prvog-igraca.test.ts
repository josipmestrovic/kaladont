import { describe, expect, it } from 'vitest';
import {
  NAJAVA_PRVOG_IGRACA,
  najavaPrvogIgracaUkljucena,
  trebaPrikazatiNajavuPrvogIgraca,
  tekstNajavePrvogIgraca,
} from './najava-prvog-igraca.js';

describe('najava-prvog-igraca', () => {
  it('centralni flag je uključen (staging/dev QA)', () => {
    expect(NAJAVA_PRVOG_IGRACA).toBe(true);
  });

  it('uključena na development i staging, isključena na produkciji', () => {
    expect(najavaPrvogIgracaUkljucena('development')).toBe(true);
    expect(najavaPrvogIgracaUkljucena('staging')).toBe(true);
    expect(najavaPrvogIgracaUkljucena('production')).toBe(false);
    expect(najavaPrvogIgracaUkljucena('test')).toBe(false);
  });

  it('prikaz zahtijeva flag, ≥2 aktivna i nezavršenu partiju', () => {
    expect(
      trebaPrikazatiNajavuPrvogIgraca({
        okruzenje: 'staging',
        brojAktivnih: 2,
        zavrsena: false,
      }),
    ).toBe(true);
    expect(
      trebaPrikazatiNajavuPrvogIgraca({
        okruzenje: 'staging',
        brojAktivnih: 1,
        zavrsena: false,
      }),
    ).toBe(false);
    expect(
      trebaPrikazatiNajavuPrvogIgraca({
        okruzenje: 'production',
        brojAktivnih: 3,
        zavrsena: false,
      }),
    ).toBe(false);
    expect(
      trebaPrikazatiNajavuPrvogIgraca({
        okruzenje: 'staging',
        brojAktivnih: 2,
        zavrsena: true,
      }),
    ).toBe(false);
  });

  it('copy razlikuje lokalnog igrača i protivnika', () => {
    expect(
      tekstNajavePrvogIgraca({
        igracId: 'ja',
        mojIgracId: 'ja',
        nadimak: 'Josip',
      }),
    ).toBe('Ti igraš prvi!');
    expect(
      tekstNajavePrvogIgraca({
        igracId: 'bot',
        mojIgracId: 'ja',
        nadimak: 'Bruno',
      }),
    ).toBe('Bruno igra prvi');
  });
});
