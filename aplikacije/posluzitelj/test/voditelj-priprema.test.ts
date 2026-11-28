/**
 * Deterministički regresijski testovi: DB greška tehnickog prekida + prekid tijekom CAS-a.
 * Bez pravog DB kašnjenja — injektirani CAS / tehnicki / retry raspored.
 */
import { describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { definicijaIzazova } from 'zajednicko';
import { stvoriVoditeljIzazova } from '../src/izazovi/voditelj.js';
import { napraviSnapshot, type RedakPokusajaIzazova } from '../src/izazovi/pohrana.js';

function fakeRedak(ulaz: {
  id: string;
  igracId: string;
  status?: RedakPokusajaIzazova['status'];
  partijaId?: string | null;
}): RedakPokusajaIzazova {
  const definicija = definicijaIzazova('IZ-L1-DV-01');
  return {
    id: ulaz.id,
    igracId: ulaz.igracId,
    challengeId: definicija.id,
    requestId: randomUUID(),
    definitionVersion: 1,
    botProfileVersion: 1,
    dictionaryVersion: null,
    snapshot: napraviSnapshot(definicija),
    status: ulaz.status ?? 'rezerviran',
    partijaId: ulaz.partijaId ?? null,
    reason: null,
    gameWon: null,
    metrics: {},
    settlementState: 'nije_potrebno',
    accountTypeAtStart: 'gost',
    seed: 'test',
    startedAt: new Date(),
    terminalAt: null,
    resultsVisibleAt: null,
  } as RedakPokusajaIzazova;
}

describe('Voditelj — oporavak prekinute Client Ready pripreme', () => {
  it('prekiniPripremu: privremena DB greška → retry u procesu, zatim uspjeh', async () => {
    const attemptId = randomUUID();
    const zakazani: Array<{ fn: () => void; ms: number }> = [];
    let pozivi = 0;
    const oznaciTehnicki = vi.fn(async () => {
      pozivi += 1;
      if (pozivi === 1) throw new Error('connection reset');
      return fakeRedak({ id: attemptId, igracId: 'x', status: 'tehnicki_prekinuto' });
    });

    const voditelj = stvoriVoditeljIzazova({
      zapocniPartiju: async () => ({ ishod: 'pokrenuta', partijaId: randomUUID() }),
      ponistiPartiju: () => undefined,
      otkljucajClientReady: () => undefined,
      jePartijaAktivna: () => true,
      dohvatiIgracaZaStol: () => null,
      oznaciTehnickiPrekinutoFn: oznaciTehnicki,
      zakaziRetry: (fn, ms) => {
        zakazani.push({ fn, ms });
        return { otkazi: () => undefined };
      },
    });

    await voditelj.prekiniPripremu('partija-1', attemptId);
    expect(pozivi).toBe(1);
    expect(zakazani).toHaveLength(1);

    zakazani[0]!.fn();
    await Promise.resolve();
    await Promise.resolve();
    expect(pozivi).toBe(2);
    expect(oznaciTehnicki).toHaveBeenCalledTimes(2);
  });

  it('prekid tijekom dohvatiPokusaj nakon CAS-a: nema sesije ni unlocka', async () => {
    const igracId = randomUUID();
    const attemptId = randomUUID();
    const partijaId = randomUUID();
    let aktivna = true;
    let statusPokusaja: RedakPokusajaIzazova['status'] = 'rezerviran';
    let dohvatPoziva = 0;
    let resolveDohvat!: (v: RedakPokusajaIzazova) => void;
    const dohvatBarrier = new Promise<RedakPokusajaIzazova>((resolve) => {
      resolveDohvat = resolve;
    });
    let unlockPozvan = false;

    const voditelj = stvoriVoditeljIzazova({
      zapocniPartiju: async () => ({ ishod: 'pokrenuta', partijaId }),
      ponistiPartiju: () => {
        aktivna = false;
      },
      otkljucajClientReady: () => {
        unlockPozvan = true;
      },
      jePartijaAktivna: () => aktivna,
      dohvatiIgracaZaStol: () => ({
        igracId,
        vrsta: 'gost',
        nadimak: 'Test',
        avatarId: 0,
        avatarConfig: null,
        avatarRevision: 0,
      }),
      dohvatiPokusajPoIdFn: async () => {
        dohvatPoziva += 1;
        // Prvi poziv (prije CAS-a) odmah; drugi (nakon CAS-a) visi dok ne abortamo.
        if (dohvatPoziva === 1) {
          return fakeRedak({ id: attemptId, igracId, status: statusPokusaja, partijaId: null });
        }
        return dohvatBarrier;
      },
      oznaciPokusajUTijekuFn: async () => {
        statusPokusaja = 'u_tijeku';
        return fakeRedak({ id: attemptId, igracId, status: 'u_tijeku', partijaId });
      },
      oznaciTehnickiPrekinutoFn: async (id) => {
        statusPokusaja = 'tehnicki_prekinuto';
        return fakeRedak({ id, igracId, status: 'tehnicki_prekinuto' });
      },
      zakaziRetry: () => ({ otkazi: () => undefined }),
    });

    const pokreniP = voditelj.pokreniPartiju({
      attemptId,
      igracId,
      challengeId: 'IZ-L1-DV-01',
    });

    await vi.waitFor(() => expect(dohvatPoziva).toBeGreaterThanOrEqual(2));
    await voditelj.prekiniPripremu(partijaId, attemptId);
    aktivna = false;

    resolveDohvat(fakeRedak({
      id: attemptId,
      igracId,
      status: 'u_tijeku',
      partijaId,
    }));

    const ishod = await pokreniP;
    expect(ishod.ok).toBe(false);
    if (!ishod.ok) expect(ishod.razlog).toBe('partija_ponistena');
    expect(voditelj.sesijaZaPartiju(partijaId)).toBeUndefined();
    expect(unlockPozvan).toBe(false);
  });

  it('prekid tijekom sporog CAS-a: nema sesije, ok=false, tehnicki upisan', async () => {
    const igracId = randomUUID();
    const attemptId = randomUUID();
    const partijaId = randomUUID();
    let aktivna = true;
    let statusPokusaja: RedakPokusajaIzazova['status'] = 'rezerviran';
    let resolveCas!: (v: RedakPokusajaIzazova) => void;
    const casBarrier = new Promise<RedakPokusajaIzazova>((resolve) => {
      resolveCas = resolve;
    });
    const tehnickiPozivi: string[] = [];
    let unlockPozvan = false;

    const voditelj = stvoriVoditeljIzazova({
      zapocniPartiju: async () => ({ ishod: 'pokrenuta', partijaId }),
      ponistiPartiju: () => {
        aktivna = false;
      },
      otkljucajClientReady: () => {
        unlockPozvan = true;
      },
      jePartijaAktivna: () => aktivna,
      dohvatiIgracaZaStol: () => ({
        igracId,
        vrsta: 'gost',
        nadimak: 'Test',
        avatarId: 0,
        avatarConfig: null,
        avatarRevision: 0,
      }),
      dohvatiPokusajPoIdFn: async () => fakeRedak({
        id: attemptId,
        igracId,
        status: statusPokusaja,
        partijaId: statusPokusaja === 'u_tijeku' ? partijaId : null,
      }),
      oznaciPokusajUTijekuFn: async () => casBarrier,
      oznaciTehnickiPrekinutoFn: async (id) => {
        statusPokusaja = 'tehnicki_prekinuto';
        tehnickiPozivi.push(id);
        return fakeRedak({ id, igracId, status: 'tehnicki_prekinuto' });
      },
      zakaziRetry: () => ({ otkazi: () => undefined }),
    });

    const pokreniP = voditelj.pokreniPartiju({
      attemptId,
      igracId,
      challengeId: 'IZ-L1-DV-01',
    });

    // Simuliraj napuštanje / timeout dok CAS još visi.
    await voditelj.prekiniPripremu(partijaId, attemptId);
    aktivna = false;

    resolveCas(fakeRedak({
      id: attemptId,
      igracId,
      status: 'u_tijeku',
      partijaId,
    }));

    const ishod = await pokreniP;
    expect(ishod.ok).toBe(false);
    if (!ishod.ok) expect(ishod.razlog).toBe('partija_ponistena');
    expect(voditelj.sesijaZaPartiju(partijaId)).toBeUndefined();
    expect(unlockPozvan).toBe(false);
    expect(tehnickiPozivi).toContain(attemptId);

    // Isti attempt nakon tehničkog upisa: DB status blokira (set se čisti nakon sigurnog upisa).
    const ponovo = await voditelj.pokreniPartiju({
      attemptId,
      igracId,
      challengeId: 'IZ-L1-DV-01',
    });
    expect(ponovo.ok).toBe(false);
    if (!ponovo.ok) {
      expect(['priprema_prekinuta', 'status_tehnicki_prekinuto']).toContain(ponovo.razlog);
    }
  });

  it('novi attempt nakon tehnickog prekida može uspjeti u istom procesu', async () => {
    const igracId = randomUUID();
    const stariAttempt = randomUUID();
    const noviAttempt = randomUUID();
    const partijaId = randomUUID();
    const statusPoAttempt = new Map<string, RedakPokusajaIzazova['status']>();
    const partijaPoAttempt = new Map<string, string | null>();

    const voditelj = stvoriVoditeljIzazova({
      zapocniPartiju: async () => ({ ishod: 'pokrenuta', partijaId }),
      ponistiPartiju: () => undefined,
      otkljucajClientReady: () => undefined,
      jePartijaAktivna: () => true,
      dohvatiIgracaZaStol: () => ({
        igracId,
        vrsta: 'gost',
        nadimak: 'Test',
        avatarId: 0,
        avatarConfig: null,
        avatarRevision: 0,
      }),
      dohvatiPokusajPoIdFn: async (id) => fakeRedak({
        id,
        igracId,
        status: statusPoAttempt.get(id) ?? 'rezerviran',
        partijaId: partijaPoAttempt.get(id) ?? null,
      }),
      oznaciPokusajUTijekuFn: async (id, pid) => {
        statusPoAttempt.set(id, 'u_tijeku');
        partijaPoAttempt.set(id, pid);
        return fakeRedak({
          id,
          igracId,
          status: 'u_tijeku',
          partijaId: pid,
        });
      },
      oznaciTehnickiPrekinutoFn: async (id) => {
        statusPoAttempt.set(id, 'tehnicki_prekinuto');
        partijaPoAttempt.set(id, null);
        return fakeRedak({
          id,
          igracId,
          status: 'tehnicki_prekinuto',
        });
      },
      zakaziRetry: () => ({ otkazi: () => undefined }),
    });

    await voditelj.prekiniPripremu('stara-partija', stariAttempt);
    const ishod = await voditelj.pokreniPartiju({
      attemptId: noviAttempt,
      igracId,
      challengeId: 'IZ-L1-DV-01',
    });
    expect(ishod.ok).toBe(true);
    if (ishod.ok) {
      expect(ishod.partijaId).toBe(partijaId);
      expect(voditelj.sesijaZaPartiju(partijaId)?.attemptId).toBe(noviAttempt);
    }
  });

  it('nakon await dohvatiPokusaj: status nije u_tijeku → nema sesije', async () => {
    const igracId = randomUUID();
    const attemptId = randomUUID();
    const partijaId = randomUUID();
    let statusPokusaja: RedakPokusajaIzazova['status'] = 'rezerviran';

    const voditelj = stvoriVoditeljIzazova({
      zapocniPartiju: async () => ({ ishod: 'pokrenuta', partijaId }),
      ponistiPartiju: () => undefined,
      otkljucajClientReady: () => undefined,
      jePartijaAktivna: () => true,
      dohvatiIgracaZaStol: () => ({
        igracId,
        vrsta: 'gost',
        nadimak: 'Test',
        avatarId: 0,
        avatarConfig: null,
        avatarRevision: 0,
      }),
      dohvatiPokusajPoIdFn: async () => fakeRedak({
        id: attemptId,
        igracId,
        status: statusPokusaja,
        partijaId: statusPokusaja === 'u_tijeku' ? partijaId : null,
      }),
      oznaciPokusajUTijekuFn: async () => {
        // CAS „uspješan”, ali paralelni tehnicki upis već terminalizira red.
        statusPokusaja = 'tehnicki_prekinuto';
        return fakeRedak({ id: attemptId, igracId, status: 'u_tijeku', partijaId });
      },
      oznaciTehnickiPrekinutoFn: async (id) => fakeRedak({
        id,
        igracId,
        status: 'tehnicki_prekinuto',
      }),
      zakaziRetry: () => ({ otkazi: () => undefined }),
    });

    const ishod = await voditelj.pokreniPartiju({
      attemptId,
      igracId,
      challengeId: 'IZ-L1-DV-01',
    });
    expect(ishod.ok).toBe(false);
    expect(voditelj.sesijaZaPartiju(partijaId)).toBeUndefined();
  });

  it('zaustavi otkazuje zakazane DB retryje tehnickog prekida', async () => {
    const attemptId = randomUUID();
    const zakazani: Array<{ fn: () => void; otkazan: boolean }> = [];
    let pozivi = 0;
    const voditelj = stvoriVoditeljIzazova({
      zapocniPartiju: async () => ({ ishod: 'pokrenuta', partijaId: randomUUID() }),
      ponistiPartiju: () => undefined,
      otkljucajClientReady: () => undefined,
      jePartijaAktivna: () => true,
      dohvatiIgracaZaStol: () => null,
      oznaciTehnickiPrekinutoFn: async () => {
        pozivi += 1;
        if (pozivi === 1) throw new Error('db down');
        return fakeRedak({ id: attemptId, igracId: 'x', status: 'tehnicki_prekinuto' });
      },
      zakaziRetry: (fn) => {
        const stavka = { fn, otkazan: false };
        zakazani.push(stavka);
        return {
          otkazi: () => {
            stavka.otkazan = true;
          },
        };
      },
    });

    await voditelj.prekiniPripremu('p-stop', attemptId);
    expect(zakazani).toHaveLength(1);
    expect(pozivi).toBe(1);
    voditelj.zaustavi();
    expect(zakazani[0]!.otkazan).toBe(true);
    // clearTimeout (otkazi) sprječava zakazani callback; ručni poziv nije produkcijski put.
    expect(pozivi).toBe(1);
  });
});
