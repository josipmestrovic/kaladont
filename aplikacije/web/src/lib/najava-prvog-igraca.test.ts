import { describe, expect, it } from 'vitest';
import {
  NAJAVA_PRVOG_IGRACA,
  igracAktivanZaNajavu,
  najavaPrvogIgracaUkljucena,
  sljedeciNaPotezuIzPayloada,
  smijePrimijenitiSustavBiraNajavu,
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

  it('isključen feature flag / produkcija: nema prikaza ni s 2+ aktivna', () => {
    expect(
      trebaPrikazatiNajavuPrvogIgraca({
        okruzenje: 'production',
        brojAktivnih: 3,
        zavrsena: false,
      }),
    ).toBe(false);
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

  it('nedostajući payload briše staru najavu (ne zadržava id)', () => {
    expect(sljedeciNaPotezuIzPayloada('igrac-a')).toBe('igrac-a');
    expect(sljedeciNaPotezuIzPayloada(null)).toBeNull();
    expect(sljedeciNaPotezuIzPayloada(undefined)).toBeNull();
  });

  it('ne najavljuje već eliminiranog igrača', () => {
    expect(igracAktivanZaNajavu('a', ['a', 'b'])).toBe(false);
    expect(igracAktivanZaNajavu('c', ['a', 'b'])).toBe(true);
    expect(igracAktivanZaNajavu('a', new Set(['a']))).toBe(false);
  });

  it('zastarjeli sustav-bira (kriva partija / starija verzija) se ne primjenjuje', () => {
    expect(
      smijePrimijenitiSustavBiraNajavu({
        aktivnaPartijaId: 'p-nova',
        dogadajPartijaId: 'p-stara',
        lokalnaVerzija: 5,
        dogadajVerzija: 9,
      }),
    ).toBe(false);
    expect(
      smijePrimijenitiSustavBiraNajavu({
        aktivnaPartijaId: 'p1',
        dogadajPartijaId: 'p1',
        lokalnaVerzija: 10,
        dogadajVerzija: 8,
      }),
    ).toBe(false);
    expect(
      smijePrimijenitiSustavBiraNajavu({
        aktivnaPartijaId: 'p1',
        dogadajPartijaId: 'p1',
        lokalnaVerzija: 5,
        dogadajVerzija: 6,
      }),
    ).toBe(true);
  });
});
