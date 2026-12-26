import { and, eq, isNull, or, sql } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { emitirajNovostiDostignuca } from '../dostignuca/obavijesti.js';
import {
  imaJavnuIgruUOtvorenomMjesecu,
  obradiNeobradeneTop10Dokaze,
  zakljucajSnimkuTop10,
  zabiljeziTop10NakonPromjene,
} from '../dostignuca/top10.js';
import { ocistiMemorijuLjestvica } from '../ljestvice/servis.js';
import { objaviOpozivSesijaIgraca } from './sesija-opozivi.js';
import {
  aktivnostIgracaDani,
  analitikaSudjelovanja,
  analitikaTutoriala,
  autentikacijskiHandoff,
  autentikacijskiIdentiteti,
  ciklusiTjednihMisija,
  dnkStatistikeIgraca,
  dodjeleMisija,
  doprinosiMisijama,
  dostignucaIgraca,
  dokaziDostignucaCinkaros,
  dokaziDostignucaCistaPetica,
  dokaziDostignucaDvostrukaKruna,
  dokaziDostignucaImamNastavak,
  dokaziDostignucaJezicniDetektiv,
  dokaziDostignucaMisija,
  dokaziDostignucaPrivatnik,
  dokaziDostignucaNaDvijeFronte,
  dokaziDostignucaRijetkaGrdosija,
  dokaziDostignucaSaljiDalje,
  dokaziDostignucaStaraSkola,
  dokaziDostignucaSvePohvale,
  dokaziDostignucaTjedniPaket,
  dokaziDostignucaTrecaSreca,
  dokaziDostignucaTop10,
  dokaziTop10Ulazaka,
  dotokDnevnihMisija,
  evidencijaDnevnihPobjedaModova,
  eliminacijePoRijeci,
  igraci,
  ishodiMisijaIgara,
  misijeGostMetrici,
  misijeMigracijeGosta,
  migracijaNadimakSanacija0080,
  napredakDostignucaIgraca,
  nagradeMisija,
  nizoviPobjedaIgraca,
  obavijestiIgraca,
  osobniRekordiIgraca,
  oauthTransakcije,
  pohvaleIgre,
  povratneInformacije,
  registracijeNaCekanju,
  rezultatiFormeIgraca,
  sanducicPoruke,
  sanducicPrekretnice,
  nizAktivnostiIgraca,
  otkljucaneGrupeIgraca,
  otkljucaneRijeciIgraca,
  sesije,
  statistikeModaIgraca,
  stanjeMisijaIgraca,
  statistikeRijeciIgraca,
  sudioniciPartije,
  treningRijeciIgraca,
  ucinakPosebneRijeci,
  pobjedeTreninga,
  nagradeMilestoneIzazova,
  pokusajiIzazova,
  zavrseciIzazova,
  zavrseciDnevnogIzazova,
  dnevniCiljeviTreninga,
  zamjeneMisija,
} from '../baza/shema.js';

export type IshodBrisanja = 'obrisan' | 'nije-pronaden' | 'vec-obrisan' | 'zasticen';

type TransakcijaBrisanja = Parameters<Parameters<typeof baza.transaction>[0]>[0];

/**
 * Nulira samo polje koje odgovara obrisanom ID-u.
 * Drugi igrač zadržava dokaz (Šalji dalje / Stara škola čitaju `uzrocnikId`).
 */
export async function anonimizirajUcinakPosebneRijeci(
  transakcija: TransakcijaBrisanja,
  igracId: string,
): Promise<void> {
  await transakcija
    .update(ucinakPosebneRijeci)
    .set({ uzrocnikId: null })
    .where(eq(ucinakPosebneRijeci.uzrocnikId, igracId));
  await transakcija
    .update(ucinakPosebneRijeci)
    .set({ zrtvaId: null })
    .where(eq(ucinakPosebneRijeci.zrtvaId, igracId));
}

