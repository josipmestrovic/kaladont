import Fastify, { type FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { eq, inArray, sql } from 'drizzle-orm';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import { Server as SocketIoServer, type Socket } from 'socket.io';
import {
  validirajAvatarConfig,
  ZADANI_AVATAR_CONFIG,
  type AvatarConfigV1,
  type DogadajiKlijentPoslužitelj,
  type DogadajiPosluziteljKlijent,
  type GoalProgressIzazova,
  type KodRazlogaVeze,
  type StanjePartije,
} from 'zajednicko';
import { registrirajRuteGeneriranihAvatara } from './avatar/rute.js';
import { CACHE_NEVERZIONIRANIH_ASETA, razrijesiPutanjuUnutarKorijena } from './sigurnost/staticki-aseti.js';
import { ucitajRjecnik } from './rjecnik/ucitaj.js';
import {
  jeValjaniToken,
  razrijesiIdentitet,
  revalidirajSocketSesiju,
  RegistarVeza,
} from './identitet/identitet.js';
import { registrirajRedCekanja } from './red/servis-reda.js';
import { registrirajPrivatneSobe } from './soba/servis-soba.js';
import { osvjeziProsjekCekanja } from './red/prosjek-cekanja.js';
import { stvoriUpraviteljPartija } from './igra/motor-partije.js';
import {
  registrirajRacuneRute,
  registrirajStariLinkPotvrdeEmaila,
  type OpcijeAuthRateLimita,
} from './racuni/rute.js';
import { registrirajOnboardingRegistracijeRute } from './racuni/registracija-onboarding-rute.js';
import { registrirajGoogleRute } from './racuni/google-rute.js';
import {
  stvoriGoogleOidcKlijent,
  jeGoogleCallbackPutanja,
  type GoogleOidcKlijent,
} from './racuni/google-oidc.js';
import { registrirajProfilRute } from './profil/rute.js';
import { registrirajNaslovnicaRute } from './naslovnica/rute.js';
import { registrirajLjestviceRute } from './ljestvice/rute.js';
import { registrirajMisijeRute } from './misije/rute.js';
import { registrirajDostignucaRute } from './dostignuca/rute.js';
import { postaviVezeZaObavijestiDostignuca, emitirajNovostiDostignuca } from './dostignuca/obavijesti.js';
import { registrirajSanducicRute } from './sanducic/rute.js';
import { postaviVezeZaSanducic } from './sanducic/servis.js';
import { ocistiStareSanducicPoruke } from './sanducic/ciscenje.js';
import { obradiNeobradeneTop10Dokaze } from './dostignuca/top10.js';
import { registrirajPrijaveRute } from './prijave/rute.js';
import { registrirajAdminRute } from './admin/rute.js';
import { spremiTrajnePostavkeBotova, ucitajTrajnePostavkeBotova } from './bot/trajne-postavke.js';
import { stvoriNoveBotove } from './bot/servis-identiteta.js';
import { registrirajRjecnikRute } from './rjecnik/rute.js';
import { registrirajPovratneInformacijeRute } from './povratne-informacije/rute.js';
import { konfiguracija } from './konfiguracija.js';
import { baza } from './baza/klijent.js';
import {
  jeDopustenOrigin,
  jePouzdaniProxy,
  stvoriCorsOrigin,
  type Okruzenje,
} from './sigurnost/origin.js';
import type { PostavkeMotoraPartije } from './igra/motor-partije.js';
import { BotKontroler } from './bot/kontroler.js';
import { ucitajKonfiguracijuBota } from './bot/konfiguracija-bota.js';
import {
  razrijesiJavnuBrzu,
  snimkaBotAnalitikeIzRazrijesenog,
} from './bot/profili-bota.js';
import { BotDebugPretplate } from './bot/bot-debug-pretplata.js';
import { pragoviPopuneZaOkruzenje } from './red/raspored-popune.js';
import { FondBotova, ucitajIdentiteteBotova } from './bot/fond.js';
import { registrirajTrening } from './trening/servis-treninga.js';
import { registrirajTutorial } from './tutorial/servis-tutoriala.js';
import { registrirajTutorialAnalitikaRute } from './analitika/tutorial-rute.js';
import { registrirajIzazoviRute } from './izazovi/rute.js';
import { registrirajTreningRute } from './trening/rute.js';
import { registrirajIzazovSocket } from './izazovi/socket.js';
import { ocistiStareGostIzazove, oznaciNedovrsenePokusajeTehnickimPrekidom } from './izazovi/pohrana.js';
import { ocistiMisijeNeaktivnihGostiju, ocistiStareGostMetrikeMisija } from './misije/ciscenje-gosta.js';
import { ocistiStarePokusajeIzazova } from './izazovi/analitika.js';
import { stvoriVoditeljIzazova, type IshodKrajaIzazova } from './izazovi/voditelj.js';
import type { SettlementIzazova } from './izazovi/obracun.js';
import { dohvatiIpKlijenta, jeDopustenaTestnaIp, OgranicivacDogadaja, type PostavkeSocketOgranicenja } from './sigurnost/socket-ogranicenja.js';
import { obradiLeaseStaginga, type LeaseStaginga } from './sigurnost/staging-opterecenja.js';
import type { ZapisSocketHandlerGreske } from './sigurnost/socket-handler.js';
import { ponistiPartijeUTijekuUBazi } from './igra/upis-partije.js';
import { ocistiIstekleNepotvrdjeneRacune } from './racuni/ciscenje-nepotvrdjenih.js';
import { ocistiIstekleAuthZapise } from './racuni/auth-ciscenje.js';
import { botovi, igraci, izmjeneBotova, nizoviPobjedaIgraca, sesije } from './baza/shema.js';
import { pretplatiSeNaOpozivSesije } from './racuni/sesija-opozivi.js';
import { omotajSocketHandler } from './sigurnost/socket-handler.js';
import { MetrikeNadzora } from './nadzor/metrike.js';
import { AlarmiNadzora } from './nadzor/alarmi.js';
import { pokusajPoslatiEmail } from './email.js';
import {
  imaValjanPristupCookie,
  postavkeStagingPristupa,
  registrirajStagingPristup,
} from './sigurnost/staging-pristup.js';

export const MAX_SOCKET_PORUKA_BAJTOVA = 16 * 1024;
const INTERVAL_REVALIDACIJE_SESIJE_MS = 5_000;

const ShemaAvatarAzuriraj = z.object({
  avatarConfig: z.custom<AvatarConfigV1>(validirajAvatarConfig),
  avatarRevision: z.number().int().nonnegative().safe(),
  avatarSlikaHash: z.string().regex(/^[a-f0-9]{64}$/).nullable().optional(),
}).strict();

export interface PodaciSocketa {
  igracId: string;
  authGeneracija?: string;
  sesijaId?: string;
  sesijaIsticeAt?: Date;
  sesijaOpozvana?: boolean;
  vrsta: 'gost' | 'registriran' | 'admin';
  nadimak: string;
  avatarId: number;
  avatarConfig: AvatarConfigV1 | null;
  avatarRevision: number;
  odigrane: number;
  pobjede: number;
  bodoviUkupno: number;
  odigrane1v1: number;
  pobjede1v1: number;
  bodovi1v1: number;
  odigrane3p: number;
  pobjede3p: number;
  bodovi3p: number;
  /** PR09 univerzalni rang. */
  rangBrojPartija: number;
  rangSumaJedinica: number;
  iskustvoUkupno: number;
  emailPotvrdjen: boolean;
  uvjetiPrihvaceni: boolean;
  trenutniNiz4p: number;
  trenutniNiz1v1: number;
  trenutniNiz3p: number;
}

export type KaladontIo = SocketIoServer<
  DogadajiKlijentPoslužitelj,
  DogadajiPosluziteljKlijent,
  Record<string, never>,
  PodaciSocketa
>;

export type KaladontSocket = Socket<
  DogadajiKlijentPoslužitelj,
  DogadajiPosluziteljKlijent,
  Record<string, never>,
  PodaciSocketa
>;

function authGeneracijaIzHandshaka(vrijednost: unknown): string | undefined {
  return typeof vrijednost === 'string' && vrijednost.length > 0 && vrijednost.length <= 128
    ? vrijednost
    : undefined;
}

export interface Posluzitelj {
  app: FastifyInstance;
  io: KaladontIo;
  zaustavi: () => Promise<void>;
  brojaciTreninga: import('./trening/servis-treninga.js').BrojaciTreninga;
  brojaciBota: import('./bot/kontroler.js').BrojaciBota;
  /** PR02 test: per-partija snapshot bot politike. */
  dohvatiKonfiguracijuBotaPartije: (partijaId: string) => import('./bot/konfiguracija-bota.js').KonfiguracijaBota | null;
  fondBotova: FondBotova;
  /** Direktni start javne partije (testovi / Troboj do PR06 reda). */
  zapocniJavnuPartiju: (
    sudionici: import('./red/red-cekanja.js').StavkaReda[],
    mod: import('zajednicko').ModPartije,
    pravila?: import('zajednicko').PravilnikPartije,
  ) => Promise<import('./igra/politika-ucinka.js').RezultatPokretanja>;
  /** PR03 test: voditelj Izazova. */
  voditeljIzazova?: ReturnType<typeof stvoriVoditeljIzazova>;
}

export interface OpcijePosluzitelja {
  /** Samo testovi: dodatne rute moraju se registrirati prije app.ready(). */
  prijeReady?: (app: FastifyInstance) => void | Promise<void>;
  postavkeMotora?: PostavkeMotoraPartije;
  okruzenjeSigurnosti?: Okruzenje;
  authRateLimit?: Partial<OpcijeAuthRateLimita>;
  /** Samo za testove: override OIDC factoryja; produkcija koristi config i stvarni discovery. */
  googleOidc?: {
    omogucen?: boolean;
    novaRegistracijaOmogucena?: boolean;
    stvoriKlijent?: () => Promise<GoogleOidcKlijent>;
    kontrolneTocke?: {
      prijeStvaranjaOAutha?: () => void | Promise<void>;
    };
  };
  socketOgranicenja?: Partial<PostavkeSocketOgranicenja>;
  /** Samo testovi: kontrola pojedinog koraka autorizacije Socket.IO-a. */
  socketAutorizacija?: {
    prijePrihvataHandshakea?: (identitet: {
      igracId: string;
      sesijaId: string;
      vrsta: 'gost' | 'registriran' | 'admin';
    }) => void | Promise<void>;
    intervalRevalidacijeMs?: number;
  };
  /** Samo testovi: deterministička kontrola legacy konverzije gosta. */
  legacyRegistracija?: {
    prijeZakljucavanjaInicijalneSesije?: () => void | Promise<void>;
  };
  /** Samo testovi: deterministička kontrola koraka nakon provjere lozinke. */
  prijava?: {
    nakonProvjereLozinke?: () => void | Promise<void>;
  };
  /** Samo testovi: prisilno uključi ili isključi staging cookie gate. */
  stagingPristup?: { aktivan?: boolean; sifra?: string };
  /** Samo testovi: prisilno uključi popunu botovima i skrati pragove. */
  popunaBotovima?: {
    dvoboj?: boolean;
    troboj?: boolean;
    cetveroboj?: boolean;
    pragoviMs?: Partial<Record<'dva_igraca' | 'tri_igraca' | 'cetiri_igraca', readonly number[]>>;
  };
  /** Samo testovi: skraćeni grace prekida veze u privatnoj čekaonici. */
  gracePrekidPrivatneCekaoniceMs?: number;
}

/** Izgrađuje Fastify + Socket.IO instancu (bez pokretanja listen-a) - koristi ga i index.ts i testovi. */
export async function izgradiPosluzitelj(opcije: OpcijePosluzitelja = {}): Promise<Posluzitelj> {
  const okruzenjeSigurnosti = opcije.okruzenjeSigurnosti ?? konfiguracija.NODE_ENV;
  const javnaAdresaOrigin = new URL(konfiguracija.JAVNA_ADRESA).origin;
  const authRateLimit: OpcijeAuthRateLimita = {
    omogucen: okruzenjeSigurnosti === 'staging' || okruzenjeSigurnosti === 'production',
    ...opcije.authRateLimit,
  };
  const corsOrigin = stvoriCorsOrigin(okruzenjeSigurnosti, javnaAdresaOrigin);
  const socketOgranicenja: PostavkeSocketOgranicenja = {
    handshakePoIpMinuti: konfiguracija.SOCKET_HANDSHAKE_PO_IP_MINUTI,
    maksimalnoAktivnihVeza: konfiguracija.SOCKET_MAKSIMALNO_AKTIVNIH_VEZA,
    maksimalnoPrivatnihSoba: konfiguracija.SOCKET_MAKSIMALNO_PRIVATNIH_SOBA,
    maksimalnoAktivnihPartija: konfiguracija.SOCKET_MAKSIMALNO_AKTIVNIH_PARTIJA,
    prozorDogadajaMs: konfiguracija.SOCKET_PROZOR_DOGADAJA_MS,
    dogadajiPoProzoru: konfiguracija.SOCKET_DOGADAJI_PO_PROZORU,
    ...opcije.socketOgranicenja,
  };
  const ogranicivacHandshaka = new OgranicivacDogadaja(60_000);
  const ogranicivacHttpDokumenata = new OgranicivacDogadaja(60_000);
  const ogranicivacDogadaja = new OgranicivacDogadaja(socketOgranicenja.prozorDogadajaMs);
  let stagingLease: LeaseStaginga | null = null;
  const provjeriDogadaj = (igracId: string, dogadaj: string): boolean =>
    ogranicivacDogadaja.dopusti(`${igracId}:${dogadaj}`, socketOgranicenja.dogadajiPoProzoru);
  const app = Fastify({
    logger: true,
    trustProxy: jePouzdaniProxy(okruzenjeSigurnosti),
    disableRequestLogging: (zahtjev) => jeGoogleCallbackPutanja(zahtjev.url),
  });
  let zatvoreno = false;
  let zatvoriNadzor = () => {};
  app.addHook('onClose', async () => { zatvoreno = true; zatvoriNadzor(); });
  const metrike = new MetrikeNadzora();
  const alarmi = new AlarmiNadzora(
    konfiguracija.NADZOR_EMAIL_OMOGUCEN === 'true' && (konfiguracija.NODE_ENV === 'staging' || konfiguracija.NODE_ENV === 'production'),
    { cpuPostotak: konfiguracija.NADZOR_CPU_PRAG, rssMiB: konfiguracija.NADZOR_RSS_MIB_PRAG, eventLoopMs: konfiguracija.NADZOR_EVENT_LOOP_MS_PRAG, httpMs: konfiguracija.NADZOR_HTTP_MS_PRAG },
    (predmet, tekst) => pokusajPoslatiEmail(app.log, konfiguracija.DEV_MAIL, { predmet, tekst: `${tekst}\nIzdanje: ${konfiguracija.VERZIJA}\nDigest: ${konfiguracija.DIGEST}` }, 'alarm-nadzora'),
  );
  app.addHook('onResponse', async (zahtjev, odgovor) => {
    const putanja = zahtjev.routeOptions.url ?? zahtjev.url;
    if (!putanja.startsWith('/api/') || putanja.startsWith('/api/admin/')) return;
    metrike.zabiljeziHttp(odgovor.statusCode, odgovor.elapsedTime);
  });
  const zapisSocketHandlerGreske: ZapisSocketHandlerGreske = ({ dogadaj, socketId, tipGreske }) => {
    app.log.error({ dogadaj, socketId, tipGreske }, 'Neobrađena pogreška u Socket.IO handleru');
  };
  await app.register(cors, { origin: corsOrigin, credentials: true });
  await app.register(cookie);
  // U testu jedan IP radi cijeli E2E (gost-sesija + /profil po kontekstu); produkcija ostaje 150/min.
  await app.register(rateLimit, {
    max: konfiguracija.NODE_ENV === 'test' ? 2_000 : 150,
    timeWindow: '1 minute',
  });
  const stagingPristup = postavkeStagingPristupa(okruzenjeSigurnosti, opcije.stagingPristup);
  registrirajStagingPristup(app, stagingPristup);
  let dohvatiZivoStanjeBotova: () => import('./admin/rute.js').ZivoStanjeBotova | null = () => null;
  let nadopuniPotroseneGrupe: () => number = () => 0;
  const rjecnik = await ucitajRjecnik({
    dopustiVlastitaImena: konfiguracija.DOPUSTI_VLASTITA_IMENA === 'true',
  });
  app.log.info(`Rječnik učitan: ${rjecnik.brojRijeci()} riječi`);
  const zadanePostavkeBotova = ucitajKonfiguracijuBota({ ...process.env, NODE_ENV: konfiguracija.NODE_ENV });
  let zapisPostavkiBotova = await ucitajTrajnePostavkeBotova(zadanePostavkeBotova);
  const postavkeBotova = structuredClone(zapisPostavkiBotova.konfiguracija);
  if (konfiguracija.NODE_ENV !== 'development') postavkeBotova.brziRazvoj = false;
  let naPromjenuPostavkiBotova = () => {};
  let dohvatiPregledBotova: () => unknown = () => ({ ok: false, greska: 'Pregled se pokreće.' });
  const botAdminAkcije: { promijeniAktivaciju?: (igracId: string, aktivan: boolean, adminId: string) => Promise<{ aktivan: boolean; dovrsavaIgru: boolean } | null> } = {};

  await app.register(
    async (apiApp) => {
      await registrirajRacuneRute(apiApp, authRateLimit, {
        kontrolneTockeRegistracije: opcije.legacyRegistracija,
        kontrolneTockePrijave: opcije.prijava,
        dohvatiAuthKonfiguraciju: () => ({
          emailOnboardingOmogucen:
            (process.env.EMAIL_ONBOARDING_OMOGUCEN
              ?? konfiguracija.EMAIL_ONBOARDING_OMOGUCEN) === 'true',
          googleAuthOmogucen:
            opcije.googleOidc?.omogucen
            ?? konfiguracija.GOOGLE_AUTH_OMOGUCEN === 'true',
          googleNovaRegistracijaOmogucena:
            opcije.googleOidc?.novaRegistracijaOmogucena
            ?? konfiguracija.GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA === 'true',
        }),
      });
      await registrirajOnboardingRegistracijeRute(apiApp, authRateLimit);
      let googleOidcPromise: Promise<GoogleOidcKlijent> | null = null;
      const dohvatiGoogleOidc = () => {
        if (googleOidcPromise) return googleOidcPromise;
        googleOidcPromise = opcije.googleOidc?.stvoriKlijent
          ? opcije.googleOidc.stvoriKlijent()
          : stvoriGoogleOidcKlijent({
              javnaAdresa: new URL(konfiguracija.JAVNA_ADRESA),
              clientId: konfiguracija.GOOGLE_CLIENT_ID,
              clientSecret: konfiguracija.GOOGLE_CLIENT_SECRET,
            });
        void googleOidcPromise.catch(() => {
          googleOidcPromise = null;
        });
        return googleOidcPromise;
      };
      await registrirajGoogleRute(apiApp, {
        omogucen:
          opcije.googleOidc?.omogucen
          ?? konfiguracija.GOOGLE_AUTH_OMOGUCEN === 'true',
        novaRegistracijaOmogucena:
          opcije.googleOidc?.novaRegistracijaOmogucena
          ?? konfiguracija.GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA === 'true',
        javnaAdresa: new URL(konfiguracija.JAVNA_ADRESA),
        okruzenje: okruzenjeSigurnosti,
        authRateLimit,
        dohvatiOidcKlijent: dohvatiGoogleOidc,
        kontrolneTocke: opcije.googleOidc?.kontrolneTocke,
      });
      await registrirajProfilRute(apiApp, rjecnik);
      await registrirajNaslovnicaRute(apiApp);
      await registrirajLjestviceRute(apiApp);
      await registrirajMisijeRute(apiApp);
      await registrirajIzazoviRute(apiApp);
      await registrirajTreningRute(apiApp);
      await registrirajDostignucaRute(apiApp);
      await registrirajSanducicRute(apiApp);
      await registrirajPrijaveRute(apiApp);
      await registrirajPovratneInformacijeRute(apiApp);
      await registrirajTutorialAnalitikaRute(apiApp);
      await registrirajAdminRute(
        apiApp,
        rjecnik,
        () => dohvatiZivoStanjeBotova(),
        {
        pregled: () => ({ ok: true, verzija: konfiguracija.VERZIJA, digest: konfiguracija.DIGEST, uptimeSekunde: process.uptime(), trenutno: metrike.dohvatiTrenutno(), povijest: metrike.dohvatiPovijest(), alarmi: alarmi.dohvatiStanja(), emailOmogucen: alarmi.omogucen }),
        probnaObavijest: () => alarmi.posaljiProbnu(),
      }, {
        pregled: () => structuredClone(zapisPostavkiBotova),
        zadano: zadanePostavkeBotova,
        brziRazvojDopusten: konfiguracija.NODE_ENV === 'development',
        pregledBotova: () => dohvatiPregledBotova(),
        promijeniAktivacijuBota: (...argumenti) => botAdminAkcije.promijeniAktivaciju ? botAdminAkcije.promijeniAktivaciju(...argumenti) : Promise.resolve(null),
        stvoriBotove: async (broj, tip, adminId) => {
          const rezultat = await stvoriNoveBotove(broj, tip, adminId, postavkeBotova.maksimalnoAktivnihBotova);
          if (fondBotova) {
            fondBotova.postaviIdentitete(await ucitajIdentiteteBotova(undefined, true));
            redServis?.osvjeziPopunu();
          }
          return rezultat;
        },
        spremi: async (konfiguracijaBota, revizija, adminId) => {
          if (fondBotova && fondBotova.stanje().ukupno > konfiguracijaBota.maksimalnoAktivnihBotova) throw new Error(`Aktivni fond trenutačno broji ${fondBotova.stanje().ukupno} botova. Prije spremanja deaktiviraj višak.`);
          const noviZapis = await spremiTrajnePostavkeBotova(konfiguracijaBota, revizija, adminId);
          if (noviZapis.revizija > zapisPostavkiBotova.revizija) {
            zapisPostavkiBotova = noviZapis;
            Object.assign(postavkeBotova, structuredClone(noviZapis.konfiguracija));
            naPromjenuPostavkiBotova();
          }
          return noviZapis;
        },
      },
        () => nadopuniPotroseneGrupe(),
      );
      await registrirajRjecnikRute(apiApp, rjecnik);
    },
    { prefix: '/api' },
  );
  registrirajStariLinkPotvrdeEmaila(app);
  await registrirajRuteGeneriranihAvatara(app);

  app.route({
    method: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    url: '/api',
    handler: async (_zahtjev, odgovor) => odgovor.code(404).send({ ok: false, greska: 'API ruta ne postoji.' }),
  });
  app.route({
    method: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    url: '/api/*',
    handler: async (_zahtjev, odgovor) => odgovor.code(404).send({ ok: false, greska: 'API ruta ne postoji.' }),
  });

  if (konfiguracija.NODE_ENV === 'staging' || konfiguracija.NODE_ENV === 'production' || konfiguracija.POSLUZUJ_WEB === 'true') {
    const direktorijServera = path.dirname(fileURLToPath(import.meta.url));
    const mogucePutanjeWebHandlera = [
      path.resolve(direktorijServera, '../web/build/handler.js'),
      path.resolve(direktorijServera, '../../web/build/handler.js'),
    ];
    const putanjaWebHandlera = mogucePutanjeWebHandlera.find((putanja) => existsSync(putanja));

    if (!putanjaWebHandlera) {
      throw new Error(`SvelteKit handler nije pronađen: ${mogucePutanjeWebHandlera.join(', ')}`);
    }

    const { handler } = await import(pathToFileURL(putanjaWebHandlera).href);

    // Neverzionirani statični asseti (ikone/fontovi/zvukovi) — kratki cache + revalidacija.
    // Hashirani generirani avatari (/avatari/g) ostaju na zasebnoj ruti s immutable cacheom.
    // Serviramo prije SvelteKit catch-alla (staging/produkcija; lokalni dev koristi Vite).
    const direktorijKlijenta = path.join(path.dirname(putanjaWebHandlera), 'client');

    const servirajStatickiDirektorij = (
      putanjaUrl: string,
      poddirektorij: string,
      mimePoEkstenziji: Record<string, string>,
    ) => {
      const korijen = path.resolve(direktorijKlijenta, poddirektorij);
      app.get(putanjaUrl, { config: { rateLimit: false } }, async (zahtjev, odgovor) => {
        const trazenaPutanja = (zahtjev.params as { '*': string })['*'];
        const puniPuta = razrijesiPutanjuUnutarKorijena(korijen, trazenaPutanja);
        if (!puniPuta) {
          return odgovor.code(404).send();
        }
        try {
          if (!statSync(puniPuta).isFile()) {
            return odgovor.code(404).send();
          }
        } catch {
          return odgovor.code(404).send();
        }
        const mime = mimePoEkstenziji[path.extname(puniPuta).toLowerCase()] ?? 'application/octet-stream';
        odgovor.header('cache-control', CACHE_NEVERZIONIRANIH_ASETA).type(mime);
        return odgovor.send(createReadStream(puniPuta));
      });
    };

    servirajStatickiDirektorij('/zvukovi/*', 'zvukovi', {
      '.mp3': 'audio/mpeg',
      '.wav': 'audio/wav',
    });
    servirajStatickiDirektorij('/ikone/*', 'ikone', {
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.svg': 'image/svg+xml',
      '.json': 'application/json',
    });
    servirajStatickiDirektorij('/slike/*', 'slike', {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.svg': 'image/svg+xml',
      '.gif': 'image/gif',
    });
    // Botovi / SVG dijelovi — ne diraj /avatari/g (hashirani generirani avatar, zasebna ruta).
    servirajStatickiDirektorij('/avatari/botovi/*', path.join('avatari', 'botovi'), {
      '.webp': 'image/webp',
      '.png': 'image/png',
      '.svg': 'image/svg+xml',
    });
    servirajStatickiDirektorij('/avatari/dijelovi/*', path.join('avatari', 'dijelovi'), {
      '.svg': 'image/svg+xml',
    });
    servirajStatickiDirektorij('/fontovi/*', 'fontovi', {
      '.woff2': 'font/woff2',
      '.otf': 'font/otf',
      '.ttf': 'font/ttf',
      '.css': 'text/css; charset=utf-8',
      '.txt': 'text/plain; charset=utf-8',
    });

    app.route({
      method: ['GET', 'HEAD'],
      url: '/*',
      config: { rateLimit: false },
      handler: async (zahtjev, odgovor) => {
        const prihvat = zahtjev.headers.accept;
        const traziDokument = typeof prihvat === 'string' && prihvat.includes('text/html');
        if (traziDokument) {
          const ip = dohvatiIpKlijenta(
            okruzenjeSigurnosti,
            zahtjev.headers['x-kaladont-ip-klijenta'],
            zahtjev.headers['x-forwarded-for'],
            zahtjev.socket.remoteAddress,
          );
          const testnaIpDopustena = jeDopustenaTestnaIp(okruzenjeSigurnosti, konfiguracija.STAGING_TEST_IP, ip);
          const dopusten = testnaIpDopustena || ogranicivacHttpDokumenata.dopusti(`ip:${ip}`, konfiguracija.HTTP_DOKUMENTI_PO_IP_MINUTI);
          if (!dopusten) {
            odgovor.header('retry-after', '60');
            return odgovor.code(429).send({ ok: false, greska: 'Previše zahtjeva za stranice. Pokušaj ponovno za minutu.' });
          }
        }
        odgovor.hijack();
        await handler(zahtjev.raw, odgovor.raw);
      },
    });
  }

  const io: KaladontIo = new SocketIoServer(app.server, {
    cors: { origin: corsOrigin, credentials: true },
    maxHttpBufferSize: MAX_SOCKET_PORUKA_BAJTOVA,
    allowRequest: (zahtjev, povratniPoziv) => {
      const originDopusten = jeDopustenOrigin(okruzenjeSigurnosti, zahtjev.headers.origin, javnaAdresaOrigin);
      const ip = dohvatiIpKlijenta(
        okruzenjeSigurnosti,
        zahtjev.headers['x-kaladont-ip-klijenta'],
        zahtjev.headers['x-forwarded-for'],
        zahtjev.socket.remoteAddress,
      );
      const testnaIpDopustena = jeDopustenaTestnaIp(okruzenjeSigurnosti, konfiguracija.STAGING_TEST_IP, ip);
      const stagingPristupDopusten = !stagingPristup.aktivan
        || testnaIpDopustena
        || imaValjanPristupCookie(zahtjev.headers.cookie);
      const handshakeDopusten = testnaIpDopustena || ogranicivacHandshaka.dopusti(`ip:${ip}`, socketOgranicenja.handshakePoIpMinuti);
      const vezaDopustena = io.sockets.sockets.size < socketOgranicenja.maksimalnoAktivnihVeza;
      metrike.zabiljeziPrihvat(originDopusten, handshakeDopusten, vezaDopustena);
      povratniPoziv(null, originDopusten && handshakeDopusten && vezaDopustena && stagingPristupDopusten);
    },
  });

  const registarVeza = new RegistarVeza();
  let osvjeziOnlineReda = () => {};
  const razlogBlokadeIgre = async (
    socket: KaladontSocket,
  ): Promise<{ kod: 'EMAIL_NIJE_POTVRDEN'; poruka: string } | null> => {
    if (socket.data.vrsta !== 'gost' && !socket.data.emailPotvrdjen) {
      return { kod: 'EMAIL_NIJE_POTVRDEN', poruka: 'Potvrdi email adresu prije ulaska u igru.' };
    }
    return null;
  };

  const zatvoriSocketSesiju = (socket: KaladontSocket) => {
    socket.emit('veza:zatvorena', {
      kod: 'SESIJA_ISTEKLA',
      poruka: 'Sesija je istekla ili je opozvana.',
      authGeneracija: socket.data.authGeneracija,
    });
    socket.disconnect(true);
  };

  const handshakeoviUTijeku = new Map<string, KaladontSocket>();
  const odjaviSlusanjeOpozivaSesije = pretplatiSeNaOpozivSesije((dogadjaj) => {
    const odgovara = (socket: KaladontSocket) => dogadjaj.vrsta === 'sesija'
      ? socket.data.sesijaId === dogadjaj.sesijaId
      : socket.data.igracId === dogadjaj.igracId;
    for (const socket of handshakeoviUTijeku.values()) {
      if (odgovara(socket)) socket.data.sesijaOpozvana = true;
    }
    for (const socket of io.sockets.sockets.values()) {
      if (odgovara(socket)) zatvoriSocketSesiju(socket);
    }
  });

  const intervalRevalidacijeMs = opcije.socketAutorizacija?.intervalRevalidacijeMs ?? INTERVAL_REVALIDACIJE_SESIJE_MS;
  if (!Number.isFinite(intervalRevalidacijeMs) || intervalRevalidacijeMs <= 0) {
    throw new Error('Interval revalidacije Socket.IO sesija mora biti pozitivan.');
  }
  let revalidacijaUTijeku = false;
  const revalidirajOtvoreneSesije = async () => {
    if (revalidacijaUTijeku) return;
    const socketi = [...io.sockets.sockets.values()].filter((socket) => socket.data.sesijaId);
    const sesijaIdjevi = [...new Set(socketi.map((socket) => socket.data.sesijaId!))];
    if (sesijaIdjevi.length === 0) return;
    revalidacijaUTijeku = true;
    try {
      const retci = await baza
        .select({
          sesijaId: sesije.id,
          igracId: sesije.igracId,
          istek: sesije.istek,
          vrsta: igraci.vrsta,
          upravljac: igraci.upravljac,
          obrisanAt: igraci.obrisanAt,
        })
        .from(sesije)
        .innerJoin(igraci, eq(sesije.igracId, igraci.id))
        .where(inArray(sesije.id, sesijaIdjevi));
      const aktivne = new Map(retci.map((redak) => [redak.sesijaId, redak]));
      const sada = Date.now();
      for (const socket of socketi) {
        const sesija = aktivne.get(socket.data.sesijaId!);
        if (
          !sesija
          || sesija.istek.getTime() <= sada
          || sesija.igracId !== socket.data.igracId
          || sesija.vrsta !== socket.data.vrsta
          || sesija.upravljac === 'bot'
          || sesija.obrisanAt
        ) {
          zatvoriSocketSesiju(socket);
        }
      }
    } catch (greska) {
      app.log.error({ greska }, 'Revalidacija otvorenih Socket.IO sesija nije uspjela');
    } finally {
      revalidacijaUTijeku = false;
    }
  };
  const intervalRevalidacije = setInterval(() => {
    void revalidirajOtvoreneSesije();
  }, intervalRevalidacijeMs);
  intervalRevalidacije.unref();
  app.addHook('onClose', async () => {
    clearInterval(intervalRevalidacije);
    odjaviSlusanjeOpozivaSesije();
  });

  let naJavnaPartijaZavrsila: (partijaId: string) => void = () => undefined;
  const timeriOsvjezavanjaBotova = new Set<ReturnType<typeof setTimeout>>();
  let popravakProfilaUTijeku = false;
  const eventLoop = monitorEventLoopDelay({ resolution: 20 });
  eventLoop.enable();
  const popunaDvobojUkljucena = () => opcije.popunaBotovima?.dvoboj ?? postavkeBotova.botoviDvoboj;
  const popunaTrobojUkljucena = () => opcije.popunaBotovima?.troboj ?? postavkeBotova.botoviTroboj;
  const popunaCetverobojUkljucena = () => opcije.popunaBotovima?.cetveroboj ?? postavkeBotova.botoviCetveroboj;
  // Kontroler i motor referenciraju se međusobno samo kroz zatvaranja, pa redoslijed stvaranja nije bitan.
  const botKontroler = new BotKontroler({
    rjecnik,
    izvrsiNaredbu: (partijaId, igracId, naredba) => upravitelj.naredbaBota(partijaId, igracId, naredba),
    posaljiReakciju: (partijaId, igracId, poruka) => upravitelj.posaljiReakcijuSudionika(partijaId, igracId, poruka),
    dohvatiPotez: (partijaId) => upravitelj.dohvatiPotez(partijaId),
    prekiniZbogGreske: (partijaId, igracId, turnToken) => upravitelj.prekiniZbogGreskeBota(partijaId, igracId, turnToken),
    naAktivnost: (igracId) => fondBotova?.zabiljeziAktivnost(igracId),
    konfiguracija: postavkeBotova,
    okruzenje: konfiguracija.NODE_ENV,
    zapisi: (poruka, podaci) => app.log.warn(podaci, poruka),
    dohvatiNadimak: (partijaId, igracId) => upravitelj.nadimakIgraca(partijaId, igracId),
  });
  const aktivneVeze = {
    dohvatiSocket: (igracId: string) => {
      const socketId = registarVeza.dohvatiSocketId(igracId);
      return socketId ? io.sockets.sockets.get(socketId) : undefined;
    },
    jeAktivnaVeza: (igracId: string, socketId: string) => registarVeza.dohvatiSocketId(igracId) === socketId,
  };
  const botDebugPretplate = new BotDebugPretplate(
    konfiguracija.NODE_ENV,
    (igracId, zapis) => {
      aktivneVeze.dohvatiSocket(igracId)?.emit('bot:debug:zapis', zapis);
    },
    (partijaId, igracId) => upravitelj.jeSudionikPartije(partijaId, igracId),
  );
  botKontroler.postaviBotDebugPretplate(botDebugPretplate);
  postaviVezeZaObavijestiDostignuca(aktivneVeze);
  postaviVezeZaSanducic(aktivneVeze);
  type VoditeljIzazova = ReturnType<typeof stvoriVoditeljIzazova>;
  let voditeljIzazova: VoditeljIzazova | null = null;
  const terminaliIzazovaPoPartiji = new Map<string, NonNullable<StanjePartije['izazovTerminal']>>();
  const goalProgressIzazovaCache = new Map<string, GoalProgressIzazova>();

  const upravitelj = stvoriUpraviteljPartija(
    io,
    rjecnik,
    aktivneVeze,
    {
      ...opcije.postavkeMotora,
      maksimalnoAktivnihPartija: socketOgranicenja.maksimalnoAktivnihPartija,
      maksimalnoAktivnihTreninga: konfiguracija.MAKSIMALNO_AKTIVNIH_TRENINGA,
      dohvatiRokoveNeaktivnostiTreninga: opcije.postavkeMotora?.dohvatiRokoveNeaktivnostiTreninga
        ?? (() => ({ upozorenjeMs: postavkeBotova.treningUpozorenjeNeaktivnostiMs, zatvaranjeMs: postavkeBotova.treningZatvaranjeNeaktivnostiMs })),
      provjeriDogadaj,
      zapisSocketHandlerGreske,
      naPromjenuPoteza: (dogadaj) => botKontroler.naPromjenuPoteza(dogadaj),
      naPocetakPartijeZaBotove: (partijaId, kontekst, botIds) => botKontroler.naPocetakPartije(partijaId, kontekst, botIds),
      naKonfiguracijuBotovaPartije: (partijaId, konfiguracija) => botKontroler.postaviKonfiguracijuPartije(partijaId, konfiguracija),
      dohvatiPooloveBotova: () => rjecnik.pooloviBotova(),
      naEliminacijuZaBotove: (partijaId, kontekst, zrtvaId, bodZaId, sudionici, eliminacijaId, razlog) => botKontroler.naEliminaciju(partijaId, kontekst, zrtvaId, bodZaId, sudionici, eliminacijaId, razlog),
      naPartijaZavrsila: (partijaId) => {
        botDebugPretplate.ocistiPartiju(partijaId);
        sobaServis?.naPartijaZavrsila(partijaId);
        naJavnaPartijaZavrsila(partijaId);
        // Ne briši goalProgress/terminal odmah — soba još živi (resultsVisibleAt / 15 s hold).
        const timer = setTimeout(() => {
          terminaliIzazovaPoPartiji.delete(partijaId);
          goalProgressIzazovaCache.delete(partijaId);
        }, 20_000);
        timer.unref();
      },
      naPrivatnaPartijaZavrsila: (kodSobe, partijaId, pobjednikId, rezultati) => {
        sobaServis?.registrirajRezultatPartije(kodSobe, partijaId, pobjednikId, rezultati);
      },
      naIzazovOdbijenPotez: (ulaz) => voditeljIzazova?.naOdbijenPotez(ulaz) ?? { zaustavi: false },
      naIzazovPrihvacenPotez: (ulaz) => voditeljIzazova?.naPrihvacenPotez(ulaz) ?? { zaustavi: false },
      naPrekidPripremeIzazova: (partijaId, attemptIdHint) =>
        voditeljIzazova?.prekiniPripremu(partijaId, attemptIdHint),
      naIzazovKraj: async (ulaz) => {
        const terminal = await voditeljIzazova?.naKrajIgre(ulaz) as IshodKrajaIzazova | null | undefined;
        if (!terminal) return;
        goalProgressIzazovaCache.set(ulaz.partijaId, terminal.goalProgress);
        terminaliIzazovaPoPartiji.set(ulaz.partijaId, {
          status: terminal.status,
          reason: terminal.reason,
          resultsVisibleAtIso: terminal.resultsVisibleAtIso,
          gameWon: terminal.gameWon,
        });
        const settlement: SettlementIzazova = terminal.settlement;
        return { settlement };
      },
      dohvatiGoalProgressIzazova: (partijaId) =>
        voditeljIzazova?.goalProgressZaPartiju(partijaId)
        ?? goalProgressIzazovaCache.get(partijaId)
        ?? null,
      dohvatiTerminalIzazova: (partijaId) => terminaliIzazovaPoPartiji.get(partijaId) ?? null,
    },
  );

  voditeljIzazova = stvoriVoditeljIzazova({
    zapocniPartiju: (sudionici, mod, opcije) => upravitelj.zapocniPartiju(sudionici, mod, opcije),
    ponistiPartiju: (partijaId, poruka) => upravitelj.ponistiPartiju(partijaId, poruka),
    otkljucajClientReady: (partijaId) => upravitelj.otkljucajClientReady(partijaId),
    jePartijaAktivna: (partijaId) => upravitelj.jePartijaAktivna(partijaId),
    dohvatiIgracaZaStol: (igracId) => {
      const socket = aktivneVeze.dohvatiSocket(igracId);
      if (!socket) return null;
      return {
        igracId: socket.data.igracId,
        vrsta: socket.data.vrsta,
        nadimak: socket.data.nadimak,
        avatarId: socket.data.avatarId,
        avatarConfig: socket.data.avatarConfig,
        avatarRevision: socket.data.avatarRevision,
        odigrane: socket.data.odigrane,
        pobjede: socket.data.pobjede,
        bodoviUkupno: socket.data.bodoviUkupno,
        odigrane1v1: socket.data.odigrane1v1,
        pobjede1v1: socket.data.pobjede1v1,
        bodovi1v1: socket.data.bodovi1v1,
        odigrane3p: socket.data.odigrane3p,
        pobjede3p: socket.data.pobjede3p,
        rangBrojPartija: socket.data.rangBrojPartija,
        rangSumaJedinica: socket.data.rangSumaJedinica,
        iskustvoUkupno: socket.data.iskustvoUkupno,
      };
    },
  });
  nadopuniPotroseneGrupe = () => upravitelj.nadopuniPotroseneGrupe(rjecnik);

  app.get('/zdravlje', async (_zahtjev, odgovor) => {
    let bazaDostupna = true;
    try {
      await baza.execute(sql`select 1`);
    } catch (greska) {
      bazaDostupna = false;
      app.log.warn({ greska }, 'Provjera baze za health nije uspjela');
    }

    const brojRijeci = rjecnik.brojRijeci();
    const spreman = bazaDostupna && brojRijeci > 0;
    const memorija = process.memoryUsage();
    const eventLoopP95Ms = metrike.dohvatiTrenutno()?.eventLoopP95Ms ?? 0;
    const fond = fondBotova.stanje();
    const tijelo = {
      ok: spreman,
      baza: bazaDostupna ? 'dostupna' : 'nedostupna',
      brojRijeci,
      aktivnePartije: upravitelj.brojAktivnihPartija(),
      aktivneVeze: io.sockets.sockets.size,
      rssBajtovi: memorija.rss,
      heapUsedBajtovi: memorija.heapUsed,
      heapTotalBajtovi: memorija.heapTotal,
      eventLoopP95Ms: Math.round(eventLoopP95Ms * 100) / 100,
      aktivniTreninzi: upravitelj.brojAktivnihTreninga(),
      botoviUPartiji: fond.uPartiji,
      fondSlobodni: fond.slobodni,
      fondIscrpljenja: fond.iscrpljenja,
      botIsteci: upravitelj.brojIstekaBota(),
      botNamjerniIsteci: upravitelj.brojNamjernihIstekaBota(),
      botTehnickeGreske: botKontroler.brojaci.tehnickeGreske,
      botoviDvoboj: popunaDvobojUkljucena(),
      botoviTroboj: popunaTrobojUkljucena(),
      botoviCetveroboj: popunaCetverobojUkljucena(),
      uptimeSekunde: Math.floor(process.uptime()),
      verzija: konfiguracija.VERZIJA,
      digest: konfiguracija.DIGEST,
    };

    return odgovor.code(spreman ? 200 : 503).send(tijelo);
  });

  if (okruzenjeSigurnosti === 'staging') {
    app.post('/_staging/opterecenje/lease', async (zahtjev, odgovor) => {
      const ip = dohvatiIpKlijenta(
        okruzenjeSigurnosti,
        zahtjev.headers['x-kaladont-ip-klijenta'],
        zahtjev.headers['x-forwarded-for'],
        zahtjev.socket.remoteAddress,
      );
      if (!jeDopustenaTestnaIp(okruzenjeSigurnosti, konfiguracija.STAGING_TEST_IP, ip)) {
        return odgovor.code(403).send({ ok: false, greska: 'Staging test lease nije dopušten s ove IP adrese.' });
      }

      const tijelo = zahtjev.body as { akcija?: unknown; runId?: unknown } | undefined;
      if (
        !tijelo ||
        !['acquire', 'renew', 'release'].includes(String(tijelo.akcija)) ||
        typeof tijelo.runId !== 'string' ||
        !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(tijelo.runId)
      ) {
        return odgovor.code(400).send({ ok: false, greska: 'Zahtjev staging leasea nije valjan.' });
      }

      const ishod = obradiLeaseStaginga(
        stagingLease,
        { akcija: tijelo.akcija as 'acquire' | 'renew' | 'release', runId: tijelo.runId },
        Date.now(),
        30_000,
      );
      stagingLease = ishod.lease;
      if (!ishod.uspio) {
        return odgovor.code(ishod.zauzet ? 409 : 410).send({
          ok: false,
          zauzet: ishod.zauzet,
          greska: ishod.zauzet ? 'Drugi test već drži staging lease.' : 'Staging lease je istekao ili više nije u vlasništvu ovog testa.',
        });
      }

      return odgovor.send({ ok: true, runId: tijelo.runId, istjeceU: ishod.lease?.istjeceU ?? null });
    });
  }

  await opcije.prijeReady?.(app);
  await app.ready();

  await osvjeziProsjekCekanja();
  void ocistiIstekleNepotvrdjeneRacune().then((broj) => {
    if (broj > 0) app.log.info({ broj }, 'Obrisani su istekli nepotvrđeni računi');
  }).catch((greska) => app.log.error({ greska }, 'Čišćenje nepotvrđenih računa nije uspjelo'));
  const cistacNepotvrdjenih = setInterval(() => {
    void ocistiIstekleNepotvrdjeneRacune().catch((greska) => app.log.error({ greska }, 'Čišćenje nepotvrđenih računa nije uspjelo'));
  }, 24 * 60 * 60 * 1000);
  cistacNepotvrdjenih.unref();

  void ocistiIstekleAuthZapise().then((broj) => {
    if (
      broj.pendingOznaceno
      + broj.pendingObrisano
      + broj.oauthObrisano
      + broj.handoffObrisano
      + broj.sesijeObrisano > 0
    ) {
      app.log.info(broj, 'Očišćeni su istekli auth zapisi i sesije');
    }
  }).catch((greska) => app.log.error({ greska }, 'Čišćenje auth zapisa nije uspjelo'));
  const cistacAuthZapisa = setInterval(() => {
    void ocistiIstekleAuthZapise().catch((greska) => app.log.error({ greska }, 'Čišćenje auth zapisa nije uspjelo'));
  }, 15 * 60 * 1000);
  cistacAuthZapisa.unref();

  void ocistiStareSanducicPoruke().then((broj) => {
    if (broj > 0) app.log.info({ broj }, 'Obrisane su istekle sandučic poruke');
  }).catch((greska) => app.log.error({ greska }, 'Čišćenje sandučica nije uspjelo'));
  const cistacSanducica = setInterval(() => {
    void ocistiStareSanducicPoruke().catch((greska) => app.log.error({ greska }, 'Čišćenje sandučica nije uspjelo'));
  }, 6 * 60 * 60 * 1000);
  cistacSanducica.unref();

  void ocistiStareGostIzazove().then((broj) => {
    if (broj.pokusaji > 0 || broj.zavrseci > 0) {
      app.log.info(broj, 'Obrisani su stari gostujući podaci Izazova');
    }
  }).catch((greska) => app.log.error({ greska }, 'Čišćenje gostujućih Izazova nije uspjelo'));
  const cistacGostIzazova = setInterval(() => {
    void ocistiStareGostIzazove().catch((greska) => app.log.error({ greska }, 'Čišćenje gostujućih Izazova nije uspjelo'));
  }, 24 * 60 * 60 * 1000);
  cistacGostIzazova.unref();

  void ocistiStareGostMetrikeMisija().then((broj) => {
    if (broj > 0) app.log.info({ broj }, 'Obrisane su stare gostujuće metrike misija');
  }).catch((greska) => app.log.error({ greska }, 'Čišćenje gostujućih metrika misija nije uspjelo'));
  void ocistiMisijeNeaktivnihGostiju().catch((greska) =>
    app.log.error({ greska }, 'Čišćenje misija neaktivnih gostiju nije uspjelo'));
  const cistacGostMisija = setInterval(() => {
    void ocistiStareGostMetrikeMisija().catch((greska) =>
      app.log.error({ greska }, 'Čišćenje gostujućih metrika misija nije uspjelo'));
    void ocistiMisijeNeaktivnihGostiju().catch((greska) =>
      app.log.error({ greska }, 'Čišćenje misija neaktivnih gostiju nije uspjelo'));
  }, 24 * 60 * 60 * 1000);
  cistacGostMisija.unref();

  void ocistiStarePokusajeIzazova().then((broj) => {
    if (broj.obrisano > 0 || broj.zadrzanoZbogZavrsaka > 0) {
      app.log.info(broj, 'Retencija pokušaja Izazova (90 dana)');
    }
  }).catch((greska) => app.log.error({ greska }, 'Retencija pokušaja Izazova nije uspjela'));
  const cistacRetencijeIzazova = setInterval(() => {
    void ocistiStarePokusajeIzazova().catch((greska) => app.log.error({ greska }, 'Retencija pokušaja Izazova nije uspjela'));
  }, 24 * 60 * 60 * 1000);
  cistacRetencijeIzazova.unref();

  io.use(async (socket, next) => {
    const pocetakAutorizacije = performance.now();
    if (stagingPristup.aktivan) {
      const ip = dohvatiIpKlijenta(
        okruzenjeSigurnosti,
        socket.handshake.headers['x-kaladont-ip-klijenta'],
        socket.handshake.headers['x-forwarded-for'],
        socket.handshake.address,
      );
      const testnaIpDopustena = jeDopustenaTestnaIp(okruzenjeSigurnosti, konfiguracija.STAGING_TEST_IP, ip);
      if (!testnaIpDopustena && !imaValjanPristupCookie(socket.handshake.headers.cookie)) {
        metrike.zabiljeziAutorizaciju(false, performance.now() - pocetakAutorizacije);
        next(new Error('Staging zahtijeva pristupnu šifru.'));
        return;
      }
    }
    const token = socket.handshake.auth?.token;
    const authGeneracija = authGeneracijaIzHandshaka(socket.handshake.auth?.authGeneracija);
    if (!jeValjaniToken(token)) {
      metrike.zabiljeziAutorizaciju(false, performance.now() - pocetakAutorizacije);
      const pogreska = new Error('Nevaljan token') as Error & {
        data?: { kod: KodRazlogaVeze; authGeneracija?: string };
      };
      pogreska.data = { kod: 'NEVALJAN_TOKEN', authGeneracija };
      next(pogreska);
      return;
    }
    try {
      const identitet = await razrijesiIdentitet(token);
      if (!identitet.sesijaId || !identitet.sesijaIsticeAt) {
        throw new Error('Riješeni identitet nema valjanu sesiju');
      }
      socket.data.authGeneracija = authGeneracija;
      socket.data.igracId = identitet.igracId;
      socket.data.sesijaId = identitet.sesijaId;
      socket.data.sesijaIsticeAt = identitet.sesijaIsticeAt;
      socket.data.vrsta = identitet.vrsta;
      socket.data.nadimak = identitet.nadimak;
      socket.data.avatarId = identitet.avatarId;
      socket.data.avatarConfig = identitet.avatarConfig;
      socket.data.avatarRevision = identitet.avatarRevision;
      socket.data.odigrane = identitet.odigrane;
      socket.data.pobjede = identitet.pobjede;
      socket.data.bodoviUkupno = identitet.bodoviUkupno;
      socket.data.odigrane1v1 = identitet.odigrane1v1;
      socket.data.pobjede1v1 = identitet.pobjede1v1;
      socket.data.bodovi1v1 = identitet.bodovi1v1;
      socket.data.odigrane3p = identitet.odigrane3p;
      socket.data.pobjede3p = identitet.pobjede3p;
      socket.data.bodovi3p = identitet.bodovi3p;
      socket.data.rangBrojPartija = identitet.rangBrojPartija;
      socket.data.rangSumaJedinica = identitet.rangSumaJedinica;
      socket.data.iskustvoUkupno = identitet.iskustvoUkupno;
      socket.data.emailPotvrdjen = identitet.emailPotvrdjen;
      socket.data.uvjetiPrihvaceni = identitet.uvjetiPrihvaceni;
      handshakeoviUTijeku.set(socket.id, socket);
      const nizovi = await baza.select({ mod: nizoviPobjedaIgraca.mod, trenutniNiz: nizoviPobjedaIgraca.trenutniNiz })
        .from(nizoviPobjedaIgraca).where(eq(nizoviPobjedaIgraca.igracId, identitet.igracId));
      socket.data.trenutniNiz4p = nizovi.find((niz) => niz.mod === 'cetiri_igraca')?.trenutniNiz ?? 0;
      socket.data.trenutniNiz1v1 = nizovi.find((niz) => niz.mod === 'dva_igraca')?.trenutniNiz ?? 0;
      socket.data.trenutniNiz3p = nizovi.find((niz) => niz.mod === 'tri_igraca')?.trenutniNiz ?? 0;
      const revalidiranaSesija = await revalidirajSocketSesiju(token, {
        sesijaId: identitet.sesijaId,
        igracId: identitet.igracId,
        vrsta: identitet.vrsta,
      });
      await opcije.socketAutorizacija?.prijePrihvataHandshakea?.({
        igracId: identitet.igracId,
        sesijaId: identitet.sesijaId,
        vrsta: identitet.vrsta,
      });
      if (!revalidiranaSesija || socket.data.sesijaOpozvana) {
        throw new Error('Sesija je opozvana tijekom Socket.IO autorizacije');
      }
      socket.data.sesijaIsticeAt = revalidiranaSesija.istek;
      metrike.zabiljeziAutorizaciju(true, performance.now() - pocetakAutorizacije);
      next();
    } catch (greska) {
      handshakeoviUTijeku.delete(socket.id);
      metrike.zabiljeziAutorizaciju(false, performance.now() - pocetakAutorizacije);
      const poruka = greska instanceof Error ? greska.message : 'Interna greška';
      const kod: KodRazlogaVeze = poruka.includes('istekao') || poruka.includes('sesija')
        ? 'SESIJA_ISTEKLA'
        : 'NEVALJAN_TOKEN';
      const pogreska = new Error(poruka) as Error & {
        data?: { kod: KodRazlogaVeze; authGeneracija?: string };
      };
      pogreska.data = { kod, authGeneracija };
      next(pogreska);
    }
  });

  io.on('connection', (socket) => {
    handshakeoviUTijeku.delete(socket.id);
    if (socket.data.sesijaOpozvana) {
      zatvoriSocketSesiju(socket);
      return;
    }
    const { igracId, nadimak } = socket.data;
    let tajmerIsteka: ReturnType<typeof setTimeout> | undefined;
    const zakaziOpozivNaIstek = () => {
      const isticeAt = socket.data.sesijaIsticeAt;
      if (!isticeAt) return;
      const preostalo = isticeAt.getTime() - Date.now();
      if (preostalo <= 0) {
        zatvoriSocketSesiju(socket);
        return;
      }
      tajmerIsteka = setTimeout(
        zakaziOpozivNaIstek,
        Math.min(preostalo, 24 * 60 * 60 * 1000),
      );
      tajmerIsteka.unref();
    };
    zakaziOpozivNaIstek();

    socket.on('igrac:avatar-azuriraj', omotajSocketHandler(socket, 'igrac:avatar-azuriraj', zapisSocketHandlerGreske, (payload: unknown, ...dodatniArgumenti: unknown[]) => {
      const rezultat = ShemaAvatarAzuriraj.safeParse(payload);
      if (!rezultat.success || dodatniArgumenti.length > 0) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Poslana poruka nije ispravna.' });
        return;
      }
      if (rezultat.data.avatarRevision <= socket.data.avatarRevision) return;
      socket.data.avatarConfig = rezultat.data.avatarConfig;
      socket.data.avatarRevision = rezultat.data.avatarRevision;
    }));

    // RS-18: jedna aktivna veza po identitetu - stara veza se odjavljuje
    const staraSocketId = registarVeza.zamijeni(igracId, socket.id);
    if (staraSocketId) {
      const staraVeza = io.sockets.sockets.get(staraSocketId);
      staraVeza?.emit('veza:zatvorena', {
        kod: 'DRUGA_KARTICA',
        poruka: 'Ova je veza zatvorena jer je isti identitet otvorio drugu karticu.',
        authGeneracija: staraVeza.data.authGeneracija,
      });
      staraVeza?.disconnect(true);
    }
    osvjeziOnlineReda();
    socket.emit('online:stanje', { onlineLjudi: registarVeza.brojJedinstvenih() });

    app.log.info(`Spojen igrač ${nadimak} (${igracId})`);

    upravitelj.registrirajHandlere(socket);

    socket.on('bot:debug:pretplati', omotajSocketHandler(socket, 'bot:debug:pretplati', zapisSocketHandlerGreske, (payload: unknown) => {
      if (konfiguracija.NODE_ENV !== 'staging') return;
      const partijaId = typeof payload === 'object' && payload && 'partijaId' in payload
        ? String((payload as { partijaId: unknown }).partijaId ?? '')
        : '';
      if (!partijaId) return;
      const kontekst = upravitelj.kontekstPartije(partijaId);
      botDebugPretplate.pretplati(partijaId, igracId, kontekst);
    }));
    socket.on('bot:debug:otkazi', omotajSocketHandler(socket, 'bot:debug:otkazi', zapisSocketHandlerGreske, (payload: unknown) => {
      if (konfiguracija.NODE_ENV !== 'staging') return;
      const partijaId = typeof payload === 'object' && payload && 'partijaId' in payload
        ? String((payload as { partijaId: unknown }).partijaId ?? '')
        : '';
      if (!partijaId) return;
      botDebugPretplate.otkazi(partijaId, igracId);
    }));

    socket.on('disconnect', omotajSocketHandler(socket, 'disconnect', zapisSocketHandlerGreske, () => {
      if (tajmerIsteka) clearTimeout(tajmerIsteka);
      metrike.zabiljeziPrekid();
      botDebugPretplate.otkaziIgraca(igracId);
      registarVeza.ukloni(igracId, socket.id);
      osvjeziOnlineReda();
    }));
  });

  let igracImaPrivatnuSobu: (igracId: string) => boolean = () => false;
  const fondBotova = new FondBotova(await ucitajIdentiteteBotova(undefined, true).catch((greska: unknown) => {
    app.log.error({ greska }, 'Učitavanje javnih botova nije uspjelo; popuna reda ostaje bez botova');
    return [];
  }), Date.now, undefined, () => postavkeBotova);
  app.log.info({ brojBotova: fondBotova.stanje().ukupno }, 'Fond javnih botova učitan');
  const redServis = registrirajRedCekanja(
    io,
    async (stol, mod, meta) => {
      // Kanonska pravila iz ključa reda (javni Dvoboj = Klasični); odabranaPravila ostaje na sudioniku.
      // Javna Brza: forsira Početnik poluge (agresivnost/Shield/neznanje).
      const botRazrijeseno = razrijesiJavnuBrzu(postavkeBotova);
      const { ishod } = await upravitelj.zapocniPartiju(stol, mod, {
        pravila: meta.pravila,
        spojeniDvoboj: meta.spojeniDvoboj,
        botKonfiguracija: botRazrijeseno.konfiguracija,
        botAnalitika: snimkaBotAnalitikeIzRazrijesenog(botRazrijeseno),
      });
      if (ishod === 'pokrenuta') void osvjeziProsjekCekanja();
      return ishod;
    },
    upravitelj.imaAktivnuPartiju,
    (igracId) => igracImaPrivatnuSobu(igracId),
    () => upravitelj.mozePokrenutiPartiju() && upravitelj.brojAktivnihPartija() < socketOgranicenja.maksimalnoAktivnihPartija,
    razlogBlokadeIgre,
    provjeriDogadaj,
    zapisSocketHandlerGreske,
    {
      fond: fondBotova,
      omogucena: (mod) => {
        if (mod === 'dva_igraca') return popunaDvobojUkljucena();
        if (mod === 'tri_igraca') return popunaTrobojUkljucena();
        return popunaCetverobojUkljucena();
      },
      botJeZauzet: upravitelj.imaNezavrsenuObradu,
      pragoviMs: opcije.popunaBotovima?.pragoviMs ?? pragoviPopuneZaOkruzenje(konfiguracija.NODE_ENV, postavkeBotova.brziRazvoj),
      odstupanjaMs: !opcije.popunaBotovima?.pragoviMs && !postavkeBotova.brziRazvoj && konfiguracija.NODE_ENV !== 'test' ? postavkeBotova.odstupanjaPopuneMs : undefined,
      dohvatiRaspored: (mod) => ({
        pragoviMs: opcije.popunaBotovima?.pragoviMs?.[mod] ?? (postavkeBotova.brziRazvoj ? pragoviPopuneZaOkruzenje(konfiguracija.NODE_ENV)[mod] : postavkeBotova.pragoviPopuneMs[mod]),
        odstupanjaMs: !opcije.popunaBotovima?.pragoviMs && !postavkeBotova.brziRazvoj && konfiguracija.NODE_ENV !== 'test' ? postavkeBotova.odstupanjaPopuneMs[mod] : undefined,
      }),
      dohvatiOdmaciNeuspjelogPokretanja: () => postavkeBotova.odmaciPonovnogPokretanjaRedaMs,
    },
    () => registarVeza.brojJedinstvenih(),
  );
  osvjeziOnlineReda = () => redServis.osvjeziOnlineStanje();
  naPromjenuPostavkiBotova = () => redServis.osvjeziPopunu();
  botAdminAkcije.promijeniAktivaciju = async (igracId, aktivan, adminId) => {
    const rezervacijaPrije = fondBotova.rezervacijaZa(igracId);
    const rezultat = await baza.transaction(async (transakcija) => {
      const [stari] = await transakcija.select({ igracId: botovi.igracId, kljucSeeda: botovi.kljucSeeda, aktivan: botovi.aktivan })
        .from(botovi).where(eq(botovi.igracId, igracId)).for('update');
      if (!stari) return null;
      if (!stari.aktivan && aktivan) {
        const [brojAktivnih] = await transakcija.select({ broj: sql<number>`count(*)::int` }).from(botovi).where(eq(botovi.aktivan, true));
        if (Number(brojAktivnih?.broj ?? 0) >= postavkeBotova.maksimalnoAktivnihBotova) throw new Error(`Fond je dosegnuo limit od ${postavkeBotova.maksimalnoAktivnihBotova} aktivnih botova.`);
      }
      if (stari.aktivan !== aktivan) {
        await transakcija.update(botovi).set({ aktivan }).where(eq(botovi.igracId, igracId));
        await transakcija.insert(izmjeneBotova).values({ botId: igracId, kljucSeeda: stari.kljucSeeda, akcija: aktivan ? 'aktiviran' : 'deaktiviran', aktivanPrije: stari.aktivan, aktivanPoslije: aktivan, adminId });
      }
      return { aktivan };
    });
    if (!rezultat) return null;
    fondBotova.postaviIdentitete(await ucitajIdentiteteBotova(undefined, true));
    redServis.osvjeziPopunu();
    return { aktivan: rezultat.aktivan, dovrsavaIgru: !aktivan && Boolean(rezervacijaPrije && rezervacijaPrije.stanje !== 'rezerviran') };
  };
  dohvatiPregledBotova = () => {
    const igre = new Map(upravitelj.pregledBotova().map((igra) => [igra.igracId, igra]));
    const planovi = new Map(botKontroler.pregledPlanova().map((plan) => [plan.igracId, plan]));
    const greske = botKontroler.pregledGresaka();
    return {
      ok: true,
      vrijemeIso: new Date().toISOString(),
      revizijaPostavki: zapisPostavkiBotova.revizija,
      fond: fondBotova.stanje(),
      botovi: fondBotova.pregled().map((bot) => {
        const igra = igre.get(bot.igracId) ?? null;
        const status = igra?.status ?? bot.rezervacija?.stanje ?? (bot.greskaProfila ? 'tehnicki_kvar' : bot.osvjezavanjeUTijeku ? 'osvjezavanje_profila' : bot.aktivan ? 'slobodan' : 'deaktiviran');
        return {
          ...bot,
          status,
          stanjeOdMs: igra?.pocetakPartijeMs ?? (status === bot.rezervacija?.stanje ? bot.rezervacija.stanjeOd : !igra && !bot.rezervacija ? bot.zadnjaAktivnostMs : null),
          dovrsavaPrijeDeaktivacije: !bot.aktivan && (igra !== null || bot.rezervacija !== null),
          igra,
          plan: igra?.naPotezu ? planovi.get(bot.igracId) ?? null : null,
          greska: greske.get(bot.igracId) ?? null,
        };
      }),
    };
  };
  naJavnaPartijaZavrsila = (partijaId) => {
    const botovi = upravitelj.botoviPartije(partijaId).filter((igracId) => fondBotova.jeBot(igracId));
    if (!botovi.length) { redServis.osvjeziPopunu(); return; }
    const pokusaj = (broj: number) => {
      if (zatvoreno) return;
      void fondBotova.osvjeziProfile(botovi, ucitajIdentiteteBotova).then(() => {
        if (!zatvoreno) redServis.osvjeziPopunu();
      }).catch((greska: unknown) => {
        app.log.error({ greska, partijaId, pokusaj: broj }, 'Osvježavanje profila botova nije uspjelo');
        if (zatvoreno || broj >= postavkeBotova.pokusajiOsvjezavanjaProfila) return;
        const timer = setTimeout(() => {
          timeriOsvjezavanjaBotova.delete(timer);
          pokusaj(broj + 1);
        }, postavkeBotova.odmakOsvjezavanjaProfilaMs * broj);
        timer.unref();
        timeriOsvjezavanjaBotova.add(timer);
      });
    };
    pokusaj(1);
    redServis.osvjeziPopunu();
  };
  const osvjeziNeaktualneProfileBotova = () => {
    if (zatvoreno || popravakProfilaUTijeku) return;
    const igracIdovi = fondBotova.pregled().filter((bot) => bot.aktivan && bot.greskaProfila).map((bot) => bot.igracId);
    if (!igracIdovi.length) return;
    popravakProfilaUTijeku = true;
    void fondBotova.osvjeziProfile(igracIdovi, ucitajIdentiteteBotova).then(() => {
      if (!zatvoreno) redServis.osvjeziPopunu();
    }).catch((greska: unknown) => {
      if (!zatvoreno) app.log.warn({ greska, brojBotova: igracIdovi.length }, 'Periodično osvježavanje profila botova nije uspjelo');
    }).finally(() => { popravakProfilaUTijeku = false; });
  };

  const sobaServis = registrirajPrivatneSobe(io, (sudionici, postavke, kodSobe) =>
    Promise.resolve(upravitelj.zapocniPrivatnuPartiju(sudionici, postavke, kodSobe)),
    {
      maksimalnoSoba: socketOgranicenja.maksimalnoPrivatnihSoba,
      maksimalnoAktivnihPartija: socketOgranicenja.maksimalnoAktivnihPartija,
      brojAktivnihPartija: () => upravitelj.brojAktivnihPartija(),
      mozeStvoritiPartiju: upravitelj.mozePokrenutiPartiju,
      provjeriDogadaj,
      zapisSocketHandlerGreske,
      igracImaAktivnuPartiju: upravitelj.imaAktivnuPartiju,
      razlogBlokadeIgre,
      ukloniIzJavnogReda: redServis.ukloniIzReda,
      dohvatiAktivniSocket: aktivneVeze.dohvatiSocket,
      dopustiVlastitaImena: konfiguracija.DOPUSTI_VLASTITA_IMENA === 'true',
      gracePrekidCekaoniceMs: opcije.gracePrekidPrivatneCekaoniceMs,
    },
  );
  igracImaPrivatnuSobu = sobaServis.imaPrivatnuSobu;

  const treningServis = registrirajTrening(io, {
    omogucen: () => postavkeBotova.treningOmogucen && upravitelj.mozePokrenutiPartiju(),
    // Zagrijavanje: mod iz broja sudionika (čovjek + 1–3 botova profila).
    zapocniTrening: async (sudionici, pravila, botKonfiguracija, botAnalitika) => {
      const broj = sudionici.length;
      const mod =
        broj <= 2 ? ('dva_igraca' as const) : broj === 3 ? ('tri_igraca' as const) : ('cetiri_igraca' as const);
      const { ishod, partijaId } = await upravitelj.zapocniPartiju(sudionici, mod, {
        kontekst: 'trening',
        pravila,
        botKonfiguracija,
        botAnalitika,
      });
      return { ishod, partijaId };
    },
    igracImaAktivnuPartiju: upravitelj.imaAktivnuPartiju,
    igracImaPrivatnuSobu: sobaServis.imaPrivatnuSobu,
    ukloniIzJavnogReda: redServis.ukloniIzReda,
    provjeriDogadaj,
    zapisSocketHandlerGreske,
  });

  registrirajTutorial(io, {
    omogucen: () => postavkeBotova.treningOmogucen && upravitelj.mozePokrenutiPartiju(),
    zapocniTutorial: async (sudionici, botKonfiguracija, botAnalitika) => {
      const { ishod, partijaId } = await upravitelj.zapocniPartiju(sudionici, 'tri_igraca', {
        kontekst: 'tutorial',
        pravila: 'klasicni',
        botKonfiguracija,
        botAnalitika,
      });
      return { ishod, partijaId };
    },
    igracImaAktivnuPartiju: upravitelj.imaAktivnuPartiju,
    igracImaPrivatnuSobu: sobaServis.imaPrivatnuSobu,
    ukloniIzJavnogReda: redServis.ukloniIzReda,
    provjeriDogadaj,
    zapisSocketHandlerGreske,
  });

  const izazovServis = registrirajIzazovSocket(io, {
    omogucen: () => konfiguracija.IZAZOV_OMOGUCEN === 'true' && upravitelj.mozePokrenutiPartiju(),
    igracImaAktivnuPartiju: upravitelj.imaAktivnuPartiju,
    igracImaPrivatnuSobu: sobaServis.imaPrivatnuSobu,
    ukloniIzJavnogReda: redServis.ukloniIzReda,
    provjeriDogadaj,
    zapisSocketHandlerGreske,
    pokreniPartiju: (ulaz) => voditeljIzazova!.pokreniPartiju(ulaz),
  });
  void izazovServis;

  await ponistiPartijeUTijekuUBazi();
  await oznaciNedovrsenePokusajeTehnickimPrekidom();

  dohvatiZivoStanjeBotova = () => ({
    fond: fondBotova.stanje(),
    bot: { ...botKontroler.brojaci },
    trening: { aktivni: upravitelj.brojAktivnihTreninga(), ...treningServis.brojaci },
    zastavice: {
      trening: postavkeBotova.treningOmogucen,
      botoviDvoboj: popunaDvobojUkljucena(),
      botoviTroboj: popunaTrobojUkljucena(),
      botoviCetveroboj: popunaCetverobojUkljucena(),
    },
  });

  let bazaUTijeku = false;
  let bazaTimeout: NodeJS.Timeout | undefined;
  let bazaIstekla = false;
  const provjeriBazu = () => {
    if (zatvoreno) return;
    if (bazaUTijeku) {
      if (bazaIstekla) metrike.zabiljeziBazu(false, 3_000);
      return;
    }
    bazaUTijeku = true;
    bazaIstekla = false;
    const pocetakProvjere = performance.now();
    let istekao = false;
    bazaTimeout = setTimeout(() => {
      istekao = true;
      bazaIstekla = true;
      if (!zatvoreno) metrike.zabiljeziBazu(false, performance.now() - pocetakProvjere);
    }, 3_000);
    bazaTimeout.unref();
    void baza.execute(sql`select 1`).then(() => {
      if (!zatvoreno && !istekao) metrike.zabiljeziBazu(true, performance.now() - pocetakProvjere);
    }, () => {
      if (!zatvoreno && !istekao) metrike.zabiljeziBazu(false, performance.now() - pocetakProvjere);
    }).finally(() => { clearTimeout(bazaTimeout); bazaUTijeku = false; });
  };
  const uzorkujNadzor = () => {
    const fond = fondBotova.stanje();
    metrike.uzorkuj({ veze: io.sockets.sockets.size, partije: upravitelj.brojAktivnihPartija(), treninzi: upravitelj.brojAktivnihTreninga(), slobodniBotovi: fond.slobodni, botoviUPartiji: fond.uPartiji, isteciBotova: upravitelj.brojIstekaBota() - upravitelj.brojNamjernihIstekaBota(), namjerniIsteciBotova: upravitelj.brojNamjernihIstekaBota(), greskeBotova: botKontroler.brojaci.tehnickeGreske }, eventLoop.count > 0 ? eventLoop.percentile(95) / 1e6 : 0);
    eventLoop.reset();
    void alarmi.provjeri(metrike.dohvatiPovijest());
  };
  const timerNadzora = setInterval(uzorkujNadzor, 5_000);
  const timerBaze = setInterval(provjeriBazu, 10_000);
  const timerOsvjezavanjaProfila = setInterval(osvjeziNeaktualneProfileBotova, 60_000);
  timerNadzora.unref();
  timerBaze.unref();
  provjeriBazu();
  uzorkujNadzor();
  zatvoriNadzor = () => {
    for (const timer of timeriOsvjezavanjaBotova) clearTimeout(timer);
    timeriOsvjezavanjaBotova.clear();
    clearInterval(timerNadzora);
    clearInterval(timerBaze);
    clearInterval(timerOsvjezavanjaProfila);
    clearTimeout(bazaTimeout);
    alarmi.zaustavi();
    eventLoop.disable();
  };
  const zaustavi = async () => {
    if (zatvoreno) return;
    zatvoreno = true;
    clearInterval(cistacNepotvrdjenih);
    clearInterval(cistacAuthZapisa);
    clearInterval(cistacSanducica);
    clearInterval(cistacGostIzazova);
    zatvoriNadzor();
    voditeljIzazova?.zaustavi();
    redServis.zaustaviPopunu();
    botKontroler.zaustavi();
    await upravitelj.zaustavi();
    await new Promise<void>((resolve) => io.close(() => resolve()));
    await app.close();
  };

  void import('./avatar/generator.js')
    .then(({ osigurajGeneriraneAvatare }) => osigurajGeneriraneAvatare(ZADANI_AVATAR_CONFIG))
    .catch((greska: unknown) => {
      app.log.warn({ greska }, 'Zadani generirani avatar nije spreman');
    });

  void obradiNeobradeneTop10Dokaze().then((poIgracu) => {
    for (const [igracId, obavijesti] of poIgracu) emitirajNovostiDostignuca(igracId, obavijesti);
  }).catch((greska: unknown) => {
    app.log.error({ greska }, 'Oporavak neobrađenih Top 10 dokaza nije uspio');
  });

  return {
    app,
    io,
    zaustavi,
    brojaciTreninga: treningServis.brojaci,
    brojaciBota: botKontroler.brojaci,
    dohvatiKonfiguracijuBotaPartije: (partijaId) => botKontroler.dohvatiKonfiguracijuPartije(partijaId),
    fondBotova,
    zapocniJavnuPartiju: async (sudionici, mod, pravila) => {
      const botRazrijeseno = razrijesiJavnuBrzu(postavkeBotova);
      const { ishod } = await upravitelj.zapocniPartiju(sudionici, mod, {
        pravila,
        botKonfiguracija: botRazrijeseno.konfiguracija,
        botAnalitika: snimkaBotAnalitikeIzRazrijesenog(botRazrijeseno),
      });
      return ishod;
    },
    voditeljIzazova: voditeljIzazova ?? undefined,
  };
}
