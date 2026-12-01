import { and, eq, gt, isNull, lt, or, sql } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { registracijeNaCekanju } from '../baza/shema.js';
import { zakljucajAuthEmail, KLASA_ZAKLJUCAVANJA_AUTH_EMAILA } from './auth-email-lock.js';
import {
  COOLDOWN_PENDING_RESEND_MS,
  MAKS_PENDING_RESEND_BROJ,
  TTL_PENDING_EMAIL_MS,
  type InicijalnaSesijaVrsta,
  type MetodaRegistracijeNaCekanju,
  type StatusRegistracijeNaCekanju,
} from './auth-ishodi.js';
import { revalidirajInicijalnuSesiju } from './inicijalna-sesija.js';
import { generirajOpaqueToken, hashirajOpaqueToken, PREFIKS_PENDING } from './opaque-tokeni.js';

type Tx = Parameters<Parameters<typeof baza.transaction>[0]>[0];
type Izvrsitelj = Pick<Tx, 'execute' | 'insert' | 'select' | 'update'>;

/** @deprecated koristi KLASA_ZAKLJUCAVANJA_AUTH_EMAILA */
export const KLASA_ZAKLJUCAVANJA_PENDING_EMAILA = KLASA_ZAKLJUCAVANJA_AUTH_EMAILA;

/** @deprecated koristi zakljucajAuthEmail */
export async function zakljucajPendingEmail(email: string, tx: Tx): Promise<void> {
  await zakljucajAuthEmail(email, tx);
}

/** Aktivna verificirana pending registracija već postoji u drugom pregledniku. */
export class KonfliktVerificiranogPendinga extends Error {
  readonly kod = 'KONFLIKT_VERIFICIRANOG_PENDINGA' as const;

  constructor(readonly postojeciId: string) {
    super(
      'Za ovaj email već postoji aktivna verificirana registracija na čekanju u drugom pregledniku. Dovrši taj tok ili pričekaj istek.',
    );
    this.name = 'KonfliktVerificiranogPendinga';
  }
}

export class ResendCooldownError extends Error {
  readonly kod = 'RESEND_COOLDOWN' as const;

  constructor(readonly preostaloMs: number) {
    super('Pričekaj prije ponovnog slanja potvrde.');
    this.name = 'ResendCooldownError';
  }
}

/** Briše osjetljive privremene podatke čim red više nije aktivan. */
const OSJETLJIVA_PENDING_POLJA = {
  email: null,
  lozinkaHash: null,
  potvrdaEmailTokenHash: null,
  providerSubject: null,
} as const;

export interface UlazNoveRegistracijeNaCekanju {
  preglednikToken: string;
  metoda: MetodaRegistracijeNaCekanju;
  email?: string | null;
  lozinkaHash?: string | null;
  providerSubject?: string | null;
  inicijalnaSesijaVrsta: InicijalnaSesijaVrsta;
  inicijalnaSesijaId: string;
  inicijalniIgracId: string;
  emailPotvrdjen?: boolean;
}

async function opozoviIScrubajAktivne(
  tx: Izvrsitelj,
  uvjeti: ReturnType<typeof and>,
): Promise<void> {
  await tx
    .update(registracijeNaCekanju)
    .set({ status: 'opozvana', ...OSJETLJIVA_PENDING_POLJA })
    .where(uvjeti);
}

async function stvoriUnutarTx(ulaz: UlazNoveRegistracijeNaCekanju, tx: Tx) {
  const token = generirajOpaqueToken(PREFIKS_PENDING);
  const potvrdaToken =
    ulaz.metoda === 'email' && !ulaz.emailPotvrdjen ? generirajOpaqueToken(PREFIKS_PENDING) : null;
  const sada = new Date();
  const istice = new Date(sada.getTime() + TTL_PENDING_EMAIL_MS);
  const preglednikHash = hashirajOpaqueToken(ulaz.preglednikToken);

  if (ulaz.metoda === 'email' && ulaz.email) {
    await zakljucajAuthEmail(ulaz.email, tx);

    const aktivni = await tx
      .select({
        id: registracijeNaCekanju.id,
        preglednikHash: registracijeNaCekanju.preglednikHash,
        emailPotvrdjen: registracijeNaCekanju.emailPotvrdjen,
      })
      .from(registracijeNaCekanju)
      .where(
        and(
          eq(registracijeNaCekanju.email, ulaz.email),
          eq(registracijeNaCekanju.status, 'aktivna'),
          gt(registracijeNaCekanju.istice, sada),
          isNull(registracijeNaCekanju.potrosenoAt),
        ),
      );

    for (const postojeci of aktivni) {
      if (postojeci.emailPotvrdjen && postojeci.preglednikHash !== preglednikHash) {
        throw new KonfliktVerificiranogPendinga(postojeci.id);
      }
    }

    await opozoviIScrubajAktivne(
      tx,
      and(
        eq(registracijeNaCekanju.email, ulaz.email),
        eq(registracijeNaCekanju.status, 'aktivna'),
        gt(registracijeNaCekanju.istice, sada),
        isNull(registracijeNaCekanju.potrosenoAt),
      ),
    );
  }

  const [red] = await tx
    .insert(registracijeNaCekanju)
    .values({
      tokenHash: hashirajOpaqueToken(token),
      preglednikHash,
      metoda: ulaz.metoda,
      email: ulaz.email ?? null,
      emailPotvrdjen: ulaz.emailPotvrdjen ?? false,
      lozinkaHash: ulaz.lozinkaHash ?? null,
      providerSubject: ulaz.providerSubject ?? null,
      inicijalnaSesijaVrsta: ulaz.inicijalnaSesijaVrsta,
      inicijalnaSesijaId: ulaz.inicijalnaSesijaId,
      inicijalniIgracId: ulaz.inicijalniIgracId,
      status: 'aktivna',
      potvrdaEmailTokenHash: potvrdaToken ? hashirajOpaqueToken(potvrdaToken) : null,
      stvoren: sada,
      istice,
    })
    .returning();

  return { red, token, potvrdaEmailToken: potvrdaToken };
}

