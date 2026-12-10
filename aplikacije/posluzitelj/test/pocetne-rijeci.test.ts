import { describe, expect, it } from 'vitest';
import { zadnjaDva, type VrstaRijeci } from 'zajednicko';
import {
  nijeSistemskoOtvaranjeNaKa,
  odaberiRezervnuPocetnuRijec,
  odaberiSigurnuPocetnuRijec,
  POCETNI_SEED_SIGURNIH_RIJECI,
  SKUP_SIGURNIH_RIJECI,
} from '../src/rjecnik/pocetne-rijeci.js';

interface TestnaRijec {
  grupe: string[];
  vrste: VrstaRijeci[];
  prefiks: string;
}

function odaberi(
  rijeci: Record<string, TestnaRijec>,
  iskoristeneGrupe: ReadonlySet<string> = new Set(),
  dopusteneVrste?: ReadonlySet<VrstaRijeci>,
): string | null {
  return odaberiSigurnuPocetnuRijec({
    iskoristeneGrupe,
    dopusteneVrste,
    grupeZa: (rijec) => rijeci[rijec]?.grupe ?? [],
    vrsteZa: (rijec) => rijeci[rijec]?.vrste ?? [],
    rijeciNa: (prefiks) => Object.entries(rijeci).filter(([, podaci]) => podaci.prefiks === prefiks).map(([rijec]) => rijec),
    jeIgriva: (rijec, potrosene, vrste) => {
      const podaci = rijeci[rijec];
      return Boolean(
        podaci &&
        podaci.grupe.every((grupa) => !potrosene.has(grupa)) &&
        (!vrste || podaci.vrste.some((vrsta) => vrste.has(vrsta))),
      );
    },
  });
}

describe('skup sigurnih početnih riječi', () => {
  it('seed sadrži 51 odobrenu riječ bez kruha, sluha i noću', () => {
    expect(POCETNI_SEED_SIGURNIH_RIJECI).toHaveLength(51);
    expect(SKUP_SIGURNIH_RIJECI).toEqual(POCETNI_SEED_SIGURNIH_RIJECI);
    expect(POCETNI_SEED_SIGURNIH_RIJECI).not.toContain('kruh');
    expect(POCETNI_SEED_SIGURNIH_RIJECI).not.toContain('sluh');
    expect(POCETNI_SEED_SIGURNIH_RIJECI).not.toContain('noću');
    expect(POCETNI_SEED_SIGURNIH_RIJECI).toEqual(expect.arrayContaining([
      'velik',
      'lijep',
      'loš',
      'suh',
      'gluh',
      'duhovit',
      'jučer',
      'navečer',
      'prekjučer',
      'naprijed',
      'unaprijed',
      'još',
      'blizu',
    ]));
  });

  it('bira pridjev kada je njegova vrsta dopuštena', () => {
    const rezultat = odaberiSigurnuPocetnuRijec({
      iskoristeneGrupe: new Set(),
      dopusteneVrste: new Set(['imenica', 'pridjev']),
      rng: () => 0,
      grupeZa: (rijec) => [`test:${rijec}`],
      vrsteZa: (rijec) => (rijec === 'velik' ? ['pridjev'] : rijec === 'ikona' || rijec === 'naranča' ? ['imenica'] : []),
      rijeciNa: (prefiks) => ({ ik: ['ikona'], na: ['naranča'] })[prefiks] ?? [],
      jeIgriva: (rijec, potrosene, vrste) => {
        const vrsta: VrstaRijeci | null = rijec === 'velik' ? 'pridjev' : rijec === 'ikona' || rijec === 'naranča' ? 'imenica' : null;
        return Boolean(vrsta && (!vrste || vrste.has(vrsta)) && !potrosene.has(`test:${rijec}`));
      },
    });

    expect(rezultat).toBe('velik');
  });

  it('bira kandidat kojem svaki prvi odgovor ima daljnji nastavak', () => {
    const rezultat = odaberi({
      šećer: { grupe: ['imenica:šećer'], vrste: ['imenica'], prefiks: 'še' },
      erupcija: { grupe: ['imenica:erupcija'], vrste: ['imenica'], prefiks: 'er' },
      jastuk: { grupe: ['imenica:jastuk'], vrste: ['imenica'], prefiks: 'ja' },
      erodirati: { grupe: ['glagol:erodirati'], vrste: ['glagol'], prefiks: 'er' },
      tipka: { grupe: ['imenica:tipka'], vrste: ['imenica'], prefiks: 'ti' },
    });

    expect(rezultat).toBe('šećer');
  });

  it('odbija kandidat ako jedan legalan prvi odgovor nema nastavak', () => {
    const rezultat = odaberi({
      šećer: { grupe: ['imenica:šećer'], vrste: ['imenica'], prefiks: 'še' },
      erupcija: { grupe: ['imenica:erupcija'], vrste: ['imenica'], prefiks: 'er' },
      jastuk: { grupe: ['imenica:jastuk'], vrste: ['imenica'], prefiks: 'ja' },
      erzz: { grupe: ['imenica:erzz'], vrste: ['imenica'], prefiks: 'er' },
    });

    expect(rezultat).toBeNull();
  });

  it('primjenjuje kategorije i ranije potrošene grupe', () => {
    const rijeci: Record<string, TestnaRijec> = {
      šećer: { grupe: ['imenica:šećer'], vrste: ['imenica'], prefiks: 'še' },
      erupcija: { grupe: ['imenica:erupcija'], vrste: ['imenica'], prefiks: 'er' },
      jastuk: { grupe: ['imenica:jastuk'], vrste: ['imenica'], prefiks: 'ja' },
      erodirati: { grupe: ['glagol:erodirati'], vrste: ['glagol'], prefiks: 'er' },
    };

    expect(odaberi(rijeci, new Set(), new Set(['imenica']))).toBe('šećer');
    expect(odaberi(rijeci, new Set(), new Set(['imenica', 'glagol']))).toBeNull();
    expect(odaberi(rijeci, new Set(['imenica:jastuk']), new Set(['imenica']))).toBeNull();
  });

  it('troši sve grupe višekategorijskog odgovora', () => {
    const rezultat = odaberi({
      šećer: { grupe: ['imenica:šećer'], vrste: ['imenica'], prefiks: 'še' },
      erodiranje: { grupe: ['imenica:erodiranje', 'glagol:erodirati'], vrste: ['imenica', 'glagol'], prefiks: 'er' },
      njiva: { grupe: ['glagol:erodirati'], vrste: ['imenica'], prefiks: 'nje' },
    });

    expect(rezultat).toBeNull();
  });

  it('dopušta sigurnu riječ dulju od šest znakova', () => {
    const rezultat = odaberiSigurnuPocetnuRijec({
      iskoristeneGrupe: new Set(),
      rng: () => 0,
      grupeZa: (rijec) => [`imenica:${rijec}`],
      vrsteZa: (rijec) => (['sladoled', 'edamer', 'ersatz'].includes(rijec) ? ['imenica'] : []),
      rijeciNa: (prefiks) => ({ ed: ['edamer'], er: ['ersatz'] })[prefiks] ?? [],
      jeIgriva: (rijec, potrosene) => ['sladoled', 'edamer', 'ersatz'].includes(rijec) && !potrosene.has(`imenica:${rijec}`),
    });

    expect(rezultat).toBe('sladoled');
  });

  it('seed nema završetak „ka”', () => {
    for (const rijec of POCETNI_SEED_SIGURNIH_RIJECI) {
      expect(nijeSistemskoOtvaranjeNaKa(rijec), rijec).toBe(true);
    }
  });
});

