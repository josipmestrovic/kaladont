import { afterEach, describe, expect, it, vi } from 'vitest';
import { zabiljeziUmamiDogadjaj } from './umami.js';

describe('zabiljeziUmamiDogadjaj', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('šalje događaj bez parametara', () => {
    const track = vi.fn();
    vi.stubGlobal('window', { umami: { track } });
    zabiljeziUmamiDogadjaj('privatna-soba-kreirana');
    expect(track).toHaveBeenCalledWith('privatna-soba-kreirana');
    expect(track).toHaveBeenCalledTimes(1);
  });

  it('šalje registracija-uspjesna bez parametara', () => {
    const track = vi.fn();
    vi.stubGlobal('window', { umami: { track } });
    zabiljeziUmamiDogadjaj('registracija-uspjesna');
    expect(track).toHaveBeenCalledWith('registracija-uspjesna');
    expect(track).toHaveBeenCalledTimes(1);
  });

  it('šalje tutorial događaje lijevka', () => {
    const track = vi.fn();
    vi.stubGlobal('window', { umami: { track } });
    zabiljeziUmamiDogadjaj('tutorial-pokrenut', { uredjaj: 'desktop', gost: 'da', verzija: '2' });
    zabiljeziUmamiDogadjaj('tutorial-korak', { korak: 'avatar', akcija: 'viewed', vrijeme_sec: '0' });
    zabiljeziUmamiDogadjaj('tutorial-odustao', { korak: 'word_input', vrijeme_sec: '12', potezi: '0', uredjaj: 'mobile' });
    zabiljeziUmamiDogadjaj('tutorial-zavrsen', {
      ishod: 'win',
      potezi: '3',
      ukupno_poteza: '8',
      trajanje_sec: '90',
      botovi: '3',
      nevaljani: '1',
      prva_rijec_sec: '14',
      uredjaj: 'desktop',
    });
    zabiljeziUmamiDogadjaj('tutorial-rijec', {
      valjana: 'ne',
      prva: 'da',
      opasna: 'ne',
      vrijeme_ms: '1200',
      pokusaj: '1',
      greska: 'not_in_dict',
    });
    zabiljeziUmamiDogadjaj('tutorial-predaja', { blokirano: 'da' });
    expect(track).toHaveBeenNthCalledWith(1, 'tutorial-pokrenut', { uredjaj: 'desktop', gost: 'da', verzija: '2' });
    expect(track).toHaveBeenNthCalledWith(2, 'tutorial-korak', { korak: 'avatar', akcija: 'viewed', vrijeme_sec: '0' });
    expect(track).toHaveBeenNthCalledWith(3, 'tutorial-odustao', { korak: 'word_input', vrijeme_sec: '12', potezi: '0', uredjaj: 'mobile' });
    expect(track).toHaveBeenNthCalledWith(4, 'tutorial-zavrsen', {
      ishod: 'win',
      potezi: '3',
      ukupno_poteza: '8',
      trajanje_sec: '90',
      botovi: '3',
      nevaljani: '1',
      prva_rijec_sec: '14',
      uredjaj: 'desktop',
    });
    expect(track).toHaveBeenNthCalledWith(5, 'tutorial-rijec', {
      valjana: 'ne',
      prva: 'da',
      opasna: 'ne',
      vrijeme_ms: '1200',
      pokusaj: '1',
      greska: 'not_in_dict',
    });
    expect(track).toHaveBeenNthCalledWith(6, 'tutorial-predaja', { blokirano: 'da' });
  });

  it('šalje događaj s parametrima', () => {
    const track = vi.fn();
    vi.stubGlobal('window', { umami: { track } });
    zabiljeziUmamiDogadjaj('mod-klik', { mod: 'brza_igra', izvor: 'naslovnica' });
    expect(track).toHaveBeenCalledWith('mod-klik', {
      mod: 'brza_igra',
      izvor: 'naslovnica',
    });
  });

  it('šalje brza-igra-format za Dvoboj i Troboj', () => {
    const track = vi.fn();
    vi.stubGlobal('window', { umami: { track } });
    zabiljeziUmamiDogadjaj('brza-igra-format', { format: 'dvoboj', izvor: 'naslovnica' });
    zabiljeziUmamiDogadjaj('brza-igra-format', { format: 'troboj', izvor: 'ljestvice' });
    expect(track).toHaveBeenNthCalledWith(1, 'brza-igra-format', {
      format: 'dvoboj',
      izvor: 'naslovnica',
    });
    expect(track).toHaveBeenNthCalledWith(2, 'brza-igra-format', {
      format: 'troboj',
      izvor: 'ljestvice',
    });
  });

  it('šalje navigacija-klik s točnim argumentima', () => {
    const track = vi.fn();
    vi.stubGlobal('window', { umami: { track } });
    zabiljeziUmamiDogadjaj('navigacija-klik', {
      odrediste: 'ljestvice',
      izvor: 'naslovnica',
    });
    expect(track).toHaveBeenCalledExactlyOnceWith('navigacija-klik', {
      odrediste: 'ljestvice',
      izvor: 'naslovnica',
    });
  });

  it('ne ruši UI kad tracker nedostaje', () => {
    vi.stubGlobal('window', {});
    expect(() =>
      zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'naslovnica' }),
    ).not.toThrow();
  });

  it('ne ruši UI kad window nije dostupan', () => {
    vi.stubGlobal('window', undefined);
    expect(() => zabiljeziUmamiDogadjaj('avatar-spremljen')).not.toThrow();
  });

  it('ne ruši UI kad tracker sinkrono baci grešku', () => {
    vi.stubGlobal('window', {
      umami: {
        track: () => {
          throw new Error('blokiran');
        },
      },
    });
    expect(() =>
      zabiljeziUmamiDogadjaj('mod-klik', { mod: 'trening', izvor: 'naslovnica' }),
    ).not.toThrow();
  });

  it('šalje događaje čekaonice s kantama bez identifikatora', () => {
    const track = vi.fn();
    vi.stubGlobal('window', { umami: { track } });
    zabiljeziUmamiDogadjaj('red-ulazak', { ljudi_u_redu: '1', online_ljudi: '2-5' });
    zabiljeziUmamiDogadjaj('red-online', { online_ljudi: '1' });
    zabiljeziUmamiDogadjaj('red-popuni-botove', { ljudi_u_redu: '1', cekanje_s: '0-5' });
    zabiljeziUmamiDogadjaj('red-odustani', { ljudi_u_redu: '2', online_ljudi: '6-20' });
    zabiljeziUmamiDogadjaj('igra-zapoceta', { kontekst: 'javna', redni: '1', do_prve_s: '0-30' });
    expect(track).toHaveBeenNthCalledWith(1, 'red-ulazak', { ljudi_u_redu: '1', online_ljudi: '2-5' });
    expect(track).toHaveBeenNthCalledWith(2, 'red-online', { online_ljudi: '1' });
    expect(track).toHaveBeenNthCalledWith(3, 'red-popuni-botove', { ljudi_u_redu: '1', cekanje_s: '0-5' });
    expect(track).toHaveBeenNthCalledWith(4, 'red-odustani', { ljudi_u_redu: '2', online_ljudi: '6-20' });
    expect(track).toHaveBeenNthCalledWith(5, 'igra-zapoceta', { kontekst: 'javna', redni: '1', do_prve_s: '0-30' });
  });

  it('šalje dijeljenje samo s vrstom, izvorom i načinom', () => {
    const track = vi.fn();
    vi.stubGlobal('window', { umami: { track } });
    zabiljeziUmamiDogadjaj('dijeljenje', {
      vrsta: 'ljestvica',
      izvor: 'ljestvice',
      nacin: 'native',
    });
    expect(track).toHaveBeenCalledWith('dijeljenje', {
      vrsta: 'ljestvica',
      izvor: 'ljestvice',
      nacin: 'native',
    });
    const payload = track.mock.calls[0]?.[1] as Record<string, string>;
    expect(Object.keys(payload).sort()).toEqual(['izvor', 'nacin', 'vrsta']);
  });

  it('ne ruši UI kad tracker odbije Promise', async () => {
    const track = vi.fn(() => Promise.reject(new Error('mreza')));
    vi.stubGlobal('window', { umami: { track } });
    expect(() => zabiljeziUmamiDogadjaj('privatna-soba-link-kopiran')).not.toThrow();
    await Promise.resolve();
    expect(track).toHaveBeenCalledWith('privatna-soba-link-kopiran');
  });
});
