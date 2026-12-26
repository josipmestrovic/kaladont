import { describe, expect, it } from 'vitest';
import { definicijaMisije, type MetrikeMisijaIgre, type MisijaDto } from '../src/misije.js';
import {
  oziviMetrikeMisijaIgre,
  primijeniMetrikuNaDodjelu,
  smijePrimitiMisijskiNapredak,
  snapshotIzMisijeDto,
} from '../src/misije-metrika.js';

function metrike(overrides: Partial<MetrikeMisijaIgre> = {}): MetrikeMisijaIgre {
  return {
    izvorId: '00000000-0000-4000-8000-000000000001',
    kontekst: 'javna',
    mod: 'tri_igraca',
    igracId: '00000000-0000-4000-8000-000000000002',
    zavrsenoU: new Date('2026-12-26T12:00:00Z'),
    plasman: 2,
    nacinIspadanja: 'ne_znam',
    prihvaceneRijeci: 4,
    najduziNiz: 3,
    dugeRijeci: 1,
    jakoDugeRijeci: 0,
    rijetkeRijeci: 0,
    jakoRijetkeRijeci: 0,
    dugeIRijetkeRijeci: 0,
    eliminacije: 0,
    kaladontIzvedbe: 0,
    razlicitiPoceci: ['ka'],
    pravila: 'klasicni',
    odabranaPravila: 'klasicni',
    spojeniDvoboj: false,
    uspjesniDokazi: 0,
    kaladontSljedeciUzTriPlus: 0,
    ...overrides,
  };
}

describe('zajednički matcher misija', () => {
  it('D01 broji javnu igru s prihvaćenom riječi', () => {
    const d = definicijaMisije('D01')!;
    const r = primijeniMetrikuNaDodjelu({
      predlozakId: 'D01',
      snapshot: {
        metrika: d.metrika,
        cilj: d.cilj,
        kontekst: d.kontekst,
        mod: d.mod,
      },
      napredak: 0,
      podstanje: {},
      metrike: metrike(),
    });
    expect(r.noviNapredak).toBe(1);
  });

  it('prekid ne smije primiti napredak', () => {
    expect(smijePrimitiMisijskiNapredak(metrike({ nacinIspadanja: 'prekid' }))).toBe(false);
  });

  it('snapshotIzMisijeDto prenosi prag, modove i pravilnik', () => {
    const dto = {
      predlozakId: 'D23',
      metrika: 'partije',
      cilj: 1,
      kontekst: 'javna',
      mod: 'oba',
      pragMetrike: null,
      modovi: ['tri_igraca', 'cetiri_igraca'],
      pravilnik: 'klasicni',
    } as MisijaDto;
    expect(snapshotIzMisijeDto(dto).modovi).toEqual(['tri_igraca', 'cetiri_igraca']);
    expect(snapshotIzMisijeDto(dto).pravilnik).toBe('klasicni');
  });

  it('oziviMetrikeMisijaIgre pretvara ISO datum', () => {
    const zive = oziviMetrikeMisijaIgre({
      ...metrike(),
      zavrsenoU: '2026-12-26T12:00:00.000Z',
    });
    expect(zive.zavrsenoU).toBeInstanceOf(Date);
    expect(zive.zavrsenoU.toISOString()).toBe('2026-12-26T12:00:00.000Z');
  });
});
