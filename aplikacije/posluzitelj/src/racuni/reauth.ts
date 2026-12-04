import { verify as argonVerify } from '@node-rs/argon2';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { igraci, sesije } from '../baza/shema.js';
import { jeSvjezGoogleAuthTime } from './google-oidc.js';
import { zakljucajInicijalnuSesiju } from './inicijalna-sesija.js';
import { pronadiPoIgracuIProvideru } from './provider-identiteti.js';

type Tx = Parameters<Parameters<typeof baza.transaction>[0]>[0];

export type MogucnostiAutentikacije = {
  imaLozinku: boolean;
  googlePovezan: boolean;
  nedavnaGoogleProvjera: boolean;
};

export class GreskaSigurnosnogDokaza extends Error {
  constructor(
    readonly kod:
      | 'POTREBNA_LOZINKA'
      | 'POTREBNA_GOOGLE_REAUTENTIKACIJA'
      | 'SIGURNOSNI_DOKAZ_NEISPRAVAN',
  ) {
    super(
      kod === 'POTREBNA_LOZINKA'
        ? 'Za ovu radnju potrebna je trenutna lozinka.'
        : kod === 'POTREBNA_GOOGLE_REAUTENTIKACIJA'
          ? 'Najprije ponovno potvrdi identitet Google računom.'
          : 'Sigurnosni dokaz nije ispravan.',
    );
    this.name = 'GreskaSigurnosnogDokaza';
  }
}

export async function dohvatiMogucnostiAutentikacije(ulaz: {
  igrac: typeof igraci.$inferSelect;
  sesijaId?: string;
}): Promise<MogucnostiAutentikacije> {
  const registriran =
    ulaz.igrac.upravljac === 'covjek'
    && (ulaz.igrac.vrsta === 'registriran' || ulaz.igrac.vrsta === 'admin')
    && !ulaz.igrac.obrisanAt;
  if (!registriran || !ulaz.sesijaId) {
    return {
      imaLozinku: false,
      googlePovezan: false,
      nedavnaGoogleProvjera: false,
    };
  }

  const [google, sesija] = await Promise.all([
    pronadiPoIgracuIProvideru(ulaz.igrac.id, 'google'),
    baza
      .select({ googleReauthAt: sesije.googleReauthAt })
      .from(sesije)
      .where(
        and(
          eq(sesije.id, ulaz.sesijaId),
          eq(sesije.igracId, ulaz.igrac.id),
          gt(sesije.istek, new Date()),
        ),
      )
      .limit(1)
      .then((redovi) => redovi[0] ?? null),
  ]);

  return {
    imaLozinku: Boolean(ulaz.igrac.lozinkaHash),
    googlePovezan: Boolean(google),
    nedavnaGoogleProvjera:
      Boolean(google)
      && jeSvjezGoogleAuthTime(sesija?.googleReauthAt ?? null),
  };
}

export type SnimkaSigurnosnogDokaza = {
  igracId: string;
  sesijaId: string;
  vrsta: 'lozinka' | 'google';
  lozinkaHash: string | null;
  resetLozinkeVerzija: number;
  googleReauthAt: Date | null;
};

