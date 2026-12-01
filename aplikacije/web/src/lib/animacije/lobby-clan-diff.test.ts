import { describe, expect, it } from 'vitest';
import { obradiClanDiff } from './lobby-clan-diff.js';

describe('obradiClanDiff', () => {
  it('prvi snapshot postavlja baseline bez novih ID-eva', () => {
    const ishod = obradiClanDiff(null, ['a', 'b']);
    expect(ishod.jePrviSnapshot).toBe(true);
    expect(ishod.noviIds).toEqual([]);
    expect([...ishod.baseline].sort()).toEqual(['a', 'b']);
  });

  it('kasniji snapshot vraća samo stvarno nove ID-eve', () => {
    const prvi = obradiClanDiff(null, ['a', 'b']);
    const drugi = obradiClanDiff(prvi.baseline, ['a', 'b', 'c']);
    expect(drugi.jePrviSnapshot).toBe(false);
    expect(drugi.noviIds).toEqual(['c']);
  });

  it('promjena istog skupa ne daje nove ID-eve', () => {
    const prvi = obradiClanDiff(null, ['a', 'b']);
    const drugi = obradiClanDiff(prvi.baseline, ['b', 'a']);
    expect(drugi.noviIds).toEqual([]);
  });

  it('odlazak uklanja ID iz baselinea; povratak je novi dolazak', () => {
    const prvi = obradiClanDiff(null, ['a', 'b']);
    const bezB = obradiClanDiff(prvi.baseline, ['a']);
    expect([...bezB.baseline]).toEqual(['a']);
    const povratak = obradiClanDiff(bezB.baseline, ['a', 'b']);
    expect(povratak.noviIds).toEqual(['b']);
  });

  it('null baseline nakon resetа ponovno tretira snapshot kao prvi', () => {
    const ishod = obradiClanDiff(null, ['x']);
    expect(ishod.jePrviSnapshot).toBe(true);
    expect(ishod.noviIds).toEqual([]);
  });
});
