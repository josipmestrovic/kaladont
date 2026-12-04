import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { and, eq, gt, inArray, lt, lte } from 'drizzle-orm';
import { ZADANI_AVATAR_CONFIG } from 'zajednicko';
import { baza } from '../baza/klijent.js';
import { igraci, sesije } from '../baza/shema.js';
import { objaviOpozivSesije } from './sesija-opozivi.js';

export const TRAJANJE_SESIJE_MS = 30 * 24 * 60 * 60 * 1000;

const OBLICI_SESIJSKIH_TOKENA = /^(sesija|gost)\.[A-Za-z0-9_-]{32,43}$/;

type Tx = Parameters<Parameters<typeof baza.transaction>[0]>[0];
type Izvrsitelj = Pick<Tx, 'select' | 'insert' | 'delete'>;

export interface IzdanaSesija {
  token: string;
  sesijaId: string;
  istek: Date;
}

export function jeSesijskiToken(token: string): boolean {
  return OBLICI_SESIJSKIH_TOKENA.test(token);
}

export function jeGostSesijskiToken(token: string): boolean {
  return /^gost\.[A-Za-z0-9_-]{32,43}$/.test(token);
}

function hashirajToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function podudaraSeHashSesijskogTokena(token: string, ocekivaniHash: string): boolean {
  if (!jeSesijskiToken(token) || !/^[a-f0-9]{64}$/.test(ocekivaniHash)) return false;
  return timingSafeEqual(Buffer.from(hashirajToken(token), 'hex'), Buffer.from(ocekivaniHash, 'hex'));
}

async function izdajSesijuSvrhe(
  igracId: string,
  svrha: 'sesija' | 'gost',
  izvrsitelj: Izvrsitelj = baza,
  opcije?: { opozoviSesijuId?: string; googleReauthAt?: Date | null },
): Promise<IzdanaSesija> {
  // ADR-017: bot identitet nikad ne dobiva sesiju, neovisno o putu (prijava, reset, preuzimanje).
  const [igrac] = await izvrsitelj
    .select({ upravljac: igraci.upravljac })
    .from(igraci)
    .where(eq(igraci.id, igracId))
    .limit(1);
  if (!igrac || igrac.upravljac === 'bot') throw new Error('Ovom identitetu nije moguće izdati sesiju.');
  const token = `${svrha}.${randomBytes(32).toString('base64url')}`;
  const istek = new Date(Date.now() + TRAJANJE_SESIJE_MS);

  // Samo sesije ovog igrača — globalni cleanup u TX-u bi trkao s opozivom bindinga.
  if (opcije?.opozoviSesijuId) {
    const opozvana = await izvrsitelj
      .delete(sesije)
      .where(and(eq(sesije.id, opcije.opozoviSesijuId), eq(sesije.igracId, igracId)))
      .returning({ id: sesije.id });
    if (opozvana.length !== 1) {
      throw new Error('Očekivana inicijalna sesija više nije valjana.');
    }
  }
  await izvrsitelj
    .delete(sesije)
    .where(and(eq(sesije.igracId, igracId), lt(sesije.istek, new Date())));
  const [nova] = await izvrsitelj
    .insert(sesije)
    .values({
      igracId,
      tokenHash: hashirajToken(token),
      istek,
      googleReauthAt: opcije?.googleReauthAt ?? null,
    })
    .returning({ id: sesije.id });

  if (!nova) throw new Error('Stvaranje sesije nije uspjelo');
  return { token, sesijaId: nova.id, istek };
}

export async function dohvatiSesiju(token: string) {
  if (!jeSesijskiToken(token)) return null;

  const [sesija] = await baza
    .select()
    .from(sesije)
    .where(and(eq(sesije.tokenHash, hashirajToken(token)), gt(sesije.istek, new Date())))
    .limit(1);
  return sesija ?? null;
}

export async function opozoviSesiju(sesijaId: string): Promise<boolean> {
  const [opozvana] = await baza.delete(sesije).where(eq(sesije.id, sesijaId)).returning({ id: sesije.id });
  if (!opozvana) return false;
  objaviOpozivSesije(sesijaId);
  return true;
}

export async function izdajSesiju(
  igracId: string,
  opcije?: { tx?: Tx; opozoviSesijuId?: string; googleReauthAt?: Date | null },
): Promise<IzdanaSesija> {
  return izdajSesijuSvrhe(igracId, 'sesija', opcije?.tx ?? baza, {
    opozoviSesijuId: opcije?.opozoviSesijuId,
    googleReauthAt: opcije?.googleReauthAt,
  });
}

export async function stvoriGostSesiju(): Promise<{ igracId: string; token: string; sesijaId: string }> {
  const token = `gost.${randomBytes(32).toString('base64url')}`;
  return stvoriGostSesijuZaToken(token);
}

export async function stvoriGostSesijuZaToken(token: string): Promise<{ igracId: string; token: string; sesijaId: string }> {
  if (!/^gost\.[A-Za-z0-9_-]{32,43}$/.test(token)) throw new Error('Nevaljan gostujući token');
  const [igrac] = await baza
    .insert(igraci)
    .values({
      vrsta: 'gost',
      nadimak: 'Gost',
      avatarId: 0,
      avatarConfig: ZADANI_AVATAR_CONFIG,
      avatarRevision: 1,
    })
    .returning({ id: igraci.id });
  if (!igrac) throw new Error('Stvaranje gosta nije uspjelo');
  const istek = new Date(Date.now() + TRAJANJE_SESIJE_MS);
  const [sesija] = await baza.insert(sesije).values({ igracId: igrac.id, tokenHash: hashirajToken(token), istek }).returning({ id: sesije.id });
  if (!sesija) throw new Error('Stvaranje gostujuće sesije nije uspjelo');
  return { igracId: igrac.id, token, sesijaId: sesija.id };
}

export async function ocistiIstekleSesije(limit = 500): Promise<number> {
  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error('Limit čišćenja sesija mora biti pozitivan cijeli broj.');
  }

  return baza.transaction(async (tx) => {
    const istekle = await tx
      .select({ id: sesije.id })
      .from(sesije)
      .where(lte(sesije.istek, new Date()))
      .orderBy(sesije.istek, sesije.id)
      .for('update', { skipLocked: true })
      .limit(limit);
    if (istekle.length === 0) return 0;

    const obrisane = await tx
      .delete(sesije)
      .where(inArray(sesije.id, istekle.map((sesija) => sesija.id)))
      .returning({ id: sesije.id });
    return obrisane.length;
  });
}
