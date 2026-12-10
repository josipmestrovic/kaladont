import { verify as argonVerify } from '@node-rs/argon2';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import {
  autentikacijskiHandoff,
  igraci,
  oauthTransakcije,
  registracijeNaCekanju,
} from '../baza/shema.js';
import { zakljucajAuthEmail } from './auth-email-lock.js';
import { pronadiIgracaPoAuthEmailu } from './auth-email-provjera.js';
import type { AuthIshodTip, AuthReferencaVrsta } from './auth-ishodi.js';
import {
  potrosiZakljucaniAuthHandoff,
  stvoriAuthHandoff,
  zakljucajAuthHandoffPoTokenu,
} from './auth-handoff.js';
import { zakljucajAuthPreglednik } from './auth-tok-preglednika.js';
import {
  jePouzdanGoogleEmail,
  jeSvjezGoogleAuthTime,
  type GoogleIdTokenClaims,
} from './google-oidc.js';
import { zakljucajInicijalnuSesijuIIgrace } from './inicijalna-sesija.js';
import {
  zakljucajPreuzetuOAuthTransakciju,
} from './oauth-transakcije.js';
import { hashirajOpaqueToken } from './opaque-tokeni.js';
import {
  EmailZauzetError,
  InicijalnaSesijaNevaljanaError,
  KonfliktVerificiranogPendinga,
  pronadiAktivnuRegistracijuPoEmailu,
  ResendCooldownError,
  ResendLimitError,
  stvoriRegistracijuNaCekanju,
} from './registracije-na-cekanju.js';
import {
  jeUniqueViolacijaProviderIdentiteta,
  poveziProviderIdentitet,
  pronadiPoIgracuIProvideru,
  pronadiPoProviderSubject,
  zakljucajProviderSubject,
} from './provider-identiteti.js';
import {
  izdajSesiju,
  podudaraSeHashSesijskogTokena,
  type IzdanaSesija,
} from './sesije.js';

type Tx = Parameters<Parameters<typeof baza.transaction>[0]>[0];
type OAuthRed = typeof oauthTransakcije.$inferSelect;

export interface RezultatGoogleCallbacka {
  tip: AuthIshodTip;
  handoffToken: string;
  pendingId?: string;
  emailZaPotvrdu?: string;
  potvrdaEmailToken?: string;
}

export interface UlazGoogleCallbacka {
  oauth: OAuthRed;
  preglednikToken: string;
  claims: GoogleIdTokenClaims;
  novaRegistracijaOmogucena: boolean;
}

export interface UlazProvjereGoogleCallbacka {
  preglednikToken: string;
  handoffToken: string;
  tip: AuthIshodTip;
  pendingId?: string;
}

export class GreskaGoogleHandoffa extends Error {
  constructor(
    readonly kod:
      | 'HANDOFF_NEVALJAN'
      | 'LOZINKA_POTREBNA'
      | 'LOZINKA_NEISPRAVNA'
      | 'POVEZIVANJE_NEVALJANO',
    readonly httpStatus: number,
  ) {
    super(
      kod === 'LOZINKA_POTREBNA'
        ? 'Za povezivanje Google računa potrebna je trenutna lozinka.'
        : 'Google auth završetak više nije valjan.',
    );
    this.name = 'GreskaGoogleHandoffa';
  }
}

export interface UlazDovrsavanjaGoogleHandoffa {
  handoffToken: string;
  preglednikToken: string;
  trenutniSesijskiTokeni: readonly string[];
  lozinka?: string;
  kontrolneTocke?: {
    nakonProvjereLozinke?: () => void | Promise<void>;
  };
}

export interface RezultatGoogleHandoffa {
  tip: AuthIshodTip;
  sesija: IzdanaSesija | null;
  opozvanaSesijaId?: string;
}

function failureCallback(
  referencaId: string,
  tip: AuthIshodTip,
): { tip: AuthIshodTip; referencaVrsta: AuthReferencaVrsta; referencaId: string } {
  return {
    tip,
    referencaVrsta: 'igrac',
    referencaId,
  };
}

