import { and, eq, gt, isNull } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { autentikacijskiHandoff } from '../baza/shema.js';
import {
  TTL_HANDOFF_MS,
  type AuthIshodTip,
  type AuthReferencaVrsta,
  type InicijalnaSesijaVrsta,
} from './auth-ishodi.js';
import { razrijesiInicijalnuSesiju } from './inicijalna-sesija.js';
import { generirajOpaqueToken, hashirajOpaqueToken, PREFIKS_HANDOFF } from './opaque-tokeni.js';
import { SCRUB_GOOGLE_LINK_PROOFA } from './auth-scrub.js';

type Tx = Parameters<Parameters<typeof baza.transaction>[0]>[0];
type Izvrsitelj = Pick<Tx, 'insert' | 'select' | 'update'>;

export interface UlazNovogHandoffa {
  preglednikToken: string;
  tipIshoda: AuthIshodTip;
  referencaVrsta: AuthReferencaVrsta;
  referencaId: string;
  /** Živa FK sesija (opcionalno); briše se SET NULL bez gubitka snimka. */
  sesijaId?: string | null;
  /**
   * Ako je zadano, handoff zahtijeva valjanu inicijalnu sesiju pri finishu.
   * Ako je izostavljeno, tok je bez inicijalne sesije (`nije_trazeno`).
   */
  inicijalnaSesija?: {
    vrsta: InicijalnaSesijaVrsta;
    sesijaId: string;
    igracId: string;
  } | null;
  googleLink?: {
    providerSubject: string;
    email: string;
    authTimeAt: Date;
  } | null;
}

export async function stvoriAuthHandoff(
  ulaz: UlazNovogHandoffa,
  izvrsitelj: Izvrsitelj = baza,
  sada = new Date(),
) {
  const token = generirajOpaqueToken(PREFIKS_HANDOFF);
  const binding = ulaz.inicijalnaSesija ?? null;
  const googleLink = ulaz.googleLink ?? null;
  const [red] = await izvrsitelj
    .insert(autentikacijskiHandoff)
    .values({
      tokenHash: hashirajOpaqueToken(token),
      preglednikHash: hashirajOpaqueToken(ulaz.preglednikToken),
      tipIshoda: ulaz.tipIshoda,
      referencaVrsta: ulaz.referencaVrsta,
      referencaId: ulaz.referencaId,
      sesijaId: ulaz.sesijaId ?? binding?.sesijaId ?? null,
      inicijalnaSesijaVrsta: binding?.vrsta ?? null,
      inicijalnaSesijaId: binding?.sesijaId ?? null,
      inicijalniIgracId: binding?.igracId ?? null,
      googleProviderSubject: googleLink?.providerSubject ?? null,
      googleEmail: googleLink?.email ?? null,
      googleEmailPotvrdjen: googleLink ? true : null,
      googleAuthTimeAt: googleLink?.authTimeAt ?? null,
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
    .set({ potrosenoAt: new Date(), ...SCRUB_GOOGLE_LINK_PROOFA })
    .where(and(...uvjeti))
    .returning();
  return red ?? null;
}

export async function zakljucajAuthHandoffPoTokenu(
  token: string,
  preglednikToken: string,
  tx: Tx,
  sada = new Date(),
) {
  const [red] = await tx
    .select()
    .from(autentikacijskiHandoff)
    .where(
      and(
        eq(autentikacijskiHandoff.tokenHash, hashirajOpaqueToken(token)),
        eq(autentikacijskiHandoff.preglednikHash, hashirajOpaqueToken(preglednikToken)),
        gt(autentikacijskiHandoff.istice, sada),
        isNull(autentikacijskiHandoff.potrosenoAt),
      ),
    )
    .for('update')
    .limit(1);
  return red ?? null;
}

export async function potrosiZakljucaniAuthHandoff(
  id: string,
  tx: Tx,
  sada = new Date(),
) {
  const [red] = await tx
    .update(autentikacijskiHandoff)
    .set({ potrosenoAt: sada, ...SCRUB_GOOGLE_LINK_PROOFA })
    .where(
      and(
        eq(autentikacijskiHandoff.id, id),
        gt(autentikacijskiHandoff.istice, sada),
        isNull(autentikacijskiHandoff.potrosenoAt),
      ),
    )
    .returning();
  return red ?? null;
}

/** Revalidacija snimka: `nije_trazeno` | `valjan` | `nedostaje_ili_opozvano`. */
export async function revalidirajBindingHandoffa(
  red: typeof autentikacijskiHandoff.$inferSelect,
  izvrsitelj: Izvrsitelj = baza,
) {
  return razrijesiInicijalnuSesiju(red, izvrsitelj);
}