export async function pripremiSigurnosniDokaz(ulaz: {
  igrac: typeof igraci.$inferSelect;
  sesijaId?: string;
  lozinka?: string;
}): Promise<SnimkaSigurnosnogDokaza> {
  if (
    !ulaz.sesijaId
    || ulaz.igrac.upravljac !== 'covjek'
    || ulaz.igrac.obrisanAt
    || (ulaz.igrac.vrsta !== 'registriran' && ulaz.igrac.vrsta !== 'admin')
  ) {
    throw new GreskaSigurnosnogDokaza('SIGURNOSNI_DOKAZ_NEISPRAVAN');
  }

  if (ulaz.lozinka !== undefined) {
    if (!ulaz.igrac.lozinkaHash) {
      throw new GreskaSigurnosnogDokaza('SIGURNOSNI_DOKAZ_NEISPRAVAN');
    }
    const ispravna = await argonVerify(
      ulaz.igrac.lozinkaHash,
      ulaz.lozinka,
    );
    if (!ispravna) {
      throw new GreskaSigurnosnogDokaza('SIGURNOSNI_DOKAZ_NEISPRAVAN');
    }
    return {
      igracId: ulaz.igrac.id,
      sesijaId: ulaz.sesijaId,
      vrsta: 'lozinka',
      lozinkaHash: ulaz.igrac.lozinkaHash,
      resetLozinkeVerzija: ulaz.igrac.resetLozinkeVerzija,
      googleReauthAt: null,
    };
  }

  const [sesija, google] = await Promise.all([
    baza
      .select({ googleReauthAt: sesije.googleReauthAt })
      .from(sesije)
      .where(
        and(
          eq(sesije.id, ulaz.sesijaId),
          eq(sesije.igracId, ulaz.igrac.id),
          gt(sesije.istek, new Date()),
        ),
      )
      .limit(1)
      .then((redovi) => redovi[0] ?? null),
    pronadiPoIgracuIProvideru(ulaz.igrac.id, 'google'),
  ]);
  if (
    !google
    || !jeSvjezGoogleAuthTime(sesija?.googleReauthAt ?? null)
  ) {
    throw new GreskaSigurnosnogDokaza(
      ulaz.igrac.lozinkaHash
        ? 'POTREBNA_LOZINKA'
        : 'POTREBNA_GOOGLE_REAUTENTIKACIJA',
    );
  }

  return {
    igracId: ulaz.igrac.id,
    sesijaId: ulaz.sesijaId,
    vrsta: 'google',
    lozinkaHash: ulaz.igrac.lozinkaHash,
    resetLozinkeVerzija: ulaz.igrac.resetLozinkeVerzija,
    googleReauthAt: sesija!.googleReauthAt,
  };
}

export async function potvrdiSigurnosniDokazUnutar(
  tx: Tx,
  dokaz: SnimkaSigurnosnogDokaza,
): Promise<{
  igrac: typeof igraci.$inferSelect;
  sesija: typeof sesije.$inferSelect;
} | null> {
  const binding = await zakljucajInicijalnuSesiju(
    {
      inicijalnaSesijaVrsta: 'registriran',
      inicijalnaSesijaId: dokaz.sesijaId,
      inicijalniIgracId: dokaz.igracId,
    },
    tx,
  );
  if (!binding || binding.igracId !== dokaz.igracId) return null;

  const [igrac] = await tx
    .select()
    .from(igraci)
    .where(
      and(
        eq(igraci.id, dokaz.igracId),
        isNull(igraci.obrisanAt),
        eq(igraci.upravljac, 'covjek'),
      ),
    )
    .limit(1);
  const [sesija] = await tx
    .select()
    .from(sesije)
    .where(
      and(
        eq(sesije.id, dokaz.sesijaId),
        eq(sesije.igracId, dokaz.igracId),
        gt(sesije.istek, new Date()),
      ),
    )
    .limit(1);
  if (
    !igrac
    || !sesija
    || igrac.lozinkaHash !== dokaz.lozinkaHash
    || igrac.resetLozinkeVerzija !== dokaz.resetLozinkeVerzija
  ) {
    return null;
  }

  if (dokaz.vrsta === 'lozinka') {
    return { igrac, sesija };
  }
  if (
    !dokaz.googleReauthAt
    || !sesija.googleReauthAt
    || sesija.googleReauthAt.getTime() !== dokaz.googleReauthAt.getTime()
    || !jeSvjezGoogleAuthTime(sesija.googleReauthAt)
    || !(await pronadiPoIgracuIProvideru(igrac.id, 'google', tx))
  ) {
    return null;
  }
  return { igrac, sesija };
}
