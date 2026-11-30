import { afterEach, describe, expect, it } from 'vitest';
import {
  imaBlokaduProlaznePovijesti,
  ocistiBlokaduProlaznePovijesti,
  oznaciBlokaduProlaznePovijesti,
  potrosiBlokaduProlaznePovijesti,
  resetirajBlokaduProlaznePovijestiZaTestove,
} from './blokada-prolazne-povijesti.js';

afterEach(() => {
  resetirajBlokaduProlaznePovijestiZaTestove();
});

describe('blokada prolazne povijesti (#208)', () => {
  it('oznaka se potroši jednokratno — sprječava ponovljeno presretanje', () => {
    expect(potrosiBlokaduProlaznePovijesti()).toBe(false);
    oznaciBlokaduProlaznePovijesti();
    expect(imaBlokaduProlaznePovijesti()).toBe(true);
    expect(potrosiBlokaduProlaznePovijesti()).toBe(true);
    expect(potrosiBlokaduProlaznePovijesti()).toBe(false);
    expect(imaBlokaduProlaznePovijesti()).toBe(false);
  });

  it('ocisti makne blokadu bez potrošnje', () => {
    oznaciBlokaduProlaznePovijesti();
    ocistiBlokaduProlaznePovijesti();
    expect(imaBlokaduProlaznePovijesti()).toBe(false);
    expect(potrosiBlokaduProlaznePovijesti()).toBe(false);
  });
});
