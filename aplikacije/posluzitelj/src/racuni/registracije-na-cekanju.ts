import { and, eq, gt, inArray, isNotNull, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { registracijeNaCekanju } from '../baza/shema.js';
import {
  zakljucajAuthEmail,
  zakljucajAuthEmaile,
  KLASA_ZAKLJUCAVANJA_AUTH_EMAILA,
} from './auth-email-lock.js';
import { pronadiIgracaPoAuthEmailu } from './auth-email-provjera.js';
import { hashirajEmailZaAuthZastitu } from './auth-email-zastita.js';
import {
  opozoviAktivneAuthTokovePreglednika,
  zakljucajAuthPreglednik,
  zakljucajAuthPreglednikPoHashu,
} from './auth-tok-preglednika.js';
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
import { normalizirajEmail } from './email.js';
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

  constructor(readonly igracId?: string) {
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
  potvrdaDob16?: boolean;
  uvjetiVerzija?: string | null;
  uvjetiPrihvaceniAt?: Date | null;
  providerSubject?: string | null;
  inicijalnaSesijaVrsta: InicijalnaSesijaVrsta;
  inicijalnaSesijaId: string;
  inicijalniIgracId: string;
  emailPotvrdjen?: boolean;
}

async function opozoviIScrubajAktivne(
  tx: Izvrsitelj,
  email: string,
  sada: Date,
): Promise<void> {
  const normaliziraniEmail = normalizirajEmail(email);
  const emailLimitHash = hashirajEmailZaAuthZastitu(normaliziraniEmail);
  await tx
    .update(registracijeNaCekanju)
    .set({
      status: 'opozvana',
      ...SCRUB_OPPOZVANE_REGISTRACIJE_NA_CEKANJU,
      emailLimitHash: sql`case
        when ${registracijeNaCekanju.ponovnoSlanjeAt} is not null
        then ${emailLimitHash}
        else null
      end`,
    })
    .where(
      and(
        eq(registracijeNaCekanju.email, normaliziraniEmail),
        eq(registracijeNaCekanju.status, 'aktivna'),
        gt(registracijeNaCekanju.istice, sada),
        isNull(registracijeNaCekanju.potrosenoAt),
      ),
    )
    .returning({ id: registracijeNaCekanju.id });
}

export interface KontrolneTockeRegistracijeNaCekanju {
  prijeZakljucavanjaEmailova?: () => void | Promise<void>;
  nakonZakljucavanja?: () => void | Promise<void>;
}

class ZastarjeliEmailLockoviError extends Error {
  constructor(readonly emailoviPreglednika: readonly string[]) {
    super('Aktivni auth email se promijenio tijekom zaključavanja.');
    this.name = 'ZastarjeliEmailLockoviError';
  }
}

async function dohvatiAktivneEmailovePreglednika(
  preglednikHash: string,
  izvrsitelj: Izvrsitelj,
  sada = new Date(),
): Promise<string[]> {
  const redovi = await izvrsitelj
    .select({ email: registracijeNaCekanju.email })
    .from(registracijeNaCekanju)
    .where(
      and(
        eq(registracijeNaCekanju.preglednikHash, preglednikHash),
        eq(registracijeNaCekanju.status, 'aktivna'),
        gt(registracijeNaCekanju.istice, sada),
        isNull(registracijeNaCekanju.potrosenoAt),
        isNotNull(registracijeNaCekanju.email),
      ),
    )
    .orderBy(registracijeNaCekanju.email);
  return redovi.flatMap((red) => red.email ? [normalizirajEmail(red.email)] : []);
}

async function stvoriUnutarTx(
  ulaz: UlazNoveRegistracijeNaCekanju,
  tx: Tx,
  kontrolneTocke: KontrolneTockeRegistracijeNaCekanju = {},
  emailoviPreglednikaPrijeLocka?: readonly string[],
) {
  const token = generirajOpaqueToken(PREFIKS_PENDING);
  const email = ulaz.email ? normalizirajEmail(ulaz.email) : null;
  const potvrdaToken =
    email && !ulaz.emailPotvrdjen ? generirajOpaqueToken(PREFIKS_PENDING) : null;
  const preglednikHash = hashirajOpaqueToken(ulaz.preglednikToken);
  const saljePotvrdu = Boolean(potvrdaToken);

  let naslijedeniResendBroj = 0;
  let sada: Date;
  let istice: Date;

  if (email) {
    const emailLimitHash = hashirajEmailZaAuthZastitu(email);
    const emailoviZaZakljucavanje = [
      email,
      ...(emailoviPreglednikaPrijeLocka
        ?? await dohvatiAktivneEmailovePreglednika(preglednikHash, tx)),
    ];
    // Stari i novi email se zaključavaju zajedno kako zamjena A↔B ne bi stvorila ciklus redova.
    await kontrolneTocke.prijeZakljucavanjaEmailova?.();
    await zakljucajAuthEmaile(emailoviZaZakljucavanje, tx);
    await zakljucajAuthPreglednik(ulaz.preglednikToken, tx);
    const emailoviNakonLocka = await dohvatiAktivneEmailovePreglednika(
      preglednikHash,
      tx,
    );
    const zakljucaniEmailovi = new Set(
      emailoviZaZakljucavanje.map((vrijednost) => normalizirajEmail(vrijednost)),
    );
    if (emailoviNakonLocka.some((vrijednost) => !zakljucaniEmailovi.has(vrijednost))) {
      throw new ZastarjeliEmailLockoviError(emailoviNakonLocka);
    }
    if (!(await zakljucajInicijalnuSesiju(ulaz, tx))) {
      throw new InicijalnaSesijaNevaljanaError();
    }
    await kontrolneTocke.nakonZakljucavanja?.();
    sada = new Date();
    istice = new Date(sada.getTime() + TTL_PENDING_EMAIL_MS);

    const zauzet = await pronadiIgracaPoAuthEmailu(email, tx);
    if (zauzet) throw new EmailZauzetError(zauzet.id);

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
            eq(registracijeNaCekanju.email, email),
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
      if (saljePotvrdu) {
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
    }

    await opozoviAktivneAuthTokovePreglednika(ulaz.preglednikToken, tx, sada);
    await opozoviIScrubajAktivne(tx, email, sada);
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
      email,
      emailLimitHash: saljePotvrdu && email
        ? hashirajEmailZaAuthZastitu(email)
        : null,
      emailPotvrdjen: ulaz.emailPotvrdjen ?? false,
      lozinkaHash: ulaz.lozinkaHash ?? null,
      potvrdaDob16: ulaz.potvrdaDob16 ?? false,
      uvjetiVerzija: ulaz.uvjetiVerzija ?? null,
      uvjetiPrihvaceniAt: ulaz.uvjetiPrihvaceniAt ?? null,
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
  const preglednikHash = hashirajOpaqueToken(ulaz.preglednikToken);
  let emailoviPreglednika = await dohvatiAktivneEmailovePreglednika(
    preglednikHash,
    baza,
  );
  for (let pokusaj = 0; pokusaj < 5; pokusaj += 1) {
    try {
      return await baza.transaction((novaTx) =>
        stvoriUnutarTx(
          ulaz,
          novaTx,
          kontrolneTocke,
          emailoviPreglednika,
        ),
      );
    } catch (greska) {
      if (!(greska instanceof ZastarjeliEmailLockoviError)) throw greska;
      emailoviPreglednika = [...greska.emailoviPreglednika];
    }
  }
  throw new InicijalnaSesijaNevaljanaError();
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

export async function pronadiAktivnuRegistracijuPoEmailu(
  email: string,
  izvrsitelj: Izvrsitelj = baza,
  sada = new Date(),
) {
  const [red] = await izvrsitelj
    .select({
      id: registracijeNaCekanju.id,
      preglednikHash: registracijeNaCekanju.preglednikHash,
      emailPotvrdjen: registracijeNaCekanju.emailPotvrdjen,
    })
    .from(registracijeNaCekanju)
    .where(
      and(
        eq(registracijeNaCekanju.email, normalizirajEmail(email)),
        eq(registracijeNaCekanju.status, 'aktivna'),
        gt(registracijeNaCekanju.istice, sada),
        isNull(registracijeNaCekanju.potrosenoAt),
      ),
    )
    .orderBy(registracijeNaCekanju.stvoren, registracijeNaCekanju.id)
    .limit(1);
  return red ?? null;
}

export async function dohvatiAktivnuRegistracijuPoId(
  id: string,
  preglednikToken: string,
  izvrsitelj: Izvrsitelj = baza,
) {
  const [red] = await izvrsitelj
    .select()
    .from(registracijeNaCekanju)
    .where(and(
      eq(registracijeNaCekanju.id, id),
      eq(
        registracijeNaCekanju.preglednikHash,
        hashirajOpaqueToken(preglednikToken),
      ),
      eq(registracijeNaCekanju.status, 'aktivna'),
      gt(registracijeNaCekanju.istice, new Date()),
      isNull(registracijeNaCekanju.potrosenoAt),
    ))
    .limit(1);
  return red ?? null;
}

export async function obnoviTokenAktivneRegistracijePreglednika(
  preglednikToken: string,
  ocekivanaRegistracijaId?: string,
): Promise<{
  red: typeof registracijeNaCekanju.$inferSelect;
  token: string;
} | null> {
  return baza.transaction(async (tx) => {
    await zakljucajAuthPreglednik(preglednikToken, tx);
    const uvjeti = [
      eq(
        registracijeNaCekanju.preglednikHash,
        hashirajOpaqueToken(preglednikToken),
      ),
      eq(registracijeNaCekanju.status, 'aktivna'),
      gt(registracijeNaCekanju.istice, new Date()),
      isNull(registracijeNaCekanju.potrosenoAt),
    ];
    if (ocekivanaRegistracijaId) {
      uvjeti.push(eq(
        registracijeNaCekanju.id,
        ocekivanaRegistracijaId,
      ));
    }
    const [pending] = await tx
      .select()
      .from(registracijeNaCekanju)
      .where(and(...uvjeti))
      .orderBy(registracijeNaCekanju.stvoren, registracijeNaCekanju.id)
      .for('update')
      .limit(1);
    if (!pending) return null;

    const token = generirajOpaqueToken(PREFIKS_PENDING);
    const [red] = await tx
      .update(registracijeNaCekanju)
      .set({ tokenHash: hashirajOpaqueToken(token) })
      .where(eq(registracijeNaCekanju.id, pending.id))
      .returning();
    return red ? { red, token } : null;
  });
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
    prethodno: {
      potvrdaEmailTokenHash: string | null;
      ponovnoSlanjeAt: Date | null;
      ponovnoSlanjeBroj: number;
    };
  }
  | { stanje: 'cooldown'; preostaloMs: number }
  | { stanje: 'limit' }
  | { stanje: 'sesija_nevaljana' }
  | { stanje: 'promijenjena' }
  | { stanje: 'nevaljano' };

/**
 * Svježi email, cooldown, broj slanja i rotacija tokena dolaze iz iste TX.
 * Slanje providera mora se dogoditi tek nakon commit-a.
 */
export async function pripremiPonovnoSlanjeEmailPotvrde(opcije: {
  pendingToken: string;
  preglednikToken: string;
  ocekivanaRegistracijaId: string;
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
    if (pregled.id !== opcije.ocekivanaRegistracijaId) {
      return { stanje: 'promijenjena' };
    }

    await zakljucajAuthEmail(pregled.email, tx);
    await zakljucajAuthPreglednik(opcije.preglednikToken, tx);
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
      prethodno: {
        potvrdaEmailTokenHash: pending.potvrdaEmailTokenHash,
        ponovnoSlanjeAt: pending.ponovnoSlanjeAt,
        ponovnoSlanjeBroj: pending.ponovnoSlanjeBroj,
      },
    };
  });
}

export async function ponistiNeuspjeloPonovnoSlanjeEmailPotvrde(
  pripremljeno: Extract<IshodPripremePonovnogSlanja, { stanje: 'spremno' }>,
): Promise<boolean> {
  const potvrdaEmailTokenHash = pripremljeno.red.potvrdaEmailTokenHash;
  const ponovnoSlanjeAt = pripremljeno.red.ponovnoSlanjeAt;
  if (!potvrdaEmailTokenHash || !ponovnoSlanjeAt) return false;
  const [red] = await baza
    .update(registracijeNaCekanju)
    .set(pripremljeno.prethodno)
    .where(and(
      eq(registracijeNaCekanju.id, pripremljeno.red.id),
      eq(
        registracijeNaCekanju.potvrdaEmailTokenHash,
        potvrdaEmailTokenHash,
      ),
      eq(
        registracijeNaCekanju.ponovnoSlanjeBroj,
        pripremljeno.red.ponovnoSlanjeBroj,
      ),
      eq(
        registracijeNaCekanju.ponovnoSlanjeAt,
        ponovnoSlanjeAt,
      ),
      eq(registracijeNaCekanju.status, 'aktivna'),
      eq(registracijeNaCekanju.emailPotvrdjen, false),
      isNull(registracijeNaCekanju.potrosenoAt),
    ))
    .returning({ id: registracijeNaCekanju.id });
  return Boolean(red);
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
    await zakljucajAuthPreglednik(opcije.preglednikToken, tx);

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

interface KontrolneTockeOpozivaRegistracije {
  nakonPregleda?: () => void | Promise<void>;
}

async function opozoviRegistracijuNaCekanjuUTransakciji(
  id: string,
  tx: Tx,
  kontrolneTocke: KontrolneTockeOpozivaRegistracije,
) {
  const vrijemePregleda = new Date();
  const [pending] = await tx
    .select({
      id: registracijeNaCekanju.id,
      preglednikHash: registracijeNaCekanju.preglednikHash,
      email: registracijeNaCekanju.email,
      ponovnoSlanjeAt: registracijeNaCekanju.ponovnoSlanjeAt,
    })
    .from(registracijeNaCekanju)
    .where(
      and(
        eq(registracijeNaCekanju.id, id),
        eq(registracijeNaCekanju.status, 'aktivna'),
        gt(registracijeNaCekanju.istice, vrijemePregleda),
        isNull(registracijeNaCekanju.potrosenoAt),
      ),
    )
    .limit(1);
  if (!pending) return null;
  await kontrolneTocke.nakonPregleda?.();
  if (pending.email) await zakljucajAuthEmail(pending.email, tx);
  await zakljucajAuthPreglednikPoHashu(pending.preglednikHash, tx);
  const sada = new Date();
  const [red] = await tx
    .update(registracijeNaCekanju)
    .set({
      status: 'opozvana',
      ...SCRUB_OPPOZVANE_REGISTRACIJE_NA_CEKANJU,
      emailLimitHash:
        pending.email && pending.ponovnoSlanjeAt
          ? hashirajEmailZaAuthZastitu(pending.email)
          : null,
    })
    .where(
      and(
        eq(registracijeNaCekanju.id, pending.id),
        eq(registracijeNaCekanju.preglednikHash, pending.preglednikHash),
        eq(registracijeNaCekanju.status, 'aktivna'),
        gt(registracijeNaCekanju.istice, sada),
        isNull(registracijeNaCekanju.potrosenoAt),
      ),
    )
    .returning();
  return red ?? null;
}

export async function opozoviRegistracijuNaCekanju(
  id: string,
  tx?: Tx,
  kontrolneTocke: KontrolneTockeOpozivaRegistracije = {},
) {
  if (tx) {
    return opozoviRegistracijuNaCekanjuUTransakciji(id, tx, kontrolneTocke);
  }
  return baza.transaction((novaTx) =>
    opozoviRegistracijuNaCekanjuUTransakciji(
      id,
      novaTx,
      kontrolneTocke,
    ),
  );
}

export async function ponistiNeuspjeliPocetakRegistracije(
  red: typeof registracijeNaCekanju.$inferSelect,
): Promise<boolean> {
  if (!red.potvrdaEmailTokenHash || !red.ponovnoSlanjeAt) return false;
  const [obrisan] = await baza
    .delete(registracijeNaCekanju)
    .where(and(
      eq(registracijeNaCekanju.id, red.id),
      eq(registracijeNaCekanju.status, 'aktivna'),
      eq(registracijeNaCekanju.emailPotvrdjen, false),
      eq(
        registracijeNaCekanju.potvrdaEmailTokenHash,
        red.potvrdaEmailTokenHash,
      ),
      eq(
        registracijeNaCekanju.ponovnoSlanjeBroj,
        red.ponovnoSlanjeBroj,
      ),
      eq(registracijeNaCekanju.ponovnoSlanjeAt, red.ponovnoSlanjeAt),
      isNull(registracijeNaCekanju.potrosenoAt),
    ))
    .returning({ id: registracijeNaCekanju.id });
  return Boolean(obrisan);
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