async function stvoriCallbackHandoff(
  tx: Tx,
  ulaz: UlazGoogleCallbacka,
  sada: Date,
  binding: {
    vrsta: 'gost' | 'registriran';
    sesijaId: string;
    igracId: string;
  },
  ishod: {
    tip: AuthIshodTip;
    referencaVrsta: AuthReferencaVrsta;
    referencaId: string;
    googleLink?: {
      providerSubject: string;
      email: string;
      authTimeAt: Date;
    } | null;
  },
) {
  return stvoriAuthHandoff(
    {
      preglednikToken: ulaz.preglednikToken,
      tipIshoda: ishod.tip,
      referencaVrsta: ishod.referencaVrsta,
      referencaId: ishod.referencaId,
      inicijalnaSesija: binding,
      googleLink: ishod.googleLink ?? null,
    },
    tx,
    sada,
  );
}

async function aktivanIgracPoId(id: string, tx: Tx) {
  const [igrac] = await tx
    .select({
      id: igraci.id,
      vrsta: igraci.vrsta,
      upravljac: igraci.upravljac,
      obrisanAt: igraci.obrisanAt,
      lozinkaHash: igraci.lozinkaHash,
      resetLozinkeVerzija: igraci.resetLozinkeVerzija,
    })
    .from(igraci)
    .where(eq(igraci.id, id))
    .limit(1);
  if (
    !igrac
    || igrac.obrisanAt
    || igrac.upravljac !== 'covjek'
    || (igrac.vrsta !== 'registriran' && igrac.vrsta !== 'admin')
  ) {
    return null;
  }
  return igrac;
}

