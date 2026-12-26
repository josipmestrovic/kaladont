import { describe, expect, it } from 'vitest';
import { trebaPoslatiRedOdustani } from './red-umami-odustani.js';

const baza = {
  vecPoslano: false,
  usaoURed: true,
  napustaRadiPartije: false,
  prijelazNaPartiju: false,
};

describe('trebaPoslatiRedOdustani', () => {
  it('šalje jednom na klik Odustani', () => {
    expect(trebaPoslatiRedOdustani({ ...baza, razlog: 'odustani' })).toBe(true);
    expect(trebaPoslatiRedOdustani({ ...baza, razlog: 'odustani', vecPoslano: true })).toBe(false);
  });

  it('šalje na odlazak na naslovnicu ili profil', () => {
    expect(trebaPoslatiRedOdustani({
      ...baza,
      razlog: 'navigacija',
      toPathname: '/',
      type: 'goto',
    })).toBe(true);
    expect(trebaPoslatiRedOdustani({
      ...baza,
      razlog: 'navigacija',
      toPathname: '/profil',
      type: 'link',
    })).toBe(true);
  });

  it('ne šalje na match prema /partija/...', () => {
    expect(trebaPoslatiRedOdustani({
      ...baza,
      razlog: 'navigacija',
      napustaRadiPartije: true,
      toPathname: '/partija/abc',
      type: 'goto',
    })).toBe(false);
    expect(trebaPoslatiRedOdustani({
      ...baza,
      razlog: 'navigacija',
      prijelazNaPartiju: true,
      toPathname: '/partija/abc',
      type: 'goto',
    })).toBe(false);
    expect(trebaPoslatiRedOdustani({
      ...baza,
      razlog: 'navigacija',
      toPathname: '/partija/abc',
      type: 'goto',
    })).toBe(false);
  });

  it('ne šalje prije uspješnog ulaska u red', () => {
    expect(trebaPoslatiRedOdustani({
      ...baza,
      usaoURed: false,
      razlog: 'odustani',
    })).toBe(false);
    expect(trebaPoslatiRedOdustani({
      ...baza,
      usaoURed: false,
      razlog: 'navigacija',
      toPathname: '/',
      type: 'goto',
    })).toBe(false);
  });

  it('ne šalje na refresh koji ostaje na /red (beforeNavigate uvjet)', () => {
    expect(trebaPoslatiRedOdustani({
      ...baza,
      razlog: 'navigacija',
      toPathname: '/red',
      type: 'leave',
      willUnload: true,
    })).toBe(false);
    expect(trebaPoslatiRedOdustani({
      ...baza,
      razlog: 'navigacija',
      toPathname: null,
      type: 'leave',
      willUnload: true,
    })).toBe(false);
    expect(trebaPoslatiRedOdustani({
      ...baza,
      razlog: 'navigacija',
      toPathname: '/red',
      type: 'goto',
    })).toBe(false);
  });
});
