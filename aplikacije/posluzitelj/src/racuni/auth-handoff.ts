import { and, eq, gt, isNull } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { autentikacijskiHandoff } from '../baza/shema.js';
import {
  TTL_HANDOFF_MS,
  type AuthIshodTip,
  type AuthReferencaVrsta,
} from './auth-ishodi.js';
import { generirajOpaqueToken, hashirajOpaqueToken, PREFIKS_HANDOFF } from './opaque-tokeni.js';

type Tx = Parameters<Parameters<typeof baza.transaction>[0]>[0];
type Izvrsitelj = Pick<Tx, 'insert' | 'update'>;

export interface UlazNovogHandoffa {
  preglednikToken: string;
  tipIshoda: AuthIshodTip;
  referencaVrsta: AuthReferencaVrsta;
  referencaId: string;
  sesijaId?: string | null;
}

export async function stvoriAuthHandoff(ulaz: UlazNovogHandoffa, izvrsitelj: Izvrsitelj = baza) {
  const token = generirajOpaqueToken(PREFIKS_HANDOFF);
  const sada = new Date();
  const [red] = await izvrsitelj
    .insert(autentikacijskiHandoff)
    .values({
      tokenHash: hashirajOpaqueToken(token),
      preglednikHash: hashirajOpaqueToken(ulaz.preglednikToken),
      tipIshoda: ulaz.tipIshoda,
      referencaVrsta: ulaz.referencaVrsta,
      referencaId: ulaz.referencaId,
      sesijaId: ulaz.sesijaId ?? null,
      stvoren: sada,
      istice: new Date(sada.getTime() + TTL_HANDOFF_MS),
    })
    .returning();
  return { red, token };
}

export async function potrosiAuthHandoff(opcije: {
  token: string;
  preglednikToken: string;
  tipIshoda?: AuthIshodTip;
  izvrsitelj?: Izvrsitelj;
}) {
  const izvrsitelj = opcije.izvrsitelj ?? baza;
  const uvjeti = [
    eq(autentikacijskiHandoff.tokenHash, hashirajOpaqueToken(opcije.token)),
    eq(autentikacijskiHandoff.preglednikHash, hashirajOpaqueToken(opcije.preglednikToken)),
    gt(autentikacijskiHandoff.istice, new Date()),
    isNull(autentikacijskiHandoff.potrosenoAt),
  ];
  if (opcije.tipIshoda) uvjeti.push(eq(autentikacijskiHandoff.tipIshoda, opcije.tipIshoda));

  const [red] = await izvrsitelj
    .update(autentikacijskiHandoff)
    .set({ potrosenoAt: new Date() })
    .where(and(...uvjeti))
    .returning();
  return red ?? null;
}
