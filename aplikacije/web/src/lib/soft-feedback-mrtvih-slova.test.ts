import { describe, expect, it } from 'vitest';
import {
  TEKST_GUMB_PRIJAVI_RIJEC,
  TEKST_SOFT_BEZ_RIJECI,
  TEKST_SOFT_PRIJAVI,
  TEKST_SOFT_S_RIJECI,
  TEKST_SOFT_UTJEHA,
  odigraneJavneZaSoftFeedback,
  smijePrikazatiSoftFeedbackMrtvihSlova,
  tekstSoftFeedbackMrtvihSlova,
  uzrocnaRijecOsobnihMrtvihSlova,
} from './soft-feedback-mrtvih-slova.js';

const osnovni = {
  prikazRutePartije: 'aktivna',
  kontekst: 'javna',
  profilSpreman: true,
  odigraneJavne: 0,
  osobniRazlogMrtvihSlova: 'ISPAO SI JER NE POSTOJI NASTAVAK NA CEMENT',
};

describe('tekstSoftFeedbackMrtvihSlova', () => {
  it('koristi odobreni copy uz uzročnu riječ i bez nje', () => {
    expect(tekstSoftFeedbackMrtvihSlova('cement')).toEqual({
      naslov: TEKST_SOFT_S_RIJECI,
      utjeha: TEKST_SOFT_UTJEHA,
      prijava: TEKST_SOFT_PRIJAVI,
      gumb: TEKST_GUMB_PRIJAVI_RIJEC,
    });
    expect(tekstSoftFeedbackMrtvihSlova(null).naslov).toBe(TEKST_SOFT_BEZ_RIJECI);
    expect(tekstSoftFeedbackMrtvihSlova('   ').naslov).toBe(TEKST_SOFT_BEZ_RIJECI);
  });
});

describe('odigraneJavneZaSoftFeedback', () => {
  it('prihvaća samo konačan nenegativan broj', () => {
    expect(odigraneJavneZaSoftFeedback(0)).toBe(0);
    expect(odigraneJavneZaSoftFeedback(2.9)).toBe(2);
    expect(odigraneJavneZaSoftFeedback(undefined)).toBeNull();
    expect(odigraneJavneZaSoftFeedback(null)).toBeNull();
    expect(odigraneJavneZaSoftFeedback('0')).toBeNull();
    expect(odigraneJavneZaSoftFeedback(-1)).toBeNull();
    expect(odigraneJavneZaSoftFeedback(Number.NaN)).toBeNull();
  });
});

describe('uzrocnaRijecOsobnihMrtvihSlova', () => {
  it('vraća uzročnu riječ samo za vlastita mrtva slova', () => {
    expect(
      uzrocnaRijecOsobnihMrtvihSlova(
        [{ igracId: 'ja', razlog: 'mrtva_slova_baza', rijecUzrok: 'cement' }],
        'ja',
      ),
    ).toBe('cement');
    expect(
      uzrocnaRijecOsobnihMrtvihSlova(
        [{ igracId: 'ja', razlog: 'istek', rijecUzrok: 'cement' }],
        'ja',
      ),
    ).toBeNull();
    expect(
      uzrocnaRijecOsobnihMrtvihSlova(
        [{ igracId: 'drugi', razlog: 'mrtva_slova_baza', rijecUzrok: 'cement' }],
        'ja',
      ),
    ).toBeNull();
  });
});

describe('smijePrikazatiSoftFeedbackMrtvihSlova', () => {
  it('prikazuje samo u prve 3 javne partije uz spreman profil', () => {
    expect(smijePrikazatiSoftFeedbackMrtvihSlova(osnovni)).toBe(true);
    expect(smijePrikazatiSoftFeedbackMrtvihSlova({ ...osnovni, odigraneJavne: 1 })).toBe(true);
    expect(smijePrikazatiSoftFeedbackMrtvihSlova({ ...osnovni, odigraneJavne: 2 })).toBe(true);
    expect(
      smijePrikazatiSoftFeedbackMrtvihSlova({ ...osnovni, prikazRutePartije: 'zavrsni_tijek' }),
    ).toBe(true);
  });

  it('sakriva feedback na 4. partiji, bez profila i izvan javne igre', () => {
    expect(smijePrikazatiSoftFeedbackMrtvihSlova({ ...osnovni, odigraneJavne: 3 })).toBe(false);
    expect(smijePrikazatiSoftFeedbackMrtvihSlova({ ...osnovni, odigraneJavne: undefined })).toBe(
      false,
    );
    expect(smijePrikazatiSoftFeedbackMrtvihSlova({ ...osnovni, profilSpreman: false })).toBe(false);
    expect(smijePrikazatiSoftFeedbackMrtvihSlova({ ...osnovni, kontekst: 'trening' })).toBe(false);
    expect(smijePrikazatiSoftFeedbackMrtvihSlova({ ...osnovni, kontekst: 'privatna' })).toBe(false);
    expect(smijePrikazatiSoftFeedbackMrtvihSlova({ ...osnovni, kontekst: 'izazov' })).toBe(false);
    expect(smijePrikazatiSoftFeedbackMrtvihSlova({ ...osnovni, kontekst: 'tutorial' })).toBe(false);
  });

  it('ne dira završni ekran i ne prikazuje se bez osobnog razloga mrtvih slova', () => {
    expect(
      smijePrikazatiSoftFeedbackMrtvihSlova({ ...osnovni, prikazRutePartije: 'rezultati' }),
    ).toBe(false);
    expect(
      smijePrikazatiSoftFeedbackMrtvihSlova({ ...osnovni, osobniRazlogMrtvihSlova: null }),
    ).toBe(false);
  });
});