async function obrisiRacunUTransakciji(
  transakcija: Parameters<Parameters<typeof baza.transaction>[0]>[0],
  igrac: { id: string; obrisanAt: Date | null; vrsta: 'gost' | 'registriran' | 'admin'; upravljac: 'covjek' | 'bot' },
): Promise<IshodBrisanja> {
  if (igrac.obrisanAt) return 'vec-obrisan';
  // Botovi i admini ne smiju se soft-brisati ovim putem (živ fond / admin pristup).
  if (igrac.upravljac === 'bot' || igrac.vrsta === 'admin') return 'zasticen';

  await transakcija.delete(sesije).where(eq(sesije.igracId, igrac.id));
  await transakcija
    .delete(autentikacijskiIdentiteti)
    .where(eq(autentikacijskiIdentiteti.igracId, igrac.id));
  await transakcija
    .delete(oauthTransakcije)
    .where(eq(oauthTransakcije.inicijalniIgracId, igrac.id));
  await transakcija
    .delete(registracijeNaCekanju)
    .where(eq(registracijeNaCekanju.inicijalniIgracId, igrac.id));
  await transakcija
    .delete(autentikacijskiHandoff)
    .where(
      or(
        eq(autentikacijskiHandoff.inicijalniIgracId, igrac.id),
        and(
          eq(autentikacijskiHandoff.referencaVrsta, 'igrac'),
          eq(autentikacijskiHandoff.referencaId, igrac.id),
        ),
      ),
    );
  await transakcija
    .delete(rezultatiFormeIgraca)
    .where(eq(rezultatiFormeIgraca.igracId, igrac.id));
  await transakcija
    .delete(nizoviPobjedaIgraca)
    .where(eq(nizoviPobjedaIgraca.igracId, igrac.id));
  await transakcija
    .delete(statistikeModaIgraca)
    .where(eq(statistikeModaIgraca.igracId, igrac.id));
  await transakcija
    .delete(osobniRekordiIgraca)
    .where(eq(osobniRekordiIgraca.igracId, igrac.id));
  await transakcija
    .delete(pohvaleIgre)
    .where(eq(pohvaleIgre.igracId, igrac.id));
  await transakcija
    .delete(povratneInformacije)
    .where(eq(povratneInformacije.igracId, igrac.id));
  await transakcija
    .delete(analitikaSudjelovanja)
    .where(eq(analitikaSudjelovanja.igracId, igrac.id));
  await transakcija
    .delete(analitikaTutoriala)
    .where(eq(analitikaTutoriala.igracId, igrac.id));
  await transakcija
    .delete(dokaziDostignucaTrecaSreca)
    .where(eq(dokaziDostignucaTrecaSreca.igracId, igrac.id));
  await transakcija
    .delete(dokaziDostignucaImamNastavak)
    .where(eq(dokaziDostignucaImamNastavak.igracId, igrac.id));
  await transakcija
    .delete(dokaziDostignucaSaljiDalje)
    .where(eq(dokaziDostignucaSaljiDalje.igracId, igrac.id));
  await transakcija
    .delete(dokaziDostignucaStaraSkola)
    .where(eq(dokaziDostignucaStaraSkola.igracId, igrac.id));
  await anonimizirajUcinakPosebneRijeci(transakcija, igrac.id);
  await transakcija
    .update(eliminacijePoRijeci)
    .set({ zrtvaId: null })
    .where(eq(eliminacijePoRijeci.zrtvaId, igrac.id));
  await transakcija
    .update(sudioniciPartije)
    .set({ nadimak: 'Obrisani igrač', iskustvo: 0 })
    .where(eq(sudioniciPartije.igracId, igrac.id));
  await transakcija.delete(statistikeRijeciIgraca).where(eq(statistikeRijeciIgraca.igracId, igrac.id));
  await transakcija.delete(dnkStatistikeIgraca).where(eq(dnkStatistikeIgraca.igracId, igrac.id));
  await transakcija.delete(dokaziDostignucaMisija).where(eq(dokaziDostignucaMisija.igracId, igrac.id));
  await transakcija.delete(dokaziDostignucaPrivatnik).where(eq(dokaziDostignucaPrivatnik.igracId, igrac.id));
  await transakcija.delete(dokaziDostignucaTjedniPaket).where(eq(dokaziDostignucaTjedniPaket.igracId, igrac.id));
  await transakcija.delete(dokaziDostignucaDvostrukaKruna).where(eq(dokaziDostignucaDvostrukaKruna.igracId, igrac.id));
  await transakcija.delete(dokaziDostignucaCistaPetica).where(eq(dokaziDostignucaCistaPetica.igracId, igrac.id));
  await transakcija.delete(dokaziDostignucaSvePohvale).where(eq(dokaziDostignucaSvePohvale.igracId, igrac.id));
  await transakcija.delete(dokaziDostignucaRijetkaGrdosija).where(eq(dokaziDostignucaRijetkaGrdosija.igracId, igrac.id));
  await transakcija.delete(dokaziTop10Ulazaka).where(eq(dokaziTop10Ulazaka.igracId, igrac.id));
  await transakcija.delete(dokaziDostignucaTop10).where(eq(dokaziDostignucaTop10.igracId, igrac.id));
  await transakcija.delete(dokaziDostignucaNaDvijeFronte).where(eq(dokaziDostignucaNaDvijeFronte.igracId, igrac.id));
  await transakcija.delete(dokaziDostignucaJezicniDetektiv).where(eq(dokaziDostignucaJezicniDetektiv.igracId, igrac.id));
  await transakcija.delete(dokaziDostignucaCinkaros).where(eq(dokaziDostignucaCinkaros.igracId, igrac.id));
  await transakcija.delete(evidencijaDnevnihPobjedaModova).where(eq(evidencijaDnevnihPobjedaModova.igracId, igrac.id));
  await transakcija.delete(obavijestiIgraca).where(eq(obavijestiIgraca.igracId, igrac.id));
  await transakcija.delete(sanducicPoruke).where(eq(sanducicPoruke.igracId, igrac.id));
  await transakcija.delete(sanducicPrekretnice).where(eq(sanducicPrekretnice.igracId, igrac.id));
  await transakcija.delete(napredakDostignucaIgraca).where(eq(napredakDostignucaIgraca.igracId, igrac.id));
  await transakcija.delete(dostignucaIgraca).where(eq(dostignucaIgraca.igracId, igrac.id));
  await transakcija.delete(otkljucaneGrupeIgraca).where(eq(otkljucaneGrupeIgraca.igracId, igrac.id));
  await transakcija.delete(otkljucaneRijeciIgraca).where(eq(otkljucaneRijeciIgraca.igracId, igrac.id));
  await transakcija.delete(treningRijeciIgraca).where(eq(treningRijeciIgraca.igracId, igrac.id));
  await transakcija.delete(pobjedeTreninga).where(eq(pobjedeTreninga.igracId, igrac.id));
  await transakcija.delete(doprinosiMisijama).where(eq(doprinosiMisijama.igracId, igrac.id));
  await transakcija.delete(nagradeMisija).where(eq(nagradeMisija.igracId, igrac.id));
  await transakcija.delete(ishodiMisijaIgara).where(eq(ishodiMisijaIgara.igracId, igrac.id));
  await transakcija.delete(misijeGostMetrici).where(eq(misijeGostMetrici.igracId, igrac.id));
  await transakcija.delete(misijeMigracijeGosta).where(eq(misijeMigracijeGosta.igracId, igrac.id));
  await transakcija.delete(zamjeneMisija).where(eq(zamjeneMisija.igracId, igrac.id));
  await transakcija.delete(dodjeleMisija).where(eq(dodjeleMisija.igracId, igrac.id));
  await transakcija.delete(dotokDnevnihMisija).where(eq(dotokDnevnihMisija.igracId, igrac.id));
  await transakcija.delete(ciklusiTjednihMisija).where(eq(ciklusiTjednihMisija.igracId, igrac.id));
  await transakcija.delete(stanjeMisijaIgraca).where(eq(stanjeMisijaIgraca.igracId, igrac.id));
  await transakcija.delete(aktivnostIgracaDani).where(eq(aktivnostIgracaDani.igracId, igrac.id));
  await transakcija.delete(nizAktivnostiIgraca).where(eq(nizAktivnostiIgraca.igracId, igrac.id));
  // Soft-delete ne pokreće ON DELETE CASCADE — Izazov i audit sanacije brišemo eksplicitno.
  // Dnevni reci prije pokušaja da brisanje nikad ne padne na FK.
  await transakcija.delete(zavrseciDnevnogIzazova).where(eq(zavrseciDnevnogIzazova.igracId, igrac.id));
  await transakcija.delete(dnevniCiljeviTreninga).where(eq(dnevniCiljeviTreninga.igracId, igrac.id));
  await transakcija.delete(nagradeMilestoneIzazova).where(eq(nagradeMilestoneIzazova.igracId, igrac.id));
  await transakcija.delete(zavrseciIzazova).where(eq(zavrseciIzazova.igracId, igrac.id));
  await transakcija.delete(pokusajiIzazova).where(eq(pokusajiIzazova.igracId, igrac.id));
  await transakcija.delete(migracijaNadimakSanacija0080).where(eq(migracijaNadimakSanacija0080.igracId, igrac.id));
  await transakcija
    .update(igraci)
    .set({
      vrsta: 'registriran',
      nadimak: 'Obrisani igrač',
      avatarId: 0,
      avatarConfig: null,
      avatarRevision: 0,
      email: null,
      emailNaCekanju: null,
      lozinkaHash: null,
      resetLozinkeVerzija: sql`${igraci.resetLozinkeVerzija} + 1`,
      emailPotvrdjen: false,
      emailPotvrdaZatrazenAt: null,
      emailPotvrdaPoslanaAt: null,
      potvrdaDob16: false,
      uvjetiVerzija: null,
      uvjetiPrihvaceniAt: null,
      registriranAt: null,
      obrisanAt: new Date(),
      odigrane: 0,
      pobjede: 0,
      eliminacijeUkupno: 0,
      bodoviUkupno: 0,
      odigrane1v1: 0,
      pobjede1v1: 0,
      eliminacije1v1: 0,
      bodovi1v1: 0,
      // PR09: reset univerzalnog ranga uz legacy brojače.
      rangSumaJedinica: 0,
      rangBrojPartija: 0,
      iskustvoUkupno: 0,
      dovrseneIgre: 0,
    })
    .where(and(eq(igraci.id, igrac.id), isNull(igraci.obrisanAt)));

  return 'obrisan';
}

