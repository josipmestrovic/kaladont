import { describe, expect, it } from 'vitest';
import {
  odigraneJavneJeEksplicitnaNula,
  profilSpremanZaFirstTimeHint,
  smijePrikazatiFirstTimeHint,
  tekstFirstTimeHinta,
  trebaPricekatiNaknadniProfilZaHint,
} from './first-time-hint.js';

const osnovni = {
  prikazRutePartije: 'aktivna',
  gameplayZavrsen: false,
  kontekst: 'javna',
  profilSpreman: true,
  odigraneJavne: 0,
  lokalniPrihvatioRijec: false,
  prviLokalniPotezZavrsenBezRijeci: false,
  trazenaSlova: 'alj',
};

describe('tekstFirstTimeHinta', () => {
  it('ubacuje tražena slova velikim slovima', () => {
    expect(tekstFirstTimeHinta('alj')).toBe(
      'Zadnja 2 slova su ALJ. Upiši riječ koja počinje na ALJ.',
    );
  });
});

describe('odigraneJavneJeEksplicitnaNula', () => {
  it('prihvaća samo broj 0, ne undefined ni string', () => {
    expect(odigraneJavneJeEksplicitnaNula(0)).toBe(true);
    expect(odigraneJavneJeEksplicitnaNula(undefined)).toBe(false);
    expect(odigraneJavneJeEksplicitnaNula(null)).toBe(false);
    expect(odigraneJavneJeEksplicitnaNula('0')).toBe(false);
    expect(odigraneJavneJeEksplicitnaNula(1)).toBe(false);
  });
});

describe('profilSpremanZaFirstTimeHint', () => {
  it('čeka potpuno osvježenje profila za aktualnu partiju', () => {
    expect(
      profilSpremanZaFirstTimeHint({
        status: 'spreman',
        potpun: true,
        osvjezenZaPartijaId: 'p1',
        partijaId: 'p1',
      }),
    ).toBe(true);
    expect(
      profilSpremanZaFirstTimeHint({
        status: 'spreman',
        potpun: true,
        osvjezenZaPartijaId: null,
        partijaId: 'p1',
      }),
    ).toBe(false);
    expect(
      profilSpremanZaFirstTimeHint({
        status: 'spreman',
        potpun: true,
        osvjezenZaPartijaId: 'p1',
        partijaId: 'p2',
      }),
    ).toBe(false);
    expect(
      profilSpremanZaFirstTimeHint({
        status: 'greska',
        potpun: true,
        osvjezenZaPartijaId: 'p1',
        partijaId: 'p1',
      }),
    ).toBe(false);
    expect(
      profilSpremanZaFirstTimeHint({
        status: 'spreman',
        potpun: false,
        osvjezenZaPartijaId: 'p1',
        partijaId: 'p1',
      }),
    ).toBe(false);
  });
});

describe('trebaPricekatiNaknadniProfilZaHint', () => {
  it('nakon prekinutog osvježenja čeka dok profil ponovno nije spreman i potpun', () => {
    expect(trebaPricekatiNaknadniProfilZaHint({ status: 'spreman', potpun: true })).toBe(false);
    expect(trebaPricekatiNaknadniProfilZaHint({ status: 'spreman', potpun: false })).toBe(true);
    expect(trebaPricekatiNaknadniProfilZaHint({ status: 'prazno', potpun: false })).toBe(true);
    expect(trebaPricekatiNaknadniProfilZaHint({ status: 'ucitavanje', potpun: false })).toBe(true);
    expect(trebaPricekatiNaknadniProfilZaHint({ status: 'greska', potpun: false })).toBe(true);
  });
});

describe('smijePrikazatiFirstTimeHint', () => {
  it('prikazuje hint samo u prvoj javnoj Brzoj igri', () => {
    expect(smijePrikazatiFirstTimeHint(osnovni)).toBe(true);
  });

  it('fail-closed kad profil nije spreman ili broj nije eksplicitna 0', () => {
    expect(smijePrikazatiFirstTimeHint({ ...osnovni, profilSpreman: false })).toBe(false);
    expect(smijePrikazatiFirstTimeHint({ ...osnovni, odigraneJavne: undefined })).toBe(false);
    expect(smijePrikazatiFirstTimeHint({ ...osnovni, odigraneJavne: 1 })).toBe(false);
  });

  it('ne prikazuje hint izvan javne aktivne faze', () => {
    expect(smijePrikazatiFirstTimeHint({ ...osnovni, kontekst: 'tutorial' })).toBe(false);
    expect(smijePrikazatiFirstTimeHint({ ...osnovni, kontekst: 'trening' })).toBe(false);
    expect(smijePrikazatiFirstTimeHint({ ...osnovni, kontekst: 'privatna' })).toBe(false);
    expect(smijePrikazatiFirstTimeHint({ ...osnovni, kontekst: 'izazov' })).toBe(false);
    expect(smijePrikazatiFirstTimeHint({ ...osnovni, prikazRutePartije: 'zavrsni_tijek' })).toBe(
      false,
    );
    expect(smijePrikazatiFirstTimeHint({ ...osnovni, prikazRutePartije: 'rezultati' })).toBe(false);
    expect(smijePrikazatiFirstTimeHint({ ...osnovni, gameplayZavrsen: true })).toBe(false);
  });

  it('gasi se nakon prihvaćene riječi ili kraja prvog vlastitog poteza', () => {
    expect(smijePrikazatiFirstTimeHint({ ...osnovni, lokalniPrihvatioRijec: true })).toBe(false);
    expect(
      smijePrikazatiFirstTimeHint({ ...osnovni, prviLokalniPotezZavrsenBezRijeci: true }),
    ).toBe(false);
  });

  it('traži autoritativna tražena slova', () => {
    expect(smijePrikazatiFirstTimeHint({ ...osnovni, trazenaSlova: null })).toBe(false);
    expect(smijePrikazatiFirstTimeHint({ ...osnovni, trazenaSlova: '  ' })).toBe(false);
  });
});
