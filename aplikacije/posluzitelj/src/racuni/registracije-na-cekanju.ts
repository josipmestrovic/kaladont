import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { registracijeNaCekanju } from '../baza/shema.js';
import {
  TTL_PENDING_EMAIL_MS,
  type InicijalnaSesijaVrsta,
  type MetodaRegistracijeNaCekanju,
  type StatusRegistracijeNaCekanju,
} from './auth-ishodi.js';
import { revalidirajInicijalnuSesiju } from './inicijalna-sesija.js';
import { generirajOpaqueToken, hashirajOpaqueToken, PREFIKS_PENDING } from './opaque-tokeni.js';

type Tx = Parameters<Parameters<typeof baza.transaction>[0]>[0];
type Izvrsitelj = Pick<Tx, 'execute' | 'insert' | 'select' | 'update'>;

/** Odvojena klasa od zaključavanja nadimaka. */
export const KLASA_ZAKLJUCAVANJA_PENDING_EMAILA = 1_784_120_341;

/**
 * Samo unutar stvarnog `baza.transaction` / proslijeđenog `tx`.
 * `pg_advisory_xact_lock` izvan TX traje samo jednu naredbu i ne štiti INSERT.
 */
export async function zakljucajPendingEmail(email: string, tx: Tx): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(${KLASA_ZAKLJUCAVANJA_PENDING_EMAILA}, hashtext(${email}))`);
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
    await zakljucajPendingEmail(ulaz.email, tx);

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

    // Nepotvrđeni (bilo koji preglednik) ili verificirani isti preglednik → zamjena.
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

/**
 * Lock + opoziv konflikata + INSERT uvijek u jednoj stvarnoj DB transakciji.
 * Ako pozivatelj već ima `tx`, koristi ga; inače otvara novu.
 */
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

/**
 * Atomski resend: rotira confirmation token uz status/expiry/browser/nepotvrđenost.
 * Ne produžuje `istice`. Brojač: SQL `+ 1`, ne read-modify-write.
 */
export async function rotirajPotvrduEmaila(
  id: string,
  preglednikToken: string,
  izvrsitelj: Izvrsitelj = baza,
) {
  const potvrdaToken = generirajOpaqueToken(PREFIKS_PENDING);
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
      ),
    )
    .returning();
  return red ? { red, potvrdaEmailToken: potvrdaToken } : null;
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
