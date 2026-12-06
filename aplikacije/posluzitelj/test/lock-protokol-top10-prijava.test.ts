/**
 * C02 (#242): snimka Top 10 + sortirani `igraci` FOR UPDATE sprječavaju deadlock
 * obračun(B) → Top10(A) naspram prijave A→B.
 *
 * Protokol: zakljucajSnimkuTop10 → FOR UPDATE igrača (sortirano) → eventualno proširenje skupa.
 * Bez snimke na prijavi: Tx obračun drži B, prijava drži A i čeka B, Top10 traži A → 40P01.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq, inArray } from 'drizzle-orm';
import { baza } from '../src/baza/klijent.js';
import { igraci } from '../src/baza/shema.js';
import { zakljucajSnimkuTop10 } from '../src/dostignuca/top10.js';

const PREFIKS = `lock-top10-${Date.now()}`;
const cistaci: Array<() => Promise<void>> = [];

function stvoriKontrolnaVrata() {
  let otvori!: () => void;
  const spremnost = new Promise<void>((resolve) => {
    otvori = resolve;
  });
  return { spremnost, otvori };
}

async function noviIgrac(nadimak: string): Promise<string> {
  const [red] = await baza
    .insert(igraci)
    .values({
      vrsta: 'registriran',
      upravljac: 'covjek',
      nadimak: `${PREFIKS}-${nadimak}-${randomUUID().slice(0, 4)}`,
      email: `${PREFIKS}-${nadimak}-${randomUUID().slice(0, 6)}@example.com`,
      lozinkaHash: 'x',
      emailPotvrdjen: true,
    })
    .returning({ id: igraci.id });
  cistaci.push(async () => {
    await baza.delete(igraci).where(eq(igraci.id, red!.id));
  });
  return red!.id;
}

async function zakljucajIgraceSortirano(
  tx: Parameters<Parameters<typeof baza.transaction>[0]>[0],
  ids: readonly string[],
): Promise<string[]> {
  const sortirani = [...new Set(ids)].sort();
  const redovi = await tx
    .select({ id: igraci.id })
    .from(igraci)
    .where(inArray(igraci.id, sortirani))
    .orderBy(igraci.id)
    .for('update');
  return redovi.map((r) => r.id);
}

function pokupiTekstGreske(greska: unknown): string {
  const dijelovi: string[] = [];
  let trenutni: unknown = greska;
  for (let i = 0; i < 6 && trenutni; i += 1) {
    if (typeof trenutni === 'string') {
      dijelovi.push(trenutni);
      break;
    }
    if (typeof trenutni !== 'object') break;
    const zapis = trenutni as { code?: unknown; message?: unknown; cause?: unknown };
    if (zapis.code != null) dijelovi.push(String(zapis.code));
    if (zapis.message != null) dijelovi.push(String(zapis.message));
    trenutni = zapis.cause;
  }
  return dijelovi.join(' | ');
}

function jeDeadlock(greska: unknown): boolean {
  const tekst = pokupiTekstGreske(greska);
  return /40P01|deadlock detected/i.test(tekst);
}

describe('lock protokol Top 10 ↔ prijava', () => {
  afterAll(async () => {
    for (const cisti of cistaci.reverse()) await cisti();
  });

  it('stari ciklus bez snimke na prijavi završava deadlockom 40P01', async () => {
    const idX = await noviIgrac('X');
    const idY = await noviIgrac('Y');
    const [aId, bId] = [idX, idY].sort();
    expect(aId < bId).toBe(true);

    const obračunDrziB = stvoriKontrolnaVrata();
    const prijavaDrziA = stvoriKontrolnaVrata();

    const ishodi = await Promise.allSettled([
      baza.transaction(async (tx) => {
        await zakljucajSnimkuTop10(tx);
        await zakljucajIgraceSortirano(tx, [bId]);
        obračunDrziB.otvori();
        await prijavaDrziA.spremnost;
        await zakljucajIgraceSortirano(tx, [aId]);
      }),
      (async () => {
        await obračunDrziB.spremnost;
        await baza.transaction(async (tx) => {
          // Namjerno bez snimke — stari obrazac prijave A→B.
          const prvi = await zakljucajIgraceSortirano(tx, [aId]);
          expect(prvi).toEqual([aId]);
          prijavaDrziA.otvori();
          await zakljucajIgraceSortirano(tx, [bId]);
        });
      })(),
    ]);

    const padovi = ishodi.filter((i) => i.status === 'rejected');
    expect(padovi.length).toBeGreaterThanOrEqual(1);
    const razlozi = padovi
      .filter((i): i is PromiseRejectedResult => i.status === 'rejected')
      .map((i) => pokupiTekstGreske(i.reason));
    expect(
      padovi.some((i) => i.status === 'rejected' && jeDeadlock(i.reason)),
      `očekivan 40P01, dobiveno: ${razlozi.join(' || ')}`,
    ).toBe(true);
  });

  it('s snimka lockom na prijavi paralelni obračun i prijava završavaju bez deadlocka', async () => {
    const idX = await noviIgrac('Xs');
    const idY = await noviIgrac('Ys');
    const [aId, bId] = [idX, idY].sort();

    const obračunDrziB = stvoriKontrolnaVrata();
    const prijavaKreceNaSnimku = stvoriKontrolnaVrata();

    const ishodi = await Promise.allSettled([
      baza.transaction(async (tx) => {
        await zakljucajSnimkuTop10(tx);
        await zakljucajIgraceSortirano(tx, [bId]);
        obračunDrziB.otvori();
        await prijavaKreceNaSnimku.spremnost;
        // Kratko vrijeme da prijava blokira na snimci prije Top10 proširenja na A.
        await new Promise((r) => setTimeout(r, 50));
        await zakljucajIgraceSortirano(tx, [aId]);
      }),
      (async () => {
        await obračunDrziB.spremnost;
        await baza.transaction(async (tx) => {
          prijavaKreceNaSnimku.otvori();
          await zakljucajSnimkuTop10(tx);
          await zakljucajIgraceSortirano(tx, [aId, bId]);
        });
      })(),
    ]);

    const padovi = ishodi.filter((i) => i.status === 'rejected');
    expect(
      ishodi.every((i) => i.status === 'fulfilled'),
      padovi
        .filter((i): i is PromiseRejectedResult => i.status === 'rejected')
        .map((i) => pokupiTekstGreske(i.reason))
        .join(' || '),
    ).toBe(true);
  });

  it('paralelno brisanje(B) i prijava A→B pod snimkom završavaju bez deadlocka', async () => {
    const idX = await noviIgrac('Xb');
    const idY = await noviIgrac('Yb');
    const [aId, bId] = [idX, idY].sort();

    const brisanjeDrziB = stvoriKontrolnaVrata();
    const prijavaKreceNaSnimku = stvoriKontrolnaVrata();

    const ishodi = await Promise.allSettled([
      baza.transaction(async (tx) => {
        await zakljucajSnimkuTop10(tx);
        await zakljucajIgraceSortirano(tx, [bId]);
        brisanjeDrziB.otvori();
        await prijavaKreceNaSnimku.spremnost;
        await new Promise((r) => setTimeout(r, 50));
      }),
      (async () => {
        await brisanjeDrziB.spremnost;
        await baza.transaction(async (tx) => {
          prijavaKreceNaSnimku.otvori();
          await zakljucajSnimkuTop10(tx);
          await zakljucajIgraceSortirano(tx, [aId, bId]);
        });
      })(),
    ]);

    expect(ishodi.every((i) => i.status === 'fulfilled')).toBe(true);
  });
});