export async function stvoriRegistracijuNaCekanju(ulaz: UlazNoveRegistracijeNaCekanju, tx?: Tx) {
  if (tx) return stvoriUnutarTx(ulaz, tx);
  return baza.transaction((novaTx) => stvoriUnutarTx(ulaz, novaTx));
}

export async function dohvatiAktivnuRegistracijuPoTokenu(
  token: string,
  preglednikToken: string,
  izvrsitelj: Izvrsitelj = baza,
) {
  const [red] = await izvrsitelj
    .select()
    .from(registracijeNaCekanju)
    .where(
      and(
        eq(registracijeNaCekanju.tokenHash, hashirajOpaqueToken(token)),
        eq(registracijeNaCekanju.preglednikHash, hashirajOpaqueToken(preglednikToken)),
        eq(registracijeNaCekanju.status, 'aktivna'),
        gt(registracijeNaCekanju.istice, new Date()),
        isNull(registracijeNaCekanju.potrosenoAt),
      ),
    )
    .limit(1);
  return red ?? null;
}

/** Zaključaj aktivni pending red za finish/potvrdu (SELECT FOR UPDATE). */
export async function zakljucajAktivnuRegistracijuPoTokenu(
  token: string,
  preglednikToken: string,
  tx: Tx,
) {
  const [red] = await tx
    .select()
    .from(registracijeNaCekanju)
    .where(
      and(
        eq(registracijeNaCekanju.tokenHash, hashirajOpaqueToken(token)),
        eq(registracijeNaCekanju.preglednikHash, hashirajOpaqueToken(preglednikToken)),
        eq(registracijeNaCekanju.status, 'aktivna'),
        gt(registracijeNaCekanju.istice, new Date()),
        isNull(registracijeNaCekanju.potrosenoAt),
      ),
    )
    .for('update')
    .limit(1);
  return red ?? null;
}

/**
 * Atomski resend uz cooldown 60 s i max pokušaja.
 * Ne produžuje `istice`.
 */
export async function rotirajPotvrduEmaila(
  id: string,
  preglednikToken: string,
  izvrsitelj: Izvrsitelj = baza,
) {
  const potvrdaToken = generirajOpaqueToken(PREFIKS_PENDING);
  const cooldownGranica = new Date(Date.now() - COOLDOWN_PENDING_RESEND_MS);
  const [red] = await izvrsitelj
    .update(registracijeNaCekanju)
    .set({
      potvrdaEmailTokenHash: hashirajOpaqueToken(potvrdaToken),
      ponovnoSlanjeBroj: sql`${registracijeNaCekanju.ponovnoSlanjeBroj} + 1`,
      ponovnoSlanjeAt: new Date(),
    })
    .where(
      and(
        eq(registracijeNaCekanju.id, id),
        eq(registracijeNaCekanju.status, 'aktivna'),
        gt(registracijeNaCekanju.istice, new Date()),
        isNull(registracijeNaCekanju.potrosenoAt),
        eq(registracijeNaCekanju.preglednikHash, hashirajOpaqueToken(preglednikToken)),
        eq(registracijeNaCekanju.emailPotvrdjen, false),
        lt(registracijeNaCekanju.ponovnoSlanjeBroj, MAKS_PENDING_RESEND_BROJ),
        or(isNull(registracijeNaCekanju.ponovnoSlanjeAt), lt(registracijeNaCekanju.ponovnoSlanjeAt, cooldownGranica)),
      ),
    )
    .returning();
  return red ? { red, potvrdaEmailToken: potvrdaToken } : null;
}

/** Za status/resend: preostali cooldown ms ili 0. */
export function preostaliResendCooldownMs(ponovnoSlanjeAt: Date | null | undefined): number {
  if (!ponovnoSlanjeAt) return 0;
  return Math.max(0, COOLDOWN_PENDING_RESEND_MS - (Date.now() - ponovnoSlanjeAt.getTime()));
}

/**
 * Potvrda confirmation tokena: lock email → FOR UPDATE → email_potvrdjen=true, briše confirmation hash.
 */
