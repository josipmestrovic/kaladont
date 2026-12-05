import { describe, expect, it } from 'vitest';
import { jeSiguranPovratniPut } from '../src/povratni-put.js';

describe('siguran povratni put', () => {
  it('prihvaća postojeće lokalne statične i dinamičke rute', () => {
    expect(jeSiguranPovratniPut('/')).toBe(true);
    expect(jeSiguranPovratniPut('/postavke?tab=pristup')).toBe(true);
    expect(jeSiguranPovratniPut('/partija/123e4567-e89b-42d3-a456-426614174000')).toBe(true);
  });

  it.each([
    'https://zli.example/',
    '//zli.example/',
    '/%2f%2fzli.example/',
    '/postavke\\zli',
    '/nepoznato',
    '/partija/not-an-uuid',
  ])('odbija vanjsko ili nepostojeće odredište %s', (put) => {
    expect(jeSiguranPovratniPut(put)).toBe(false);
  });
});
