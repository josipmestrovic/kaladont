import { describe, expect, it } from 'vitest';
import { payloadUmamiDijeljenja } from './umami-payload.js';

describe('payloadUmamiDijeljenja', () => {
  it('šalje isključivo vrsta, izvor i nacin bez PII-ja', () => {
    const payload = payloadUmamiDijeljenja('partija', 'zavrsetak_partije', 'clipboard');
    expect(payload).toEqual({
      vrsta: 'partija',
      izvor: 'zavrsetak_partije',
      nacin: 'clipboard',
    });
    expect(Object.keys(payload).sort()).toEqual(['izvor', 'nacin', 'vrsta']);
    expect(JSON.stringify(payload)).not.toMatch(/partijaId|soba|nadimak|igracId|tekst/i);
  });
});