export async function obradiGoogleCallback(
  ulaz: UlazGoogleCallbacka,
): Promise<RezultatGoogleCallbacka | null> {
  return baza.transaction(async (tx) => {
    await zakljucajAuthEmail(ulaz.claims.email, tx);
    await zakljucajProviderSubject('google', ulaz.claims.providerSubject, tx);
    await zakljucajAuthPreglednik(ulaz.preglednikToken, tx);

    const providerIdentitet = await pronadiPoProviderSubject(
      'google',
      ulaz.claims.providerSubject,
      tx,
    );
    const dodatniIgrac = providerIdentitet ? [providerIdentitet.igracId] : [];
    const binding = await zakljucajInicijalnuSesijuIIgrace(
      ulaz.oauth,
      tx,
      dodatniIgrac,
    );
    if (!binding) return null;
    if (!(await zakljucajPreuzetuOAuthTransakciju(
      ulaz.oauth,
      ulaz.preglednikToken,
      tx,
    ))) {
      return null;
    }
    const sada = new Date();

    if (ulaz.oauth.namjera === 'povezivanje') {
      if (
        !jeSvjezGoogleAuthTime(ulaz.claims.authTimeAt, sada)
        || (providerIdentitet && providerIdentitet.igracId !== binding.igracId)
      ) {
        const handoff = await stvoriCallbackHandoff(
          tx,
          ulaz,
          sada,
          binding,
          failureCallback(binding.igracId, 'istekao_ili_neuspjesan'),
        );
        return { tip: 'istekao_ili_neuspjesan', handoffToken: handoff.token };
      }

      const postojeciGoogle =
        await pronadiPoIgracuIProvideru(binding.igracId, 'google', tx);
      if (
        postojeciGoogle
        && postojeciGoogle.providerSubject !== ulaz.claims.providerSubject
      ) {
        const handoff = await stvoriCallbackHandoff(
          tx,
          ulaz,
          sada,
          binding,
          failureCallback(binding.igracId, 'istekao_ili_neuspjesan'),
        );
        return { tip: 'istekao_ili_neuspjesan', handoffToken: handoff.token };
      }

      const handoff = await stvoriCallbackHandoff(
        tx,
        ulaz,
        sada,
        binding,
        {
          tip: 'potrebno_povezivanje',
          referencaVrsta: 'igrac',
          referencaId: binding.igracId,
          googleLink: {
            providerSubject: ulaz.claims.providerSubject,
            email: ulaz.claims.email,
            authTimeAt: ulaz.claims.authTimeAt,
          },
        },
      );
      return { tip: 'potrebno_povezivanje', handoffToken: handoff.token };
    }

    if (providerIdentitet) {
      const cilj = await aktivanIgracPoId(providerIdentitet.igracId, tx);
      if (cilj) {
        const handoff = await stvoriCallbackHandoff(
          tx,
          ulaz,
          sada,
          binding,
          {
            tip: 'prijavljen',
            referencaVrsta: 'igrac',
            referencaId: cilj.id,
          },
        );
        return { tip: 'prijavljen', handoffToken: handoff.token };
      }
      const handoff = await stvoriCallbackHandoff(
        tx,
        ulaz,
        sada,
        binding,
        failureCallback(binding.igracId, 'istekao_ili_neuspjesan'),
      );
      return { tip: 'istekao_ili_neuspjesan', handoffToken: handoff.token };
    }

    const postojeciEmail =
      await pronadiIgracaPoAuthEmailu(ulaz.claims.email, tx);
    if (postojeciEmail) {
      const handoff = await stvoriCallbackHandoff(
        tx,
        ulaz,
        sada,
        binding,
        {
          tip: 'potrebno_povezivanje',
          referencaVrsta: 'igrac',
          referencaId: postojeciEmail.id,
        },
      );
      return { tip: 'potrebno_povezivanje', handoffToken: handoff.token };
    }

    if (!ulaz.novaRegistracijaOmogucena) {
      const handoff = await stvoriCallbackHandoff(
        tx,
        ulaz,
        sada,
        binding,
        failureCallback(binding.igracId, 'istekao_ili_neuspjesan'),
      );
      return { tip: 'istekao_ili_neuspjesan', handoffToken: handoff.token };
    }

    const emailPotvrdjen = jePouzdanGoogleEmail(
      ulaz.claims.email,
      ulaz.claims.hostedDomain,
    );
    const prihvatIzTransakcije = ulaz.oauth.namjera === 'registracija'
      && ulaz.oauth.potvrdaDob16
      && ulaz.oauth.uvjetiVerzija
      && ulaz.oauth.uvjetiPrihvaceniAt
      ? {
          potvrdaDob16: true,
          uvjetiVerzija: ulaz.oauth.uvjetiVerzija,
          uvjetiPrihvaceniAt: ulaz.oauth.uvjetiPrihvaceniAt,
        }
      : {};
    try {
      const pending = await stvoriRegistracijuNaCekanju(
        {
          preglednikToken: ulaz.preglednikToken,
          metoda: 'google',
          email: ulaz.claims.email,
          providerSubject: ulaz.claims.providerSubject,
          emailPotvrdjen,
          inicijalnaSesijaVrsta: binding.vrsta,
          inicijalnaSesijaId: binding.sesijaId,
          inicijalniIgracId: binding.igracId,
          ...prihvatIzTransakcije,
        },
        tx,
      );
      if (!pending.red) return null;
      const tip: AuthIshodTip = emailPotvrdjen
        ? 'potrebno_dovrsavanje_registracije'
        : 'potrebna_potvrda_emaila';
      const handoff = await stvoriCallbackHandoff(
        tx,
        ulaz,
        sada,
        binding,
        {
          tip,
          referencaVrsta: 'registracija_na_cekanju',
          referencaId: pending.red.id,
        },
      );
      return {
        tip,
        handoffToken: handoff.token,
        pendingId: pending.red.id,
        ...(pending.potvrdaEmailToken
          ? {
              emailZaPotvrdu: ulaz.claims.email,
              potvrdaEmailToken: pending.potvrdaEmailToken,
            }
          : {}),
      };
    } catch (greska) {
      if (
        greska instanceof EmailZauzetError
        || greska instanceof KonfliktVerificiranogPendinga
        || greska instanceof ResendCooldownError
        || greska instanceof ResendLimitError
        || greska instanceof InicijalnaSesijaNevaljanaError
      ) {
        const handoff = await stvoriCallbackHandoff(
          tx,
          ulaz,
          sada,
          binding,
          greska instanceof EmailZauzetError && greska.igracId
            ? {
                tip: 'potrebno_povezivanje',
                referencaVrsta: 'igrac',
                referencaId: greska.igracId,
              }
            : failureCallback(binding.igracId, 'istekao_ili_neuspjesan'),
        );
        return {
          tip:
            greska instanceof EmailZauzetError && greska.igracId
              ? 'potrebno_povezivanje'
              : 'istekao_ili_neuspjesan',
          handoffToken: handoff.token,
        };
      }
      throw greska;
    }
  });
}

