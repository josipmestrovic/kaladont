import { and, eq, gt, inArray, isNotNull, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { registracijeNaCekanju } from '../baza/shema.js';
import { zakljucajAuthEmail, KLASA_ZAKLJUCAVANJA_AUTH_EMAILA } from './auth-email-lock.js';
import { pronadiIgracaPoAuthEmailu } from './auth-email-provjera.js';
import { hashirajEmailZaAuthZastitu } from './auth-email-zastita.js';
import { zakljucajAuthPreglednik, opozoviAktivneAuthTokovePreglednika } from './auth-tok-preglednika.js';
import {
  SCRUB_OPPOZVANE_REGISTRACIJE_NA_CEKANJU,
  SCRUB_REGISTRACIJE_NA_CEKANJU,
} from './auth-scrub.js';
import {
  COOLDOWN_PENDING_RESEND_MS,
  MAKS_PENDING_RESEND_BROJ,
  TTL_PENDING_EMAIL_MS,
  type InicijalnaSesijaVrsta,
  type MetodaRegistracijeNaCekanju,
  type StatusRegistracijeNaCekanju,
} from './auth-ishodi.js';
import { revalidirajInicijalnuSesiju, zakljucajInicijalnuSesiju } from './inicijalna-sesija.js';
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

export class ResendLimitError extends Error {
  readonly kod = 'RESEND_LIMIT' as const;

  constructor() {
    super('Dosegnut je limit ponovnih slanja potvrde.');
    this.name = 'ResendLimitError';
  }
}

export class EmailZauzetError extends Error {
  readonly kod = 'EMAIL_ZAUZET' as const;

  constructor() {
    super('Registracija nije moguća s ovim podacima.');
    this.name = 'EmailZauzetError';
  }
}

export class InicijalnaSesijaNevaljanaError extends Error {
  readonly kod = 'SESIJA_NEVALJANA' as const;

  constructor() {
    super('Inicijalna gostujuća sesija više nije valjana.');
    this.name = 'InicijalnaSesijaNevaljanaError';
  }
}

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
  const aktivni = await tx
    .select({
      id: registracijeNaCekanju.id,
      email: registracijeNaCekanju.email,
      ponovnoSlanjeAt: registracijeNaCekanju.ponovnoSlanjeAt,
    })
    .from(registracijeNaCekanju)
    .where(uvjeti);
  for (const pending of aktivni) {
    const emailLimitHash =
      pending.email && pending.ponovnoSlanjeAt
        ? hashirajEmailZaAuthZastitu(pending.email)
        : null;
    await tx
      .update(registracijeNaCekanju)
      .set({
        status: 'opozvana',
        ...SCRUB_OPPOZVANE_REGISTRACIJE_NA_CEKANJU,
        emailLimitHash,
      })
      .where(eq(registracijeNaCekanju.id, pending.id));
  }
}

export interface KontrolneTockeRegistracijeNaCekanju {
  nakonZakljucavanja?: () => void | Promise<void>;
}

