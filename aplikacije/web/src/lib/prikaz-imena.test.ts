import { describe, expect, it } from 'vitest';
import { prikazImenaIgraca } from './prikaz-imena.js';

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
