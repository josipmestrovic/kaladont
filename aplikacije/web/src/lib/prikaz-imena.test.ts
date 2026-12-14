import { describe, expect, it } from 'vitest';
import { nadimakJeVecGost, prikazImenaIgraca } from './prikaz-imena.js';

describe('prikazImenaIgraca', () => {
  it('potvrđenog bota prikazuje točno kao BOT', () => {
    expect(prikazImenaIgraca(true, 'BOTINA')).toBe('BOT');
    expect(prikazImenaIgraca(true, 'SABOTER')).toBe('BOT');
    expect(prikazImenaIgraca(true, 'Igrač')).toBe('BOT');
  });

  it('čovjeka ne prepoznaje po tekstu nadimka', () => {
    expect(prikazImenaIgraca(false, 'BOTINA')).toBe('BOTINA');
    expect(prikazImenaIgraca(false, 'Ana')).toBe('Ana');
    expect(prikazImenaIgraca(undefined, 'BOT')).toBe('BOT');
  });
});

describe('nadimakJeVecGost', () => {
  it('prepoznaje zadani nadimak gosta', () => {
    expect(nadimakJeVecGost('Gost')).toBe(true);
    expect(nadimakJeVecGost('  gost  ')).toBe(true);
  });

  it('ostale nadimke ostavlja za oznaku', () => {
    expect(nadimakJeVecGost('VeseliJež42')).toBe(false);
    expect(nadimakJeVecGost('Ana')).toBe(false);
    expect(nadimakJeVecGost(null)).toBe(false);
  });
});