describe('PR02 — sistemsko otvaranje bez „ka”', () => {
  it('nijeSistemskoOtvaranjeNaKa: šećer ok, jabuka/baka ne', () => {
    expect(nijeSistemskoOtvaranjeNaKa('šećer')).toBe(true);
    expect(nijeSistemskoOtvaranjeNaKa('jabuka')).toBe(false);
    expect(nijeSistemskoOtvaranjeNaKa('baka')).toBe(false);
    expect(nijeSistemskoOtvaranjeNaKa('BAKA')).toBe(false);
  });

  it('put 1: odobreni skup bira šećer, preskače baka (na „ka”)', () => {
    // 2-ply: šećer → er → erupcija → ja → jastuk; baka je na „ka” pa se preskače.
    const rezultat = odaberiSigurnuPocetnuRijec({
      iskoristeneGrupe: new Set(),
      rng: () => 0,
      kandidati: ['baka', 'šećer'],
      grupeZa: (rijec) => [`imenica:${rijec}`],
      vrsteZa: () => ['imenica'],
      rijeciNa: (prefiks) =>
        ({
          er: ['erupcija'],
          ja: ['jastuk'],
          ka: ['kamen'],
        })[prefiks] ?? [],
      jeIgriva: (rijec, potrosene) =>
        ['baka', 'šećer', 'erupcija', 'jastuk', 'kamen'].includes(rijec)
        && !potrosene.has(`imenica:${rijec}`),
    });
    expect(rezultat).toBe('šećer');
  });

  it('put 2: rezervni imenički preskače „ka” i uzima dopuštenog', () => {
    const rezultat = odaberiRezervnuPocetnuRijec({
      kandidati: ['baka', 'med', 'luka'],
      iskoristeneGrupe: new Set(),
      rng: () => 0,
      jeIgriva: (rijec) => ['baka', 'med', 'luka'].includes(rijec),
      imaSlobodanNastavak: (rijec) => rijec === 'med' || rijec === 'baka' || rijec === 'luka',
    });
    expect(rezultat).toBe('med');
  });

  it('put 3: samo riječi na „ka” → null (RS-27 ulaz)', () => {
    const rezultat = odaberiRezervnuPocetnuRijec({
      kandidati: ['baka', 'luka', 'ruka'],
      iskoristeneGrupe: new Set(),
      rng: () => 0,
      jeIgriva: () => true,
      imaSlobodanNastavak: () => true,
    });
    expect(rezultat).toBeNull();
  });
});

