/**
 * Objedinjeni sažetak naslovnice — tanki SQL / postojeći servisi, bez internog HTTP-a.
 * Parcijalne greške vraćaju `null` sekcije (klijent zadržava zadnji uspješan prikaz).
 */
import {
  BROJ_AKTIVNIH_IZAZOVA,
  izgradiAgregateLevela,
  izracunajSazetakZvjezdicaDostignuca,
  kolekcijskiKljucGrupe,
  stanjeIskustva,
  type AvatarConfigV1,
  type NaslovnicaDnevniIzazovSazetak,
  type OdgovorNaslovnicaSazetka,
} from 'zajednicko';
import { and, eq } from 'drizzle-orm';
import { osigurajHashSlikeAvatara } from '../avatar/generator.js';
import { baza } from '../baza/klijent.js';
import {
  dostignucaIgraca,
  igraci,
  napredakDostignucaIgraca,
  otkljucaneGrupeIgraca,
  statistikeModaIgraca,
} from '../baza/shema.js';
import { dohvatiZavrseneChallengeIds } from '../izazovi/pohrana.js';
import { izgradiDtoIzazovaDana } from '../izazovi/dnevni.js';
import { konfiguracija } from '../konfiguracija.js';
import { izgradiOdgovorSazetkaLjestvice } from '../ljestvice/sazetak.js';
import { javniRangIzPolja } from '../igra/javni-rang.js';
import { izgradiStanjeMisijaDto } from '../misije/dto.js';
import { dohvatiNajboljiNizAktivnosti } from '../racuni/aktivnost-dana.js';
import { dohvatiListu, dohvatiSazetak } from '../sanducic/servis.js';

type IgracSesije = typeof igraci.$inferSelect;

/** Ne blokiraj osnovni profil na sporom poretku ljestvica. */
export const LJESTVICE_TIMEOUT_MS = 400;

function izazovOmogucen(): boolean {
  return konfiguracija.IZAZOV_OMOGUCEN === 'true';
}

async function dohvatiBrojOtkljucanihKolekcije(igracId: string): Promise<number> {
  const dopustiVlastitaImena = konfiguracija.DOPUSTI_VLASTITA_IMENA === 'true';
  const grupe = await baza
    .select({ grupa: otkljucaneGrupeIgraca.grupa })
    .from(otkljucaneGrupeIgraca)
    .where(eq(otkljucaneGrupeIgraca.igracId, igracId));
  const kljucevi = new Set<string>();
  for (const redak of grupe) {
    const kljuc = kolekcijskiKljucGrupe(redak.grupa);
    const vrsta = kljuc.split(':')[0] ?? 'ostalo';
    if (!dopustiVlastitaImena && vrsta === 'vlastito_ime') continue;
    kljucevi.add(kljuc);
  }
  return kljucevi.size;
}

async function dohvatiSazetakZvjezdica(
  igracId: string,
  iskustvoUkupno: number,
): Promise<{ ukupnoZvjezdica: number; maksimalnoZvjezdica: number }> {
  const [napredak, otkljucana, najboljiNizAktivnosti] = await Promise.all([
    baza
      .select()
      .from(napredakDostignucaIgraca)
      .where(eq(napredakDostignucaIgraca.igracId, igracId))
      .limit(1),
    baza
      .select({ dostignuceId: dostignucaIgraca.dostignuceId, razina: dostignucaIgraca.razina })
      .from(dostignucaIgraca)
      .where(eq(dostignucaIgraca.igracId, igracId)),
    dohvatiNajboljiNizAktivnosti(igracId),
  ]);
  const razine = new Map(otkljucana.map((redak) => [redak.dostignuceId, redak.razina]));
  const sazetak = izracunajSazetakZvjezdicaDostignuca({
    iskustvoUkupno,
    najboljiNizAktivnosti,
    spremljeneRazine: razine,
    brojac: napredak[0] ?? null,
  });
  return {
    ukupnoZvjezdica: sazetak.ukupnoZvjezdica,
    maksimalnoZvjezdica: sazetak.maksimalnoZvjezdica,
  };
}

async function dohvatiSazetakIzazova(
  igracId: string,
): Promise<NonNullable<OdgovorNaslovnicaSazetka['izazovi']>> {
  const omogucen = izazovOmogucen();
  const ukupno = BROJ_AKTIVNIH_IZAZOVA;
  if (!omogucen) {
    return { omogucen: false, zavrseno: 0, ukupno };
  }
  const zavrseni = await dohvatiZavrseneChallengeIds(igracId);
  const leveli = izgradiAgregateLevela(zavrseni);
  const zavrseno = leveli.reduce((zbroj, level) => zbroj + level.zavrseno, 0);
  return {
    omogucen: true,
    zavrseno: Math.min(Math.max(0, zavrseno), ukupno),
    ukupno,
  };
}

async function dohvatiSazetakDnevnogIzazova(
  igracId: string,
): Promise<NaslovnicaDnevniIzazovSazetak | null> {
  if (!izazovOmogucen()) return null;
  const dnevni = await izgradiDtoIzazovaDana(igracId);
  return {
    lokalniDatum: dnevni.lokalniDatum,
    challengeId: dnevni.challengeId,
    naziv: dnevni.naziv,
    opisCilja: dnevni.opisCilja,
    level: dnevni.level,
    format: dnevni.format,
    varijanta: dnevni.varijanta,
    xpBonusa: dnevni.xpBonusa,
    dovrsenDanas: dnevni.dovrsenDanas,
    statusKataloga: dnevni.statusKataloga,
  };
}