async function stvoriUnutarTx(
  ulaz: UlazNoveRegistracijeNaCekanju,
  tx: Tx,
  kontrolneTocke: KontrolneTockeRegistracijeNaCekanju = {},
) {
  const token = generirajOpaqueToken(PREFIKS_PENDING);
  const potvrdaToken =
    ulaz.email && !ulaz.emailPotvrdjen ? generirajOpaqueToken(PREFIKS_PENDING) : null;
  const preglednikHash = hashirajOpaqueToken(ulaz.preglednikToken);

  let naslijedeniResendBroj = 0;
  let sada: Date;
  let istice: Date;

  if (ulaz.email) {
    const emailLimitHash = hashirajEmailZaAuthZastitu(ulaz.email);
    await zakljucajAuthEmail(ulaz.email, tx);
    await zakljucajAuthPreglednik(ulaz.preglednikToken, tx);
    if (!(await zakljucajInicijalnuSesiju(ulaz, tx))) {
      throw new InicijalnaSesijaNevaljanaError();
    }
    await kontrolneTocke.nakonZakljucavanja?.();
    sada = new Date();
    istice = new Date(sada.getTime() + TTL_PENDING_EMAIL_MS);

    const zauzet = await pronadiIgracaPoAuthEmailu(ulaz.email, tx);
    if (zauzet) throw new EmailZauzetError();

    const aktivni = await tx
      .select({
        id: registracijeNaCekanju.id,
        preglednikHash: registracijeNaCekanju.preglednikHash,
        status: registracijeNaCekanju.status,
        emailPotvrdjen: registracijeNaCekanju.emailPotvrdjen,
        ponovnoSlanjeAt: registracijeNaCekanju.ponovnoSlanjeAt,
        ponovnoSlanjeBroj: registracijeNaCekanju.ponovnoSlanjeBroj,
      })
      .from(registracijeNaCekanju)
      .where(
        and(
          or(
            eq(registracijeNaCekanju.email, ulaz.email),
            eq(registracijeNaCekanju.emailLimitHash, emailLimitHash),
          ),
          inArray(registracijeNaCekanju.status, ['aktivna', 'opozvana']),
          gt(registracijeNaCekanju.istice, sada),
          isNull(registracijeNaCekanju.potrosenoAt),
        ),
      );

    for (const postojeci of aktivni) {
      if (
        postojeci.status === 'aktivna'
        && postojeci.emailPotvrdjen
        && postojeci.preglednikHash !== preglednikHash
      ) {
        throw new KonfliktVerificiranogPendinga(postojeci.id);
      }
      // Globalni cooldown sprječava spam na inbox, neovisno o pregledniku.
      const cooldownMs = preostaliResendCooldownMs(postojeci.ponovnoSlanjeAt, sada);
      if (cooldownMs > 0) throw new ResendCooldownError(cooldownMs);
      // Limit nasljeđujemo samo unutar istog preglednika — strani gost ne smije
      // potrošiti budget i blokirati pravog vlasnika emaila do isteka (~24 h).
      if (postojeci.preglednikHash === preglednikHash) {
        if (postojeci.ponovnoSlanjeBroj >= MAKS_PENDING_RESEND_BROJ) throw new ResendLimitError();
        naslijedeniResendBroj = Math.max(naslijedeniResendBroj, postojeci.ponovnoSlanjeBroj);
      }
    }

    await opozoviAktivneAuthTokovePreglednika(ulaz.preglednikToken, tx, sada);
    await opozoviIScrubajAktivne(
      tx,
      and(
        eq(registracijeNaCekanju.email, ulaz.email),
        eq(registracijeNaCekanju.status, 'aktivna'),
        gt(registracijeNaCekanju.istice, sada),
        isNull(registracijeNaCekanju.potrosenoAt),
      ),
    );
  } else {
    await zakljucajAuthPreglednik(ulaz.preglednikToken, tx);
    if (!(await zakljucajInicijalnuSesiju(ulaz, tx))) {
      throw new InicijalnaSesijaNevaljanaError();
    }
    await kontrolneTocke.nakonZakljucavanja?.();
    sada = new Date();
    istice = new Date(sada.getTime() + TTL_PENDING_EMAIL_MS);
    await opozoviAktivneAuthTokovePreglednika(ulaz.preglednikToken, tx, sada);
  }

  const saljePotvrdu = Boolean(potvrdaToken);
  // Prvi start: broj=1. Restart nakon opoziva (isti email): naslijeđeni+1 — ne zaobilazi limit.
  const konacniResendBroj = saljePotvrdu
    ? naslijedeniResendBroj > 0
      ? naslijedeniResendBroj + 1
      : 1
    : 0;
  if (saljePotvrdu && konacniResendBroj > MAKS_PENDING_RESEND_BROJ) throw new ResendLimitError();

  const [red] = await tx
    .insert(registracijeNaCekanju)
    .values({
      tokenHash: hashirajOpaqueToken(token),
      preglednikHash,
      metoda: ulaz.metoda,
      email: ulaz.email ?? null,
      emailLimitHash: saljePotvrdu && ulaz.email
        ? hashirajEmailZaAuthZastitu(ulaz.email)
        : null,
      emailPotvrdjen: ulaz.emailPotvrdjen ?? false,
      lozinkaHash: ulaz.lozinkaHash ?? null,
      providerSubject: ulaz.providerSubject ?? null,
      inicijalnaSesijaVrsta: ulaz.inicijalnaSesijaVrsta,
      inicijalnaSesijaId: ulaz.inicijalnaSesijaId,
      inicijalniIgracId: ulaz.inicijalniIgracId,
      status: 'aktivna',
      potvrdaEmailTokenHash: potvrdaToken ? hashirajOpaqueToken(potvrdaToken) : null,
      ponovnoSlanjeBroj: konacniResendBroj,
      ponovnoSlanjeAt: saljePotvrdu ? sada : null,
      stvoren: sada,
      istice,
    })
    .returning();

  return { red, token, potvrdaEmailToken: potvrdaToken };
}

