import { describe, expect, it } from 'vitest';
import {
  noviBrojacRedovnihPoteza,
  zabiljeziZavrsenRedovniPotez,
  zavrseniRedovniPotezi,
} from '../src/igra/redovni-potezi.js';

describe('završeni redovni potezi bota', () => {
  it('broji svakog bota zasebno i isti token samo jednom', () => {
    const brojac = noviBrojacRedovnihPoteza();
    expect(zavrseniRedovniPotezi(brojac, 'bot-a')).toBe(0);
    zabiljeziZavrsenRedovniPotez(brojac, 'bot-a', 't1');
    zabiljeziZavrsenRedovniPotez(brojac, 'bot-a', 't1');
    zabiljeziZavrsenRedovniPotez(brojac, 'bot-b', 't2');
    expect(zavrseniRedovniPotezi(brojac, 'bot-a')).toBe(1);
    expect(zavrseniRedovniPotezi(brojac, 'bot-b')).toBe(1);
    zabiljeziZavrsenRedovniPotez(brojac, 'bot-a', 't3');
    expect(zavrseniRedovniPotezi(brojac, 'bot-a')).toBe(2);
    expect(zavrseniRedovniPotezi(noviBrojacRedovnihPoteza(), 'bot-a')).toBe(0);
  });
});
