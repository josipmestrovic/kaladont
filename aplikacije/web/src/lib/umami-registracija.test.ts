import { afterEach, describe, expect, it, vi } from 'vitest';
import { zabiljeziUspjesnuRegistraciju } from './umami-registracija.js';

describe('zabiljeziUspjesnuRegistraciju', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('šalje ujedinjeni događaj bez parametara', () => {
    const track = vi.fn();
    vi.stubGlobal('window', { umami: { track } });
    zabiljeziUspjesnuRegistraciju();
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('registracija-uspjesna');
  });

  it('ne ruši UI kad tracker nedostaje', () => {
    vi.stubGlobal('window', {});
    expect(() => zabiljeziUspjesnuRegistraciju()).not.toThrow();
  });
});
