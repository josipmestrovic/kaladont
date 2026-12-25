import { describe, expect, it } from 'vitest';
import { ishodTutorialaIzKraja, mapirajGreskuTutoriala } from '../src/analitika/tutorial-sazetak.js';

describe('ishod i greške tutorial analitike', () => {
  it('razlikuje pobjedu, predaju i poraz', () => {
    expect(ishodTutorialaIzKraja({ covjekPobijedio: true, nacinIspadanja: null })).toBe('win');
    expect(ishodTutorialaIzKraja({ covjekPobijedio: false, nacinIspadanja: 'ne_znam' })).toBe('surrender');
    expect(ishodTutorialaIzKraja({ covjekPobijedio: false, nacinIspadanja: 'mrtva_slova' })).toBe('loss');
  });

  it('mapira kodove odbijene riječi na tip greške', () => {
    expect(mapirajGreskuTutoriala('RIJEC_NE_POSTOJI')).toBe('not_in_dict');
    expect(mapirajGreskuTutoriala('KRIVA_SLOVA')).toBe('wrong_prefix');
    expect(mapirajGreskuTutoriala('PREKRATKA_RIJEC')).toBe('too_short');
    expect(mapirajGreskuTutoriala('RIJEC_ISKORISTENA')).toBe('repeated');
  });
});