export interface RezultatBrisanjaRacuna {
  ishod: IshodBrisanja;
  /** Top 10 snimku treba izračunati nakon commita, bez row locka obrisanog računa. */
  osvjeziLjestvicu: boolean;
  top10OpazenoU: Date | null;
}

async function osvjeziLjestvicuAkoTreba(
  tx: TransakcijaBrisanja,
  igracId: string,
): Promise<Date | null> {
  const opazenoU = new Date();
  return (await imaJavnuIgruUOtvorenomMjesecu(tx, igracId, opazenoU))
    ? opazenoU
    : null;
}

export async function dovrsiTop10NakonBrisanja(): Promise<void> {
  try {
    const poIgracu = await obradiNeobradeneTop10Dokaze();
    for (const [igracId, obavijesti] of poIgracu) emitirajNovostiDostignuca(igracId, obavijesti);
    ocistiMemorijuLjestvica();
  } catch (greska) {
    console.error('Top 10 nakon brisanja računa nije obrađen:', greska);
  }
}

async function obrisiZakljucanogIgraca(
  transakcija: TransakcijaBrisanja,
  igrac: { id: string; obrisanAt: Date | null; vrsta: 'gost' | 'registriran' | 'admin'; upravljac: 'covjek' | 'bot' },
): Promise<RezultatBrisanjaRacuna> {
  const ishod = await obrisiRacunUTransakciji(transakcija, igrac);
  if (ishod !== 'obrisan') {
    return { ishod, osvjeziLjestvicu: false, top10OpazenoU: null };
  }
  const top10OpazenoU = await osvjeziLjestvicuAkoTreba(transakcija, igrac.id);
  if (top10OpazenoU) {
    await zabiljeziTop10NakonPromjene(transakcija, {
      // PR11: tri formata; isti red kao REDOSLIJED_MODOVA_TOP10.
      modovi: ['cetiri_igraca', 'dva_igraca', 'tri_igraca'],
      opazenoU: top10OpazenoU,
      izvor: 'brisanje',
      partijaId: null,
    });
  }
  return {
    ishod,
    osvjeziLjestvicu: top10OpazenoU !== null,
    top10OpazenoU,
  };
}

