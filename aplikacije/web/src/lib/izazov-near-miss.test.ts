import { describe, expect, it } from 'vitest';
import { nearMissIzazova } from './izazov-near-miss.js';

const prazanCilj = {
  bezPogreske: { required: false, met: true },
  bezZavrsavanjaNaKa: { required: false, met: true },
  dugeRijeci: { required: 3, current: 2, met: false },
  rijetkeRijeci: { required: 0, current: 0, met: true },
  uspjesanDokaz: { required: 0, current: 0, met: true },
  sviCiljeviIspunjeni: false,
};

describe('nearMissIzazova', () => {
  it('prikazuje Skoro! kad fali 1 duga riječ', () => {
    const n = nearMissIzazova({
      uspjeh: false,
      reason: 'cilj_neispunjen',
      goalProgress: prazanCilj,
      plasmani: [],
      mojIgracId: 'a',
      brojIgraca: 2,
    });
    expect(n?.naslov).toBe('Skoro!');
    expect(n?.poruka).toContain('1 duga riječ');
  });

  it('prikazuje Skoro! kad fale 2 duge riječi uz cilj >= 3', () => {
    const n = nearMissIzazova({
      uspjeh: false,
      reason: 'cilj_neispunjen',
      goalProgress: { ...prazanCilj, dugeRijeci: { required: 3, current: 1, met: false } },
      plasmani: [],
      mojIgracId: 'a',
      brojIgraca: 2,
    });
    expect(n?.poruka).toContain('2 duge riječi');
  });

  it('ne prikazuje near-miss kad fale 2 od 2', () => {
    expect(
      nearMissIzazova({
        uspjeh: false,
        reason: 'cilj_neispunjen',
        goalProgress: { ...prazanCilj, dugeRijeci: { required: 2, current: 0, met: false } },
        plasmani: [],
        mojIgracId: 'a',
        brojIgraca: 2,
      }),
    ).toBeNull();
  });

  it('prikazuje Skoro! za 2. mjesto u Troboju', () => {
    const n = nearMissIzazova({
      uspjeh: false,
      reason: 'eliminiran',
      goalProgress: null,
      plasmani: [
        { igracId: 'b', nadimak: 'B', plasman: 1, bodovi: 0, eliminacije: 0, nacinIspadanja: null, javniProfil: false, jeBot: true },
        { igracId: 'a', nadimak: 'A', plasman: 2, bodovi: 0, eliminacije: 0, nacinIspadanja: null, javniProfil: false, jeBot: false },
        { igracId: 'c', nadimak: 'C', plasman: 3, bodovi: 0, eliminacije: 0, nacinIspadanja: null, javniProfil: false, jeBot: true },
      ],
      mojIgracId: 'a',
      brojIgraca: 3,
    });
    expect(n?.poruka).toContain('drugi');
  });
});