export async function stvoriRegistracijuNaCekanju(
  ulaz: UlazNoveRegistracijeNaCekanju,
  tx?: Tx,
  kontrolneTocke: KontrolneTockeRegistracijeNaCekanju = {},
) {
  if (tx) return stvoriUnutarTx(ulaz, tx, kontrolneTocke);
  return baza.transaction((novaTx) => stvoriUnutarTx(ulaz, novaTx, kontrolneTocke));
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
  sada = new Date(),
) {
  const potvrdaToken = generirajOpaqueToken(PREFIKS_PENDING);
  const cooldownGranica = new Date(sada.getTime() - COOLDOWN_PENDING_RESEND_MS);
  const [red] = await izvrsitelj
    .update(registracijeNaCekanju)
    .set({
      potvrdaEmailTokenHash: hashirajOpaqueToken(potvrdaToken),
      ponovnoSlanjeBroj: sql`${registracijeNaCekanju.ponovnoSlanjeBroj} + 1`,
      ponovnoSlanjeAt: sada,
    })
    .where(
      and(
        eq(registracijeNaCekanju.id, id),
        eq(registracijeNaCekanju.status, 'aktivna'),
        gt(registracijeNaCekanju.istice, sada),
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

export type IshodPripremePonovnogSlanja =
  | {
    stanje: 'spremno';
    email: string;
    red: typeof registracijeNaCekanju.$inferSelect;
    potvrdaEmailToken: string;
  }
  | { stanje: 'cooldown'; preostaloMs: number }
  | { stanje: 'limit' }
  | { stanje: 'sesija_nevaljana' }
  | { stanje: 'nevaljano' };

/**
 * Svježi email, cooldown, broj slanja i rotacija tokena dolaze iz iste TX.
 * Slanje providera mora se dogoditi tek nakon commit-a.
 */
export async function pripremiPonovnoSlanjeEmailPotvrde(opcije: {
  pendingToken: string;
  preglednikToken: string;
}): Promise<IshodPripremePonovnogSlanja> {
  return baza.transaction(async (tx) => {
    const pregled = await dohvatiAktivnuRegistracijuPoTokenu(
      opcije.pendingToken,
      opcije.preglednikToken,
      tx,
    );
    if (
      !pregled
      || !pregled.email
      || pregled.emailPotvrdjen
    ) {
      return { stanje: 'nevaljano' };
    }

    await zakljucajAuthEmail(pregled.email, tx);
    const binding = await zakljucajInicijalnuSesiju(pregled, tx);
    if (!binding || binding.vrsta !== 'gost') return { stanje: 'sesija_nevaljana' };

    const pending = await zakljucajAktivnuRegistracijuPoTokenu(
      opcije.pendingToken,
      opcije.preglednikToken,
      tx,
    );
    if (
      !pending
      || pending.id !== pregled.id
      || !pending.email
      || pending.email !== pregled.email
      || pending.emailPotvrdjen
      || pending.inicijalnaSesijaId !== binding.sesijaId
      || pending.inicijalniIgracId !== binding.igracId
    ) {
      return { stanje: 'nevaljano' };
    }

    const sada = new Date();
    const preostaloMs = preostaliResendCooldownMs(pending.ponovnoSlanjeAt, sada);
    if (preostaloMs > 0) return { stanje: 'cooldown', preostaloMs };
    if (pending.ponovnoSlanjeBroj >= MAKS_PENDING_RESEND_BROJ) {
      return { stanje: 'limit' };
    }

    const rotirano = await rotirajPotvrduEmaila(pending.id, opcije.preglednikToken, tx, sada);
    if (!rotirano) return { stanje: 'nevaljano' };
    return {
      stanje: 'spremno',
      email: pending.email,
      red: rotirano.red,
      potvrdaEmailToken: rotirano.potvrdaEmailToken,
    };
  });
}

/** Za status/resend: preostali cooldown ms ili 0. */
export function preostaliResendCooldownMs(
  ponovnoSlanjeAt: Date | null | undefined,
  sada = new Date(),
): number {
  if (!ponovnoSlanjeAt) return 0;
  return Math.max(0, COOLDOWN_PENDING_RESEND_MS - (sada.getTime() - ponovnoSlanjeAt.getTime()));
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
    if (!pregled || !pregled.email) return null;
    await zakljucajAuthEmail(pregled.email, tx);

    const pending = await zakljucajAktivnuRegistracijuPoTokenu(
      opcije.pendingToken,
      opcije.preglednikToken,
      tx,
    );
    if (!pending || !pending.email) return null;
    if (pending.email !== pregled.email) return null;

    const tokenHash = hashirajOpaqueToken(opcije.potvrdaEmailToken);
    if (!pending.potvrdaEmailTokenHash || pending.potvrdaEmailTokenHash !== tokenHash) {
      // Već potrošen / scruban / rotiran hash — proizvoljan token nije nova valjana potvrda.
      return null;
    }

    if (pending.emailPotvrdjen) {
      return { red: pending, novoPotvrden: false as const };
    }

    const sada = new Date();
    // Hash ostaje do finish/scrub-a da replay točnog linka ostane idempotentan, a proizvoljan padne.
    const [red] = await tx
      .update(registracijeNaCekanju)
      .set({ emailPotvrdjen: true })
      .where(
        and(
          eq(registracijeNaCekanju.id, pending.id),
          eq(registracijeNaCekanju.status, 'aktivna'),
          gt(registracijeNaCekanju.istice, sada),
          isNull(registracijeNaCekanju.potrosenoAt),
          eq(registracijeNaCekanju.emailPotvrdjen, false),
          eq(registracijeNaCekanju.potvrdaEmailTokenHash, tokenHash),
        ),
      )
      .returning();
    return red ? { red, novoPotvrden: true as const } : null;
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
      ...SCRUB_REGISTRACIJE_NA_CEKANJU,
    })
    .where(and(...uvjeti))
    .returning();
  return red ?? null;
}

/** Potroši već zaključani red po id (finish: verificiran + nije istekao). */
export async function potrosiZakljucanuRegistracijuNaCekanju(id: string, tx: Tx) {
  const [red] = await tx
    .update(registracijeNaCekanju)
    .set({
      potrosenoAt: new Date(),
      status: 'potrosena',
      ...SCRUB_REGISTRACIJE_NA_CEKANJU,
    })
    .where(
      and(
        eq(registracijeNaCekanju.id, id),
        eq(registracijeNaCekanju.status, 'aktivna'),
        eq(registracijeNaCekanju.emailPotvrdjen, true),
        gt(registracijeNaCekanju.istice, new Date()),
        isNull(registracijeNaCekanju.potrosenoAt),
      ),
    )
    .returning();
  return red ?? null;
}

export async function opozoviRegistracijuNaCekanju(id: string, izvrsitelj: Izvrsitelj = baza) {
  const [pending] = await izvrsitelj
    .select({
      id: registracijeNaCekanju.id,
      email: registracijeNaCekanju.email,
      ponovnoSlanjeAt: registracijeNaCekanju.ponovnoSlanjeAt,
    })
    .from(registracijeNaCekanju)
    .where(and(eq(registracijeNaCekanju.id, id), eq(registracijeNaCekanju.status, 'aktivna')))
    .limit(1);
  if (!pending) return null;
  const emailLimitHash =
    pending.email && pending.ponovnoSlanjeAt
      ? hashirajEmailZaAuthZastitu(pending.email)
      : null;
  const [red] = await izvrsitelj
    .update(registracijeNaCekanju)
    .set({
      status: 'opozvana',
      ...SCRUB_OPPOZVANE_REGISTRACIJE_NA_CEKANJU,
      emailLimitHash,
    })
    .where(and(eq(registracijeNaCekanju.id, pending.id), eq(registracijeNaCekanju.status, 'aktivna')))
    .returning();
  return red ?? null;
}

export async function oznaciIstekleRegistracijeNaCekanju(izvrsitelj: Izvrsitelj = baza): Promise<number> {
  const aktivni = await izvrsitelj
    .update(registracijeNaCekanju)
    .set({ status: 'istekla', ...SCRUB_REGISTRACIJE_NA_CEKANJU })
    .where(and(eq(registracijeNaCekanju.status, 'aktivna'), sql`${registracijeNaCekanju.istice} <= now()`))
    .returning({ id: registracijeNaCekanju.id });
  const povijesni = await izvrsitelj
    .update(registracijeNaCekanju)
    .set(SCRUB_REGISTRACIJE_NA_CEKANJU)
    .where(
      and(
        ne(registracijeNaCekanju.status, 'aktivna'),
        sql`${registracijeNaCekanju.istice} <= now()`,
        or(
          isNotNull(registracijeNaCekanju.email),
          isNotNull(registracijeNaCekanju.emailLimitHash),
        ),
      ),
    )
    .returning({ id: registracijeNaCekanju.id });
  return aktivni.length + povijesni.length;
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
