import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { baza } from '../src/baza/klijent.js';
import { autentikacijskiHandoff } from '../src/baza/shema.js';
import {
  generirajOpaqueToken,
  hashirajOpaqueToken,
  PREFIKS_HANDOFF,
  PREFIKS_PREGLEDNIK,
} from '../src/racuni/opaque-tokeni.js';

const CI = process.env.CI === 'true' || process.env.GITHUB_ACTIONS === 'true';
const stvoreniIdovi: string[] = [];

describe('migracija 0082 Google link i reauth', () => {
  let dostupno = false;

  beforeAll(async () => {
    try {
      await baza.execute(sql`
        select google_reauth_at
        from sesije
        limit 0
      `);
      await baza.execute(sql`
        select email_limit_hash
        from registracije_na_cekanju
        limit 0
      `);
      await baza.execute(sql`
        select google_provider_subject, google_email, google_email_potvrdjen, google_auth_time_at
        from autentikacijski_handoff
        limit 0
      `);
      dostupno = true;
    } catch (greska) {
      if (CI) {
        throw new Error(`0082 migracija je obvezna u CI: ${String(greska)}`);
      }
    }
  });

  afterAll(async () => {
    for (const id of stvoreniIdovi) {
      await baza.delete(autentikacijskiHandoff).where(eq(autentikacijskiHandoff.id, id));
    }
  });

  it('odbija djelomičan Google linking proof', async ({ skip }) => {
    if (!dostupno) skip();
    await expect(
      baza.insert(autentikacijskiHandoff).values({
        tokenHash: hashirajOpaqueToken(generirajOpaqueToken(PREFIKS_HANDOFF)),
        preglednikHash: hashirajOpaqueToken(generirajOpaqueToken(PREFIKS_PREGLEDNIK)),
        tipIshoda: 'potrebno_povezivanje',
        referencaVrsta: 'igrac',
        referencaId: randomUUID(),
        istice: new Date(Date.now() + 5 * 60_000),
        googleProviderSubject: 'djelomicni-proof',
      }),
    ).rejects.toThrow();
  });

  it('dopušta potpuni linking proof samo uz tip potrebno_povezivanje', async ({ skip }) => {
    if (!dostupno) skip();
    const [red] = await baza
      .insert(autentikacijskiHandoff)
      .values({
        tokenHash: hashirajOpaqueToken(generirajOpaqueToken(PREFIKS_HANDOFF)),
        preglednikHash: hashirajOpaqueToken(generirajOpaqueToken(PREFIKS_PREGLEDNIK)),
        tipIshoda: 'potrebno_povezivanje',
        referencaVrsta: 'igrac',
        referencaId: randomUUID(),
        istice: new Date(Date.now() + 5 * 60_000),
        googleProviderSubject: `sub-${randomUUID()}`,
        googleEmail: 'igrac@example.com',
        googleEmailPotvrdjen: true,
        googleAuthTimeAt: new Date(),
      })
      .returning({ id: autentikacijskiHandoff.id });
    expect(red).toBeTruthy();
    if (red) stvoreniIdovi.push(red.id);
  });

  it('odbija potpuni linking proof uz drugi tip ishoda', async ({ skip }) => {
    if (!dostupno) skip();
    await expect(
      baza.insert(autentikacijskiHandoff).values({
        tokenHash: hashirajOpaqueToken(generirajOpaqueToken(PREFIKS_HANDOFF)),
        preglednikHash: hashirajOpaqueToken(generirajOpaqueToken(PREFIKS_PREGLEDNIK)),
        tipIshoda: 'prijavljen',
        referencaVrsta: 'igrac',
        referencaId: randomUUID(),
        istice: new Date(Date.now() + 5 * 60_000),
        googleProviderSubject: `sub-${randomUUID()}`,
        googleEmail: 'igrac@example.com',
        googleEmailPotvrdjen: true,
        googleAuthTimeAt: new Date(),
      }),
    ).rejects.toThrow();
  });
});
