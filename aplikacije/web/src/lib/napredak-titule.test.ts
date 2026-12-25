import { describe, expect, it } from 'vitest';
import {
  oblikIgara,
  odigraneJavneZaTitulu,
  preostaloDoTitule,
  prikaziNapredakTituleNaZavrsetku,
  tekstNapretkaTitule,
} from './napredak-titule.js';

describe('oblikIgara', () => {
  it('deklinira 1 / 2–4 / 5–10', () => {
    expect(oblikIgara(1)).toBe('igra');
    expect(oblikIgara(2)).toBe('igre');
    expect(oblikIgara(3)).toBe('igre');
    expect(oblikIgara(4)).toBe('igre');
    expect(oblikIgara(5)).toBe('igara');
    expect(oblikIgara(10)).toBe('igara');
  });
});

describe('tekstNapretkaTitule', () => {
  it('za 0 javnih partija ostavlja još 10 igara', () => {
    expect(tekstNapretkaTitule(0)).toBe(
      'Sada si Piskaralo, fali ti još 10 igara da otključaš titulu',
    );
  });

  it('nakon 6. partije koristi 4 igre', () => {
    expect(tekstNapretkaTitule(6)).toBe(
      'Sada si Piskaralo, fali ti još 4 igre da otključaš titulu',
    );
  });

  it('nakon 8. partije koristi 2 igre', () => {
    expect(tekstNapretkaTitule(8)).toBe(
      'Sada si Piskaralo, fali ti još 2 igre da otključaš titulu',
    );
  });

  it('nakon 9. partije koristi 1 igra', () => {
    expect(tekstNapretkaTitule(9)).toBe(
      'Sada si Piskaralo, fali ti još 1 igra da otključaš titulu',
    );
  });

  it('nakon 10. partije nema poruke', () => {
    expect(tekstNapretkaTitule(10)).toBeNull();
    expect(tekstNapretkaTitule(11)).toBeNull();
  });

  it('nepouzdan ulaz ne daje poruku', () => {
    expect(tekstNapretkaTitule(undefined)).toBeNull();
    expect(tekstNapretkaTitule(null)).toBeNull();
    expect(tekstNapretkaTitule(-1)).toBeNull();
    expect(tekstNapretkaTitule(Number.NaN)).toBeNull();
    expect(tekstNapretkaTitule('3')).toBeNull();
  });
});

describe('odigraneJavneZaTitulu', () => {
  it('preferira odigraneJavne, inače dnk.odigrano', () => {
    expect(odigraneJavneZaTitulu({ odigraneJavne: 3, dnkOdigrano: 9 })).toBe(3);
    expect(odigraneJavneZaTitulu({ dnkOdigrano: 4 })).toBe(4);
    expect(odigraneJavneZaTitulu({})).toBeNull();
  });
});

describe('preostaloDoTitule', () => {
  it('računa ostatak do 10 i staje na 0', () => {
    expect(preostaloDoTitule(0)).toBe(10);
    expect(preostaloDoTitule(9)).toBe(1);
    expect(preostaloDoTitule(10)).toBe(0);
    expect(preostaloDoTitule(undefined)).toBeNull();
  });
});

describe('prikaziNapredakTituleNaZavrsetku', () => {
  const javna = {
    fazaRezultati: true,
    jeTutorial: false,
    jeTrening: false,
    jePrivatna: false,
    jeIzazov: false,
    odigrano: 3,
  };

  it('prikazuje samo javni završetak s manje od 10 partija', () => {
    expect(prikaziNapredakTituleNaZavrsetku(javna)).toBe(true);
    expect(prikaziNapredakTituleNaZavrsetku({ ...javna, odigrano: 10 })).toBe(false);
    expect(prikaziNapredakTituleNaZavrsetku({ ...javna, fazaRezultati: false })).toBe(false);
    expect(prikaziNapredakTituleNaZavrsetku({ ...javna, jeTutorial: true })).toBe(false);
    expect(prikaziNapredakTituleNaZavrsetku({ ...javna, jeTrening: true })).toBe(false);
    expect(prikaziNapredakTituleNaZavrsetku({ ...javna, jePrivatna: true })).toBe(false);
    expect(prikaziNapredakTituleNaZavrsetku({ ...javna, jeIzazov: true })).toBe(false);
  });
});
