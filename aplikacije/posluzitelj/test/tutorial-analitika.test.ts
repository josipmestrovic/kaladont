import { describe, expect, it } from 'vitest';
import {
  ishodTutorialaIzKraja,
  mapirajGreskuTutoriala,
  nastavakUProzoru,
  odlukaUpisaKrajaTutoriala,
  trajanjeSecOdPocetka,
} from '../src/analitika/tutorial-sazetak.js';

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

  it('abandoned ne prepisuje finalni ishod, a finalni smije prepisati abandoned', () => {
    const zavrseno = new Date('2026-12-25T10:00:00.000Z');
    expect(odlukaUpisaKrajaTutoriala({
      postojeciIshod: null,
      postojeciZavrsenoU: null,
      noviIshod: 'abandoned',
    })).toBe('upisi');
    expect(odlukaUpisaKrajaTutoriala({
      postojeciIshod: 'abandoned',
      postojeciZavrsenoU: zavrseno,
      noviIshod: 'abandoned',
    })).toBe('odbij');
    expect(odlukaUpisaKrajaTutoriala({
      postojeciIshod: 'abandoned',
      postojeciZavrsenoU: zavrseno,
      noviIshod: 'win',
    })).toBe('prepisi-abandoned');
    expect(odlukaUpisaKrajaTutoriala({
      postojeciIshod: 'win',
      postojeciZavrsenoU: zavrseno,
      noviIshod: 'loss',
    })).toBe('odbij');
    expect(odlukaUpisaKrajaTutoriala({
      postojeciIshod: 'surrender',
      postojeciZavrsenoU: zavrseno,
      noviIshod: 'abandoned',
    })).toBe('odbij');
  });

  it('pri prepisu abandoned računa trajanje od početka do novog kraja', () => {
    expect(trajanjeSecOdPocetka(
      new Date('2026-12-25T10:00:00.000Z'),
      new Date('2026-12-25T10:01:40.000Z'),
    )).toBe(100);
  });

  it('nastavak broji samo završeni tutorial i igru nakon kraja unutar prozora', () => {
    const zavrsenoU = new Date('2026-12-25T10:00:00.000Z');
    expect(nastavakUProzoru({
      ishod: 'win',
      zavrsenoU,
      prvaStvarnaIgraU: new Date('2026-12-25T10:10:00.000Z'),
      granicaMs: 30 * 60 * 1000,
    })).toBe(true);
    expect(nastavakUProzoru({
      ishod: 'win',
      zavrsenoU,
      prvaStvarnaIgraU: new Date('2026-12-25T09:50:00.000Z'),
      granicaMs: 30 * 60 * 1000,
    })).toBe(false);
    expect(nastavakUProzoru({
      ishod: 'abandoned',
      zavrsenoU,
      prvaStvarnaIgraU: new Date('2026-12-25T10:10:00.000Z'),
      granicaMs: 30 * 60 * 1000,
    })).toBe(false);
    expect(nastavakUProzoru({
      ishod: 'loss',
      zavrsenoU,
      prvaStvarnaIgraU: new Date('2026-12-26T11:00:00.000Z'),
      granicaMs: 24 * 60 * 60 * 1000,
    })).toBe(false);
  });
});
