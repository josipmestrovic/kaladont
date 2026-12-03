import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { baza } from '../baza/klijent.js';
import { autentikacijskiHandoff, igraci } from '../baza/shema.js';
import { jeDopustenOrigin, type Okruzenje } from '../sigurnost/origin.js';
import {
  dohvatiSveSesijskeTokene,
  odrediJednuAktivnuSesiju,
  razrijesiSveSesijeZahtjeva,
} from './autentikacija.js';
import {
  potrosiZakljucaniAuthHandoff,
  stvoriAuthHandoff,
  zakljucajAuthHandoffPoTokenu,
} from './auth-handoff.js';
import type { AuthIshodTip } from './auth-ishodi.js';
import { zakljucajAuthPreglednik } from './auth-tok-preglednika.js';
import {
  dohvatiHandoffToken,
  dohvatiPreglednikToken,
  obrisiHandoffKolacic,
  osigurajPreglednikToken,
  postaviHandoffKolacic,
  postaviPreglednikKolacic,
  postaviSesijskiKolacic,
} from './kolacici.js';
import {
  dohvatiOAuthTransakciju,
  jeSiguranPovratniPut,
  potrosiOAuthTransakciju,
  revalidirajBindingOAuth,
  stvoriOAuthTransakciju,
} from './oauth-transakcije.js';
import {
  zakljucajInicijalnuSesiju,
  zakljucajInicijalnuSesijuIIgrace,
} from './inicijalna-sesija.js';
import {
  pronadiPoIgracuIProvideru,
  pronadiPoProviderSubject,
  zakljucajProviderSubject,
} from './provider-identiteti.js';
import {
  izdajSesiju,
  podudaraSeHashSesijskogTokena,
} from './sesije.js';
import {
  GoogleOidcGreska,
  izgradiGoogleCallbackUrl,
  type GoogleOidcKlijent,
  type GoogleNamjera,
} from './google-oidc.js';
import type { OpcijeAuthRateLimita } from './rute.js';
import { hashirajOpaqueToken } from './opaque-tokeni.js';

const ShemaPocetka = z.object({
  namjera: z.enum(['prijava', 'registracija', 'povezivanje']),
  povratniPut: z
    .string()
    .min(1)
    .max(300)
    .refine(jeSiguranPovratniPut, 'Neispravan povratni put.')
    .default('/'),
});

const ShemaCallbacka = z
  .object({
    state: z.string().min(1),
    code: z.string().min(1).optional(),
    error: z.string().min(1).optional(),
  })
  .refine((podaci) => Boolean(podaci.code) !== Boolean(podaci.error), {
    message: 'OAuth odgovor nije potpun.',
  });

const ShemaHandoffa = z.object({
  lozinka: z.string().min(1).optional(),
});

export interface OpcijeGoogleRute {
  omogucen: boolean;
  novaRegistracijaOmogucena: boolean;
  javnaAdresa: URL;
  okruzenje: Okruzenje;
  authRateLimit: OpcijeAuthRateLimita;
  dohvatiOidcKlijent: () => Promise<GoogleOidcKlijent>;
}

function jeIstiOrigin(zahtjev: FastifyRequest, opcije: OpcijeGoogleRute): boolean {
  const origin = zahtjev.headers.origin;
  if (origin && !jeDopustenOrigin(opcije.okruzenje, origin, opcije.javnaAdresa.origin)) {
    return false;
  }
  const fetchSite = zahtjev.headers['sec-fetch-site'];
  return typeof fetchSite !== 'string' || fetchSite === 'same-origin';
}

function preusmjeriNaPovrat(
  odgovor: FastifyReply,
  povratniPut: string,
  greska = false,
): FastifyReply {
  const put = new URL('/autentikacija/google', 'https://kaladont.local');
  put.searchParams.set('nastavak', povratniPut);
  if (greska) put.searchParams.set('greska', 'google-auth');
  odgovor.header('Cache-Control', 'no-store');
  odgovor.header('Referrer-Policy', 'no-referrer');
  return odgovor.redirect(`${put.pathname}${put.search}`, 303);
}