/** Revalidira da stari callback još pripada posljednjem auth toku prije slanja cookieja. */
export async function jeAktivanGoogleCallback(
  ulaz: UlazProvjereGoogleCallbacka,
): Promise<boolean> {
  return baza.transaction(async (tx) => {
    await zakljucajAuthPreglednik(ulaz.preglednikToken, tx);
    const sada = new Date();
    const preglednikHash = hashirajOpaqueToken(ulaz.preglednikToken);
    const [handoff] = await tx
      .select({
        id: autentikacijskiHandoff.id,
        tipIshoda: autentikacijskiHandoff.tipIshoda,
        referencaVrsta: autentikacijskiHandoff.referencaVrsta,
        referencaId: autentikacijskiHandoff.referencaId,
      })
      .from(autentikacijskiHandoff)
      .where(
        and(
          eq(
            autentikacijskiHandoff.tokenHash,
            hashirajOpaqueToken(ulaz.handoffToken),
          ),
          eq(autentikacijskiHandoff.preglednikHash, preglednikHash),
          eq(autentikacijskiHandoff.tipIshoda, ulaz.tip),
          gt(autentikacijskiHandoff.istice, sada),
          isNull(autentikacijskiHandoff.potrosenoAt),
        ),
      )
      .limit(1);
    if (!handoff) return false;

    if (!ulaz.pendingId) {
      return handoff.referencaVrsta !== 'registracija_na_cekanju';
    }
    if (handoff.referencaVrsta !== 'registracija_na_cekanju') return false;

    const [pending] = await tx
      .select({ id: registracijeNaCekanju.id })
      .from(registracijeNaCekanju)
      .where(
        and(
          eq(registracijeNaCekanju.id, ulaz.pendingId),
          eq(registracijeNaCekanju.preglednikHash, preglednikHash),
          eq(registracijeNaCekanju.status, 'aktivna'),
          gt(registracijeNaCekanju.istice, sada),
          isNull(registracijeNaCekanju.potrosenoAt),
        ),
      )
      .limit(1);
    return Boolean(pending && pending.id === handoff.referencaId);
  });
}

function provjeriTokeniSesije(
  tokeni: readonly string[],
  tokenHash: string,
): void {
  if (
    tokeni.length === 0
    || tokeni.some((token) => !podudaraSeHashSesijskogTokena(token, tokenHash))
  ) {
    throw new GreskaGoogleHandoffa('HANDOFF_NEVALJAN', 409);
  }
}

function procijeniLinkingProof(handoff: typeof autentikacijskiHandoff.$inferSelect) {
  if (
    handoff.tipIshoda !== 'potrebno_povezivanje'
    || handoff.referencaVrsta !== 'igrac'
    || !handoff.googleProviderSubject
    || !handoff.googleEmail
    || handoff.googleEmailPotvrdjen !== true
    || !handoff.googleAuthTimeAt
  ) {
    return null;
  }
  return {
    providerSubject: handoff.googleProviderSubject,
    email: handoff.googleEmail,
    authTimeAt: handoff.googleAuthTimeAt,
  };
}

