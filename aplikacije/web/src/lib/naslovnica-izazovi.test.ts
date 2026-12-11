import { describe, expect, it } from 'vitest';
import { BROJ_AKTIVNIH_IZAZOVA } from 'zajednicko';
import { defaultOpisIzazova, prikazIzazovaKartice } from './naslovnica-izazovi.js';

describe('naslovnica-izazovi', () => {
  it('kartica ima samo jednu rečenicu', () => {
    const opis = `Prelazi ${BROJ_AKTIVNIH_IZAZOVA} sve težih nivoa.`;
    expect(defaultOpisIzazova()).toBe(opis);
    expect(prikazIzazovaKartice()).toEqual({ vrsta: 'default', opis });
  });
});