async function dohvatiSazetakMisija(igrac: IgracSesije): Promise<OdgovorNaslovnicaSazetka['misije']> {
  if (igrac.vrsta === 'gost') return null;
  const stanje = await baza.transaction((tx) => izgradiStanjeMisijaDto(tx, igrac.id));
  const dnevneAktivne = stanje.dnevne.aktivne.length;
  const tjedneAktivne = stanje.tjedne.misije.filter((m) => m.status === 'aktivna').length;
  return {
    dnevneAktivne,
    tjedneAktivne,
    ukupnoAktivnih: dnevneAktivne + tjedneAktivne,
    novosti: stanje.novosti,
  };
}

async function dohvatiLjestviceSTimeoutom(
  igracId: string,
  timeoutMs = LJESTVICE_TIMEOUT_MS,
): Promise<NonNullable<OdgovorNaslovnicaSazetka['ljestvice']>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const rezultat = await Promise.race([
      izgradiOdgovorSazetkaLjestvice(igracId).then((odgovor) => ({
        status: odgovor.status,
        izracunatoU: odgovor.izracunatoU,
      })),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('ljestvice-timeout')), timeoutMs);
      }),
    ]);
    return rezultat;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

async function iliNull<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch {
    return null;
  }
}

function nenegativanBroj(vrijednost: unknown): number {
  return typeof vrijednost === 'number' && Number.isFinite(vrijednost) && vrijednost > 0
    ? Math.floor(vrijednost)
    : 0;
}

/** Javne partije: N2=odigrane1v1, N3=statistike_moda, N4=odigrane. */
async function dohvatiOdigraneJavne(igrac: IgracSesije): Promise<number> {
  const n2 = nenegativanBroj(igrac.odigrane1v1);
  const n4 = nenegativanBroj(igrac.odigrane);
  try {
    const [troboj] = await baza
      .select({ odigrane: statistikeModaIgraca.odigrane, pobjede: statistikeModaIgraca.pobjede })
      .from(statistikeModaIgraca)
      .where(
        and(eq(statistikeModaIgraca.igracId, igrac.id), eq(statistikeModaIgraca.mod, 'tri_igraca')),
      )
      .limit(1);
    return n2 + nenegativanBroj(troboj?.odigrane) + n4;
  } catch {
    return n2 + n4;
  }
}

export async function izgradiNaslovnicaSazetak(igrac: IgracSesije): Promise<OdgovorNaslovnicaSazetka> {
  const [trobojRang] = await baza
    .select({ odigrane: statistikeModaIgraca.odigrane, pobjede: statistikeModaIgraca.pobjede })
    .from(statistikeModaIgraca)
    .where(and(eq(statistikeModaIgraca.igracId, igrac.id), eq(statistikeModaIgraca.mod, 'tri_igraca')))
    .limit(1);
  const rang = javniRangIzPolja({
    odigrane1v1: igrac.odigrane1v1,
    pobjede1v1: igrac.pobjede1v1,
    odigrane3p: trobojRang?.odigrane ?? 0,
    pobjede3p: trobojRang?.pobjede ?? 0,
    odigrane: igrac.odigrane,
    pobjede: igrac.pobjede,
  }).rang;
  const iskustvo = stanjeIskustva(igrac.iskustvoUkupno);
  const [
    avatarSlikaHash,
    izazovi,
    dnevniIzazov,
    misije,
    ukupnoOtkljucano,
    dostignuca,
    ljestvice,
    sanducicSazetak,
    sanducicLista,
    odigraneJavne,
  ] = await Promise.all([
      osigurajHashSlikeAvatara(igrac.avatarConfig),
      iliNull(() => dohvatiSazetakIzazova(igrac.id)),
      iliNull(() => dohvatiSazetakDnevnogIzazova(igrac.id)),
      iliNull(() => dohvatiSazetakMisija(igrac)),
      iliNull(() => dohvatiBrojOtkljucanihKolekcije(igrac.id)),
      iliNull(() => dohvatiSazetakZvjezdica(igrac.id, igrac.iskustvoUkupno)),
      iliNull(() => dohvatiLjestviceSTimeoutom(igrac.id)),
      iliNull(() => dohvatiSazetak(igrac.id)),
      iliNull(() => dohvatiListu(igrac.id, { samoNeprocitane: true, limit: 20 })),
      dohvatiOdigraneJavne(igrac),
    ]);

  const profil: OdgovorNaslovnicaSazetka['profil'] = {
    igracId: igrac.id,
    nadimak: igrac.nadimak,
    vrsta: igrac.vrsta,
    avatarId: igrac.avatarId,
    avatarConfig: (igrac.avatarConfig as AvatarConfigV1 | null) ?? null,
    avatarSlikaHash,
    email: igrac.email,
    rang,
    rang1v1: rang,
    iskustvo,
    odigraneJavne,
  };

  // Gost: misije namjerno null. Registriran + pad: također null (ne lažne nule).
  const misijeOdgovor =
    igrac.vrsta === 'gost' ? null : misije === null ? null : misije;

  // Oba dijela sandučića moraju uspjeti — inače null (klijent zadržava prethodnu listu).
  const obavijesti: OdgovorNaslovnicaSazetka['obavijesti'] =
    sanducicSazetak && sanducicLista
      ? {
          brojNeprocitanih: sanducicSazetak.brojNeprocitanih,
          zaNajavu: sanducicSazetak.zaNajavu,
          neprocitane: sanducicLista.poruke,
          sljedeciCursor: sanducicLista.sljedeciCursor,
        }
      : null;

  return {
    ok: true,
    igracId: igrac.id,
    profil,
    izazovi,
    dnevniIzazov,
    misije: misijeOdgovor,
    kolekcija: ukupnoOtkljucano === null ? null : { ukupnoOtkljucano },
    dostignuca,
    ljestvice,
    obavijesti,
  };
}