async function obrisiPoIdUnutar(transakcija: TransakcijaBrisanja, igracId: string): Promise<RezultatBrisanjaRacuna> {
  await zakljucajSnimkuTop10(transakcija);
  const [igrac] = await transakcija
    .select({
      id: igraci.id,
      obrisanAt: igraci.obrisanAt,
      vrsta: igraci.vrsta,
      upravljac: igraci.upravljac,
    })
    .from(igraci)
    .where(eq(igraci.id, igracId))
    .limit(1)
    .for('update');
  if (!igrac) {
    return {
      ishod: 'nije-pronaden',
      osvjeziLjestvicu: false,
      top10OpazenoU: null,
    };
  }
  return obrisiZakljucanogIgraca(transakcija, igrac);
}

export async function obrisiRacun(email: string, potvrdi: boolean): Promise<IshodBrisanja> {
  const normaliziraniEmail = email.trim().toLowerCase();
  if (!normaliziraniEmail) throw new Error('Obavezan je --email=<adresa>.');
  if (!potvrdi) throw new Error('Brisanje nije potvrđeno. Dodaj --potvrdi.');

  let osvjezi = false;
  let top10OpazenoU: Date | null = null;
  let obrisaniIgracId: string | undefined;
  const ishod = await baza.transaction(async (transakcija) => {
    await zakljucajSnimkuTop10(transakcija);
    const [igrac] = await transakcija
      .select({
        id: igraci.id,
        email: igraci.email,
        obrisanAt: igraci.obrisanAt,
        vrsta: igraci.vrsta,
        upravljac: igraci.upravljac,
      })
      .from(igraci)
      .where(sql`lower(${igraci.email}) = ${normaliziraniEmail}`)
      .limit(1)
      .for('update');

    if (!igrac) return 'nije-pronaden';
    const rezultat = await obrisiZakljucanogIgraca(transakcija, igrac);
    osvjezi = rezultat.osvjeziLjestvicu;
    top10OpazenoU = rezultat.top10OpazenoU;
    if (rezultat.ishod === 'obrisan') obrisaniIgracId = igrac.id;
    return rezultat.ishod;
  });
  if (obrisaniIgracId) objaviOpozivSesijaIgraca(obrisaniIgracId);
  if (osvjezi && top10OpazenoU) {
    await dovrsiTop10NakonBrisanja();
  }
  return ishod;
}

export function obrisiRacunPoId(igracId: string): Promise<IshodBrisanja>;
export function obrisiRacunPoId(igracId: string, transakcija: TransakcijaBrisanja): Promise<RezultatBrisanjaRacuna>;
export async function obrisiRacunPoId(
  igracId: string,
  transakcija?: TransakcijaBrisanja,
): Promise<IshodBrisanja | RezultatBrisanjaRacuna> {
  if (transakcija) return obrisiPoIdUnutar(transakcija, igracId);
  let osvjezi = false;
  let top10OpazenoU: Date | null = null;
  const ishod = await baza.transaction(async (unutarnja) => {
    const rezultat = await obrisiPoIdUnutar(unutarnja, igracId);
    osvjezi = rezultat.osvjeziLjestvicu;
    top10OpazenoU = rezultat.top10OpazenoU;
    return rezultat.ishod;
  });
  if (ishod === 'obrisan' || ishod === 'vec-obrisan') objaviOpozivSesijaIgraca(igracId);
  if (osvjezi && top10OpazenoU) {
    await dovrsiTop10NakonBrisanja();
  }
  return ishod;
}