function mulberry32(sjeme: number): () => number {
  let stanje = sjeme >>> 0;
  return () => {
    stanje = (stanje + 0x6d2b79f5) >>> 0;
    let t = stanje;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function uvijekProlazi(kandidati: readonly string[], rng: () => number): string | null {
  return odaberiSigurnuPocetnuRijec({
    iskoristeneGrupe: new Set(),
    kandidati,
    rng,
    grupeZa: () => [],
    vrsteZa: () => ['imenica'],
    rijeciNa: () => ['nastavak'],
    jeIgriva: () => true,
  });
}

function brojPoNastavku(kandidati: readonly string[]): Map<string, number> {
  const broj = new Map<string, number>();
  for (const rijec of kandidati) {
    const nastavak = zadnjaDva(rijec);
    broj.set(nastavak, (broj.get(nastavak) ?? 0) + 1);
  }
  return broj;
}

describe('ravnomjeran odabir po nastavku', () => {
  const TOLERANCIJA = 0.015;
  const PONAVLJANJA = 10_000;

  it('svaki nastavak seeda ima udio unutar ±1,5 postotnog boda', () => {
    const poNastavku = brojPoNastavku(POCETNI_SEED_SIGURNIH_RIJECI);
    const ocekivano = 1 / poNastavku.size;
    const pogodci = new Map<string, number>();
    const rng = mulberry32(252);
    for (let i = 0; i < PONAVLJANJA; i += 1) {
      const rijec = uvijekProlazi(POCETNI_SEED_SIGURNIH_RIJECI, rng);
      expect(rijec).not.toBeNull();
      const nastavak = zadnjaDva(rijec!);
      pogodci.set(nastavak, (pogodci.get(nastavak) ?? 0) + 1);
    }
    for (const nastavak of poNastavku.keys()) {
      const udio = (pogodci.get(nastavak) ?? 0) / PONAVLJANJA;
      expect(Math.abs(udio - ocekivano), nastavak).toBeLessThanOrEqual(TOLERANCIJA);
    }
  });

  it('mrtav nastavak ne nagiba susjedni, a živi ostaju jednaki', () => {
    const kandidati = ['jezik', 'učenik', 'med', 'led', 'zid'];
    const pogodci = new Map<string, number>();
    const rng = mulberry32(253);
    for (let i = 0; i < PONAVLJANJA; i += 1) {
      const rijec = odaberiSigurnuPocetnuRijec({
        iskoristeneGrupe: new Set(),
        kandidati,
        rng,
        grupeZa: () => [],
        vrsteZa: () => ['imenica'],
        rijeciNa: () => ['nastavak'],
        jeIgriva: (rijec) => rijec !== 'zid',
      });
      expect(rijec).not.toBeNull();
      expect(rijec).not.toBe('zid');
      const nastavak = zadnjaDva(rijec!);
      pogodci.set(nastavak, (pogodci.get(nastavak) ?? 0) + 1);
    }
    expect(pogodci.get('id') ?? 0).toBe(0);
    for (const nastavak of ['ik', 'ed']) {
      const udio = (pogodci.get(nastavak) ?? 0) / PONAVLJANJA;
      expect(Math.abs(udio - 0.5), nastavak).toBeLessThanOrEqual(TOLERANCIJA);
    }
  });

  it('unutar nastavka su riječi podjednako zastupljene', () => {
    const ik = ['jezik', 'učenik', 'radnik', 'dnevnik', 'putnik', 'velik'];
    const pogodci = new Map<string, number>();
    const rng = mulberry32(254);
    for (let i = 0; i < PONAVLJANJA; i += 1) {
      const rijec = uvijekProlazi(ik, rng);
      expect(rijec).not.toBeNull();
      pogodci.set(rijec!, (pogodci.get(rijec!) ?? 0) + 1);
    }
    for (const rijec of ik) {
      const udio = (pogodci.get(rijec) ?? 0) / PONAVLJANJA;
      expect(Math.abs(udio - 1 / ik.length), rijec).toBeLessThanOrEqual(TOLERANCIJA);
    }
  });

  it('prazna lista i lista bez prolaznih riječi vraćaju null', () => {
    expect(uvijekProlazi([], () => 0)).toBeNull();
    expect(odaberiSigurnuPocetnuRijec({
      iskoristeneGrupe: new Set(),
      kandidati: ['jezik', 'med'],
      rng: () => 0,
      grupeZa: () => [],
      vrsteZa: () => ['imenica'],
      rijeciNa: () => [],
      jeIgriva: () => true,
    })).toBeNull();
    expect(odaberiRezervnuPocetnuRijec({
      kandidati: [],
      iskoristeneGrupe: new Set(),
      rng: () => 0,
      jeIgriva: () => true,
      imaSlobodanNastavak: () => true,
    })).toBeNull();
    expect(odaberiRezervnuPocetnuRijec({
      kandidati: ['med', 'led'],
      iskoristeneGrupe: new Set(),
      rng: () => 0,
      jeIgriva: () => false,
      imaSlobodanNastavak: () => true,
    })).toBeNull();
  });
});