export async function potvrdiEmailRegistracijeNaCekanju(opcije: {
  pendingToken: string;
  preglednikToken: string;
  potvrdaEmailToken: string;
  tx?: Tx;
}) {
  const izvrsi = async (tx: Tx) => {
    // Redoslijed: peek email → advisory lock → pending FOR UPDATE.
    const pregled = await dohvatiAktivnuRegistracijuPoTokenu(
      opcije.pendingToken,
      opcije.preglednikToken,
      tx,
    );
    if (!pregled || pregled.metoda !== 'email' || !pregled.email) return null;
    await zakljucajAuthEmail(pregled.email, tx);

    const pending = await zakljucajAktivnuRegistracijuPoTokenu(
      opcije.pendingToken,
      opcije.preglednikToken,
      tx,
    );
    if (!pending || pending.metoda !== 'email' || !pending.email) return null;
    if (pending.email !== pregled.email) return null;
    if (pending.emailPotvrdjen) return pending;
    if (!pending.potvrdaEmailTokenHash) return null;
    if (pending.potvrdaEmailTokenHash !== hashirajOpaqueToken(opcije.potvrdaEmailToken)) return null;

    const [red] = await tx
      .update(registracijeNaCekanju)
      .set({
        emailPotvrdjen: true,
        potvrdaEmailTokenHash: null,
      })
      .where(
        and(
          eq(registracijeNaCekanju.id, pending.id),
          eq(registracijeNaCekanju.status, 'aktivna'),
          gt(registracijeNaCekanju.istice, new Date()),
          isNull(registracijeNaCekanju.potrosenoAt),
          eq(registracijeNaCekanju.emailPotvrdjen, false),
          eq(registracijeNaCekanju.potvrdaEmailTokenHash, hashirajOpaqueToken(opcije.potvrdaEmailToken)),
        ),
      )
      .returning();
    return red ?? null;
  };

  if (opcije.tx) return izvrsi(opcije.tx);
  return baza.transaction(izvrsi);
}

export async function potrosiRegistracijuNaCekanju(opcije: {
  token: string;
  preglednikToken: string;
  metoda?: MetodaRegistracijeNaCekanju;
  status?: StatusRegistracijeNaCekanju;
  izvrsitelj?: Izvrsitelj;
}) {
  const izvrsitelj = opcije.izvrsitelj ?? baza;
  const uvjeti = [
    eq(registracijeNaCekanju.tokenHash, hashirajOpaqueToken(opcije.token)),
    eq(registracijeNaCekanju.preglednikHash, hashirajOpaqueToken(opcije.preglednikToken)),
    eq(registracijeNaCekanju.status, opcije.status ?? 'aktivna'),
    gt(registracijeNaCekanju.istice, new Date()),
    isNull(registracijeNaCekanju.potrosenoAt),
  ];
  if (opcije.metoda) uvjeti.push(eq(registracijeNaCekanju.metoda, opcije.metoda));

  const [red] = await izvrsitelj
    .update(registracijeNaCekanju)
    .set({
      potrosenoAt: new Date(),
      status: 'potrosena',
      ...OSJETLJIVA_PENDING_POLJA,
    })
    .where(and(...uvjeti))
    .returning();
  return red ?? null;
}

/** Potroši već zaključani red po id (finish putanja nakon čitanja tajni u memoriju). */
export async function potrosiZakljucanuRegistracijuNaCekanju(id: string, tx: Tx) {
  const [red] = await tx
    .update(registracijeNaCekanju)
    .set({
      potrosenoAt: new Date(),
      status: 'potrosena',
      ...OSJETLJIVA_PENDING_POLJA,
    })
    .where(
      and(
        eq(registracijeNaCekanju.id, id),
        eq(registracijeNaCekanju.status, 'aktivna'),
        isNull(registracijeNaCekanju.potrosenoAt),
      ),
    )
    .returning();
  return red ?? null;
}

export async function opozoviRegistracijuNaCekanju(id: string, izvrsitelj: Izvrsitelj = baza) {
  const [red] = await izvrsitelj
    .update(registracijeNaCekanju)
    .set({ status: 'opozvana', ...OSJETLJIVA_PENDING_POLJA })
    .where(and(eq(registracijeNaCekanju.id, id), eq(registracijeNaCekanju.status, 'aktivna')))
    .returning();
  return red ?? null;
}

export async function oznaciIstekleRegistracijeNaCekanju(izvrsitelj: Izvrsitelj = baza): Promise<number> {
  const rezultat = await izvrsitelj
    .update(registracijeNaCekanju)
    .set({ status: 'istekla', ...OSJETLJIVA_PENDING_POLJA })
    .where(and(eq(registracijeNaCekanju.status, 'aktivna'), sql`${registracijeNaCekanju.istice} <= now()`))
    .returning({ id: registracijeNaCekanju.id });
  return rezultat.length;
}

export async function revalidirajBindingRegistracije(
  red: typeof registracijeNaCekanju.$inferSelect,
  izvrsitelj: Izvrsitelj = baza,
) {
  return revalidirajInicijalnuSesiju(red, izvrsitelj);
}

export function jeKonfliktVerificiranogPendinga(greska: unknown): greska is KonfliktVerificiranogPendinga {
  return greska instanceof KonfliktVerificiranogPendinga;
}