async function stvoriFailureHandoff(
  oauth: NonNullable<Awaited<ReturnType<typeof dohvatiOAuthTransakciju>>>,
  preglednikToken: string,
  stateToken: string,
): Promise<{ token: string; povratniPut: string } | null> {
  return baza.transaction(async (tx) => {
    await zakljucajAuthPreglednik(preglednikToken, tx);
    const binding = await zakljucajInicijalnuSesiju(oauth, tx);
    if (!binding) return null;

    const sada = new Date();
    const potroseno = await potrosiOAuthTransakciju({
      stateToken,
      preglednikToken,
      namjera: oauth.namjera as GoogleNamjera,
      izvrsitelj: tx,
      sada,
    });
    if (!potroseno || potroseno.id !== oauth.id) return null;

    const handoff = await stvoriAuthHandoff(
      {
        preglednikToken,
        tipIshoda: 'istekao_ili_neuspjesan',
        referencaVrsta: 'igrac',
        referencaId: binding.igracId,
        inicijalnaSesija: binding,
      },
      tx,
      sada,
    );
    return { token: handoff.token, povratniPut: oauth.povratniPut };
  });
}

async function aktivanIgracZaHandoff(
  igracId: string,
  tx: Parameters<Parameters<typeof baza.transaction>[0]>[0],
) {
  const [igrac] = await tx
    .select({ id: igraci.id, vrsta: igraci.vrsta, upravljac: igraci.upravljac, obrisanAt: igraci.obrisanAt })
    .from(igraci)
    .where(eq(igraci.id, igracId))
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

export async function registrirajGoogleRute(
  app: FastifyInstance,
  opcije: OpcijeGoogleRute,
): Promise<void> {
  const ogranicenje = {
    max: opcije.authRateLimit.maxPokusaja ?? 10,
    timeWindow: opcije.authRateLimit.vremenskiProzor ?? '15 minutes',
  };

  const zahtijevajGoogleFlag = async (_zahtjev: FastifyRequest, odgovor: FastifyReply) => {
    if (!opcije.omogucen) {
      return odgovor.code(404).send({ ok: false, greska: 'Nije pronađeno.' });
    }
  };

  const zahtijevajIstiOrigin = async (zahtjev: FastifyRequest, odgovor: FastifyReply) => {
    if (!jeIstiOrigin(zahtjev, opcije)) {
      return odgovor.code(403).send({ ok: false, kod: 'NEVALJAN_ORIGIN', greska: 'Zahtjev nije dopušten.' });
    }
    if (!String(zahtjev.headers['content-type'] ?? '').startsWith('application/json')) {
      return odgovor.code(415).send({
        ok: false,
        kod: 'NEVALJAN_CONTENT_TYPE',
        greska: 'Zahtjev mora koristiti application/json.',
      });
    }
  };

  app.post(
    '/racuni/google/pocetak',
    {
      preHandler: [zahtijevajGoogleFlag, zahtijevajIstiOrigin],
      ...(opcije.authRateLimit.omogucen ? { config: { rateLimit: ogranicenje } } : {}),
    },
    async (zahtjev, odgovor) => {
      const parsed = ShemaPocetka.safeParse(zahtjev.body);
      if (!parsed.success) {
        return odgovor.code(400).send({ ok: false, greska: 'Neispravni Google auth podaci.' });
      }

      const sesijeZahtjeva = await razrijesiSveSesijeZahtjeva(zahtjev);
      const identitet = odrediJednuAktivnuSesiju(sesijeZahtjeva);
      if (!identitet) {
        return odgovor.code(409).send({
          ok: false,
          kod: 'SESIJA_NEVALJANA',
          greska: 'Aktivni identitet nije jednoznačan. Osvježi prijavu i pokušaj ponovno.',
        });
      }

      const namjera = parsed.data.namjera as GoogleNamjera;
      const gostStart = identitet.igrac.vrsta === 'gost';
      if (
        (namjera === 'prijava' || namjera === 'registracija')
        && !gostStart
      ) {
        return odgovor.code(409).send({
          ok: false,
          kod: 'AKTIVAN_DRUGI_RACUN',
          greska: 'Za prijavu ili registraciju prvo se odjavi s trenutnog računa.',
        });
      }
      if (namjera === 'povezivanje' && gostStart) {
        return odgovor.code(401).send({
          ok: false,
          kod: 'POTREBNA_PRIJAVA',
          greska: 'Za povezivanje Google računa potrebna je prijava.',
        });
      }

      const preglednikToken = osigurajPreglednikToken(zahtjev);
      const inicijalnaVrsta = gostStart ? 'gost' as const : 'registriran' as const;
      const oauth = await stvoriOAuthTransakciju({
        preglednikToken,
        namjera,
        inicijalnaSesijaVrsta: inicijalnaVrsta,
        inicijalnaSesijaId: identitet.sesija.id,
        inicijalniIgracId: identitet.igrac.id,
        povratniPut: parsed.data.povratniPut,
      });

      try {
        const klijent = await opcije.dohvatiOidcKlijent();
        const preusmjeriNa = await klijent.izgradiAutorizacijskiUrl({
          stateToken: oauth.stateToken,
          nonce: oauth.red.nonce,
          pkceVerifier: oauth.red.pkceVerifier,
          namjera,
        });
        postaviPreglednikKolacic(odgovor, preglednikToken);
        odgovor.header('Cache-Control', 'no-store');
        return { ok: true, preusmjeriNa: preusmjeriNa.toString() };
      } catch (greska) {
        zahtjev.log.error(
          { kod: greska instanceof GoogleOidcGreska ? greska.kod : 'GOOGLE_NEPOZNATO' },
          'Google OIDC start nije uspio',
        );
        return odgovor.code(503).send({
          ok: false,
          kod: 'GOOGLE_NEDOSTUPAN',
          greska: 'Google prijava trenutačno nije dostupna.',
        });
      }
    },
  );

  app.get<{ Querystring: { state?: string; code?: string; error?: string } }>(
    '/racuni/google/callback',
    { config: { rateLimit: opcije.authRateLimit.omogucen ? ogranicenje : false } },
    async (zahtjev, odgovor) => {
      const parsed = ShemaCallbacka.safeParse(zahtjev.query);
      const preglednikToken = dohvatiPreglednikToken(zahtjev);
      odgovor.header('Cache-Control', 'no-store');
      odgovor.header('Referrer-Policy', 'no-referrer');
      if (!opcije.omogucen || !parsed.success || !preglednikToken) {
        return preusmjeriNaPovrat(odgovor, '/', true);
      }

      const { state, code } = parsed.data;
      const oauth = await dohvatiOAuthTransakciju(state, preglednikToken);
      if (!oauth) return preusmjeriNaPovrat(odgovor, '/', true);
      if (!(await revalidirajBindingOAuth(oauth))) {
        return preusmjeriNaPovrat(odgovor, oauth.povratniPut, true);
      }

      if (!code) {
        const neuspjeh = await stvoriFailureHandoff(oauth, preglednikToken, state);
        if (neuspjeh) postaviHandoffKolacic(odgovor, neuspjeh.token);
        return preusmjeriNaPovrat(odgovor, neuspjeh?.povratniPut ?? oauth.povratniPut, true);
      }

      let claims: Awaited<ReturnType<GoogleOidcKlijent['potvrdiPovratak']>>;
      try {
        const klijent = await opcije.dohvatiOidcKlijent();
        const callbackUrl = izgradiGoogleCallbackUrl(
          new URL(zahtjev.url, opcije.javnaAdresa),
          opcije.javnaAdresa,
        );
        claims = await klijent.potvrdiPovratak({
          stateToken: state,
          nonce: oauth.nonce,
          pkceVerifier: oauth.pkceVerifier,
          namjera: oauth.namjera as GoogleNamjera,
          callbackUrl,
        });
      } catch (greska) {
        if (greska instanceof GoogleOidcGreska && greska.potrosiState) {
          const neuspjeh = await stvoriFailureHandoff(oauth, preglednikToken, state);
          if (neuspjeh) postaviHandoffKolacic(odgovor, neuspjeh.token);
        }
        zahtjev.log.warn(
          { kod: greska instanceof GoogleOidcGreska ? greska.kod : 'GOOGLE_NEPOZNATO' },
          'Google OIDC callback nije potvrđen',
        );
        return preusmjeriNaPovrat(odgovor, oauth.povratniPut, true);
      }

      const ishod = await baza.transaction(async (tx) => {
        await zakljucajProviderSubject('google', claims.providerSubject, tx);
        await zakljucajAuthPreglednik(preglednikToken, tx);
        const providerIdentitet = await pronadiPoProviderSubject(
          'google',
          claims.providerSubject,
          tx,
        );
        const dodatniIgrac = providerIdentitet ? [providerIdentitet.igracId] : [];
        const binding = await zakljucajInicijalnuSesijuIIgrace(oauth, tx, dodatniIgrac);
        if (!binding) return null;

        const sada = new Date();
        const potroseno = await potrosiOAuthTransakciju({
          stateToken: state,
          preglednikToken,
          namjera: oauth.namjera as GoogleNamjera,
          izvrsitelj: tx,
          sada,
        });
        if (!potroseno || potroseno.id !== oauth.id) return null;

        const namjera = oauth.namjera as GoogleNamjera;
        let tipIshoda: AuthIshodTip = 'istekao_ili_neuspjesan';
        let referencaId = binding.igracId;

        if (namjera === 'povezivanje') {
          if (
            providerIdentitet
            && providerIdentitet.igracId !== binding.igracId
          ) {
            tipIshoda = 'istekao_ili_neuspjesan';
          } else {
            const postojeciGoogle = await pronadiPoIgracuIProvideru(binding.igracId, 'google', tx);
            if (!postojeciGoogle || postojeciGoogle.providerSubject === claims.providerSubject) {
              tipIshoda = 'potrebno_povezivanje';
              referencaId = binding.igracId;
            }
          }
        } else if (providerIdentitet) {
          const cilj = await tx
            .select({ id: igraci.id, vrsta: igraci.vrsta, upravljac: igraci.upravljac, obrisanAt: igraci.obrisanAt })
            .from(igraci)
            .where(eq(igraci.id, providerIdentitet.igracId))
            .limit(1);
          const igrac = cilj[0];
          if (
            igrac
            && !igrac.obrisanAt
            && igrac.upravljac === 'covjek'
            && (igrac.vrsta === 'registriran' || igrac.vrsta === 'admin')
          ) {
            tipIshoda = 'prijavljen';
            referencaId = igrac.id;
          }
        }

        const handoff = await stvoriAuthHandoff(
          {
            preglednikToken,
            tipIshoda,
            referencaVrsta: 'igrac',
            referencaId,
            inicijalnaSesija: binding,
            googleLink:
              tipIshoda === 'potrebno_povezivanje'
                && claims.authTimeAt
                ? {
                    providerSubject: claims.providerSubject,
                    email: claims.email,
                    authTimeAt: claims.authTimeAt,
                  }
                : null,
          },
          tx,
          sada,
        );
        return { token: handoff.token, povratniPut: oauth.povratniPut };
      });

      if (!ishod) return preusmjeriNaPovrat(odgovor, oauth.povratniPut, true);
      postaviHandoffKolacic(odgovor, ishod.token);
      return preusmjeriNaPovrat(odgovor, ishod.povratniPut);
    },
  );

  app.post(
    '/racuni/auth/handoff',
    {
      preHandler: zahtijevajIstiOrigin,
      ...(opcije.authRateLimit.omogucen ? { config: { rateLimit: ogranicenje } } : {}),
    },
    async (zahtjev, odgovor) => {
      odgovor.header('Cache-Control', 'no-store');
      odgovor.header('Referrer-Policy', 'no-referrer');
      const parsed = ShemaHandoffa.safeParse(zahtjev.body ?? {});
      if (!parsed.success) {
        return odgovor.code(400).send({ ok: false, greska: 'Neispravni handoff zahtjev.' });
      }
      const handoffToken = dohvatiHandoffToken(zahtjev);
      const preglednikToken = dohvatiPreglednikToken(zahtjev);
      if (!handoffToken || !preglednikToken) {
        return odgovor.code(400).send({ ok: false, greska: 'Handoff više nije valjan.' });
      }

      const pregled = await baza
        .select()
        .from(autentikacijskiHandoff)
        .where(
          and(
            eq(autentikacijskiHandoff.tokenHash, hashirajOpaqueToken(handoffToken)),
            eq(autentikacijskiHandoff.preglednikHash, hashirajOpaqueToken(preglednikToken)),
            gt(autentikacijskiHandoff.istice, new Date()),
            isNull(autentikacijskiHandoff.potrosenoAt),
          ),
        )
        .limit(1);
      const handoff = pregled[0];
      if (!handoff) {
        obrisiHandoffKolacic(odgovor);
        return odgovor.code(400).send({ ok: false, greska: 'Handoff više nije valjan.' });
      }
      if (
        !handoff.inicijalnaSesijaVrsta
        || !handoff.inicijalnaSesijaId
        || !handoff.inicijalniIgracId
      ) {
        obrisiHandoffKolacic(odgovor);
        return odgovor.code(400).send({ ok: false, greska: 'Handoff nije vezan uz valjanu sesiju.' });
      }
      const snimakHandoffa = {
        inicijalnaSesijaVrsta: handoff.inicijalnaSesijaVrsta,
        inicijalnaSesijaId: handoff.inicijalnaSesijaId,
        inicijalniIgracId: handoff.inicijalniIgracId,
      };

      const rezultat = await baza.transaction(async (tx) => {
        await zakljucajAuthPreglednik(preglednikToken, tx);
        const dodatniIgrac =
          handoff.tipIshoda === 'prijavljen' && handoff.referencaId
            ? [handoff.referencaId]
            : [];
        const binding = await zakljucajInicijalnuSesijuIIgrace(snimakHandoffa, tx, dodatniIgrac);
        if (!binding) return null;

        const trenutniTokeni = dohvatiSveSesijskeTokene(zahtjev);
        if (
          trenutniTokeni.length === 0
          || trenutniTokeni.some((token) => !podudaraSeHashSesijskogTokena(token, binding.tokenHash))
        ) {
          return null;
        }

        const sada = new Date();
        const zakljucani = await zakljucajAuthHandoffPoTokenu(
          handoffToken,
          preglednikToken,
          tx,
          sada,
        );
        if (!zakljucani || zakljucani.id !== handoff.id) return null;

        if (handoff.tipIshoda === 'prijavljen') {
          const cilj = await aktivanIgracZaHandoff(handoff.referencaId, tx);
          if (!cilj) return null;
          const potroseno = await potrosiZakljucaniAuthHandoff(handoff.id, tx, sada);
          if (!potroseno) return null;
          const sesija = await izdajSesiju(cilj.id, {
            tx,
            opozoviSesijuId: binding.igracId === cilj.id ? binding.sesijaId : undefined,
          });
          return { tip: handoff.tipIshoda, sesija };
        }

        const potroseno = await potrosiZakljucaniAuthHandoff(handoff.id, tx, sada);
        if (!potroseno) return null;
        return { tip: handoff.tipIshoda, sesija: null };
      });

      obrisiHandoffKolacic(odgovor);
      if (!rezultat) {
        return odgovor.code(409).send({
          ok: false,
          kod: 'HANDOFF_NIJE_VALJAN',
          greska: 'Auth završetak više nije valjan. Pokreni postupak ponovno.',
        });
      }
      if (rezultat.sesija) {
        postaviSesijskiKolacic(odgovor, rezultat.sesija.token);
        return {
          ok: true,
          tip: rezultat.tip,
          sesijskiToken: rezultat.sesija.token,
        };
      }
      return { ok: true, tip: rezultat.tip };
    },
  );
}