export async function dovrsiGoogleHandoff(
  ulaz: UlazDovrsavanjaGoogleHandoffa,
): Promise<RezultatGoogleHandoffa> {
  const sadaPregleda = new Date();
  const [handoff] = await baza
    .select()
    .from(autentikacijskiHandoff)
    .where(
      and(
        eq(
          autentikacijskiHandoff.tokenHash,
          hashirajOpaqueToken(ulaz.handoffToken),
        ),
        eq(
          autentikacijskiHandoff.preglednikHash,
          hashirajOpaqueToken(ulaz.preglednikToken),
        ),
        gt(autentikacijskiHandoff.istice, sadaPregleda),
        isNull(autentikacijskiHandoff.potrosenoAt),
      ),
    )
    .limit(1);
  if (
    !handoff
    || !handoff.inicijalnaSesijaVrsta
    || !handoff.inicijalnaSesijaId
    || !handoff.inicijalniIgracId
  ) {
    throw new GreskaGoogleHandoffa('HANDOFF_NEVALJAN', 409);
  }
  const inicijalnaSesija = {
    vrsta: handoff.inicijalnaSesijaVrsta,
    sesijaId: handoff.inicijalnaSesijaId,
    igracId: handoff.inicijalniIgracId,
  };

  const proof = procijeniLinkingProof(handoff);
  let lozinkaSnapshot: {
    lozinkaHash: string | null;
    resetLozinkeVerzija: number;
  } | null = null;
  if (proof) {
    if (!jeSvjezGoogleAuthTime(proof.authTimeAt)) {
      throw new GreskaGoogleHandoffa('POVEZIVANJE_NEVALJANO', 409);
    }
    const postojeciIdentitet =
      await pronadiPoIgracuIProvideru(
        inicijalnaSesija.igracId,
        'google',
      );
    const [igrac] = await baza
      .select({
        id: igraci.id,
        lozinkaHash: igraci.lozinkaHash,
        resetLozinkeVerzija: igraci.resetLozinkeVerzija,
      })
      .from(igraci)
      .where(eq(igraci.id, inicijalnaSesija.igracId))
      .limit(1);
    if (!igrac || igrac.id !== handoff.referencaId) {
      throw new GreskaGoogleHandoffa('HANDOFF_NEVALJAN', 409);
    }
    lozinkaSnapshot = {
      lozinkaHash: igrac.lozinkaHash,
      resetLozinkeVerzija: igrac.resetLozinkeVerzija,
    };
    const jeRecentReauthIstogProvidera =
      postojeciIdentitet?.providerSubject === proof.providerSubject;
    if (igrac.lozinkaHash && !jeRecentReauthIstogProvidera) {
      if (!ulaz.lozinka) {
        throw new GreskaGoogleHandoffa('LOZINKA_POTREBNA', 401);
      }
      const ispravna = await argonVerify(igrac.lozinkaHash, ulaz.lozinka);
      if (!ispravna) {
        throw new GreskaGoogleHandoffa('LOZINKA_NEISPRAVNA', 401);
      }
    }
    await ulaz.kontrolneTocke?.nakonProvjereLozinke?.();
  }

  return baza.transaction(async (tx) => {
    const dodatniIgrac =
      handoff.referencaVrsta === 'igrac'
      && handoff.tipIshoda === 'prijavljen'
        ? [handoff.referencaId]
        : [];
    if (proof) {
      await zakljucajAuthEmail(proof.email, tx);
      await zakljucajProviderSubject(
        'google',
        proof.providerSubject,
        tx,
      );
    }
    await zakljucajAuthPreglednik(ulaz.preglednikToken, tx);
    const binding = await zakljucajInicijalnuSesijuIIgrace(
      {
        inicijalnaSesijaVrsta: inicijalnaSesija.vrsta,
        inicijalnaSesijaId: inicijalnaSesija.sesijaId,
        inicijalniIgracId: inicijalnaSesija.igracId,
      },
      tx,
      dodatniIgrac,
    );
    if (!binding) {
      throw new GreskaGoogleHandoffa('HANDOFF_NEVALJAN', 409);
    }
    provjeriTokeniSesije(ulaz.trenutniSesijskiTokeni, binding.tokenHash);

    const sada = new Date();
    const zakljucani = await zakljucajAuthHandoffPoTokenu(
      ulaz.handoffToken,
      ulaz.preglednikToken,
      tx,
      sada,
    );
    if (!zakljucani || zakljucani.id !== handoff.id) {
      throw new GreskaGoogleHandoffa('HANDOFF_NEVALJAN', 409);
    }

    if (proof) {
      const trenutanIgrac = await aktivanIgracPoId(binding.igracId, tx);
      if (
        !trenutanIgrac
        || trenutanIgrac.id !== handoff.referencaId
        || !lozinkaSnapshot
        || trenutanIgrac.lozinkaHash !== lozinkaSnapshot.lozinkaHash
        || trenutanIgrac.resetLozinkeVerzija
          !== lozinkaSnapshot.resetLozinkeVerzija
        || !jeSvjezGoogleAuthTime(proof.authTimeAt, sada)
      ) {
        throw new GreskaGoogleHandoffa('POVEZIVANJE_NEVALJANO', 409);
      }
      const poSubjectu = await pronadiPoProviderSubject(
        'google',
        proof.providerSubject,
        tx,
      );
      const zaIgraca =
        await pronadiPoIgracuIProvideru(binding.igracId, 'google', tx);
      if (
        (poSubjectu && poSubjectu.igracId !== binding.igracId)
        || (zaIgraca && zaIgraca.providerSubject !== proof.providerSubject)
      ) {
        throw new GreskaGoogleHandoffa('POVEZIVANJE_NEVALJANO', 409);
      }
      if (!poSubjectu) {
        const drugiEmail =
          await pronadiIgracaPoAuthEmailu(proof.email, tx, binding.igracId);
        const aktivniPending =
          await pronadiAktivnuRegistracijuPoEmailu(proof.email, tx, sada);
        if (drugiEmail || aktivniPending) {
          throw new GreskaGoogleHandoffa('POVEZIVANJE_NEVALJANO', 409);
        }
        try {
          await poveziProviderIdentitet(
            binding.igracId,
            'google',
            proof.providerSubject,
            tx,
          );
        } catch (greska) {
          if (jeUniqueViolacijaProviderIdentiteta(greska)) {
            throw new GreskaGoogleHandoffa('POVEZIVANJE_NEVALJANO', 409);
          }
          throw greska;
        }
      }
      const potroseno = await potrosiZakljucaniAuthHandoff(
        handoff.id,
        tx,
        sada,
      );
      if (!potroseno) {
        throw new GreskaGoogleHandoffa('HANDOFF_NEVALJAN', 409);
      }
      const sesija = await izdajSesiju(binding.igracId, {
        tx,
        opozoviSesijuId: binding.sesijaId,
        googleReauthAt: proof.authTimeAt,
      });
      return {
        tip: handoff.tipIshoda as AuthIshodTip,
        sesija,
        opozvanaSesijaId: binding.sesijaId,
      };
    }

    if (handoff.tipIshoda === 'prijavljen') {
      if (handoff.referencaVrsta !== 'igrac') {
        throw new GreskaGoogleHandoffa('HANDOFF_NEVALJAN', 409);
      }
      const cilj = await aktivanIgracPoId(handoff.referencaId, tx);
      if (!cilj) {
        throw new GreskaGoogleHandoffa('HANDOFF_NEVALJAN', 409);
      }
      const potroseno = await potrosiZakljucaniAuthHandoff(
        handoff.id,
        tx,
        sada,
      );
      if (!potroseno) {
        throw new GreskaGoogleHandoffa('HANDOFF_NEVALJAN', 409);
      }
      const opozoviSesijuId =
        binding.igracId === cilj.id ? binding.sesijaId : undefined;
      const sesija = await izdajSesiju(cilj.id, {
        tx,
        opozoviSesijuId,
      });
      return {
        tip: handoff.tipIshoda as AuthIshodTip,
        sesija,
        ...(opozoviSesijuId ? { opozvanaSesijaId: opozoviSesijuId } : {}),
      };
    }

    const potroseno = await potrosiZakljucaniAuthHandoff(
      handoff.id,
      tx,
      sada,
    );
    if (!potroseno) {
      throw new GreskaGoogleHandoffa('HANDOFF_NEVALJAN', 409);
    }
    return {
      tip: handoff.tipIshoda as AuthIshodTip,
      sesija: null,
    };
  });
}
