import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  izracunajRazinuDostignuca,
  DEFINICIJE_DOSTIGNUCA,
  ZADANI_PRAVILNIK,
  spojiTezinuUMasku,
  type MetrikeMisijaIgre,
  type ModPartije,
  type ObavijestOtkljucanogDostignuca,
  type ProfilBotaIzazova,
} from 'zajednicko';
import { baza } from '../baza/klijent.js';
import { dostignucaIgraca, igraci, napredakDostignucaIgraca, otkljucaneGrupeIgraca, pobjedeTreninga } from '../baza/shema.js';
import { emitirajNovostiDostignuca } from '../dostignuca/obavijesti.js';
import { dohvatiIshodMisija, obracunajMisijeZaIgraca, type IshodMisijaPayload } from '../misije/obracun.js';
import { dohvatiGostMetrikeMisija, spremiGostMetrikeMisija } from '../misije/gost-metrici.js';
import { emitirajPromjeneSanducica, stvoriPorukeZvjezdica } from '../sanducic/okidaci.js';

const PRAGOVI_ZAGRIJANOG = [1, 5, 20, 50, 100] as const;
const PRAGOVI_UTRENIRANI = [1, 2, 3, 4] as const;

export type RezultatTreningPobjede = {
  pobjede: number;
  novaRazina: number;
  maksimalnaRazina: number;
  novaRazinaUtrenirani: number;
  maksimalnaRazinaUtrenirani: number;
  ishodMisija: IshodMisijaPayload | null;
  metrikeMisijaGosta: MetrikeMisijaIgre | null;
};

export async function zabiljeziPobjeduTreninga(
  treningId: string,
  igracId: string,
  zavrsenoU: Date = new Date(),
  metrike?: {
    mod: ModPartije;
    plasman: number;
    nacinIspadanja: string;
    prihvaceneRijeci: number;
    najduziNiz: number;
    /** XP prije word XP-a; ako je word XP već upisan, mora biti eksplicitno. */
    iskustvoPrijePartije?: number;
    /** #194: težina botova za Utrenirani. */
    profileId?: ProfilBotaIzazova;
  },
): Promise<RezultatTreningPobjede | null> {
  const rezultat = await baza.transaction(async (tx) => {
    const [igrac] = await tx.select({
      vrsta: igraci.vrsta,
      upravljac: igraci.upravljac,
      obrisanAt: igraci.obrisanAt,
      iskustvoUkupno: igraci.iskustvoUkupno,
    })
      .from(igraci).where(eq(igraci.id, igracId)).for('update');
    if (!igrac || igrac.upravljac !== 'covjek' || igrac.obrisanAt !== null) {
      return null;
    }
    const jeRegistriran = igrac.vrsta === 'registriran' || igrac.vrsta === 'admin';

    const [pobjeda] = await tx.insert(pobjedeTreninga).values({
      treningId,
      igracId,
      zavrseno: zavrsenoU,
    }).onConflictDoNothing().returning({ treningId: pobjedeTreninga.treningId });

    if (!pobjeda) {
      const ishodMisija = jeRegistriran ? await dohvatiIshodMisija(tx, igracId, 'trening', treningId) : null;
      const metrikeMisijaGosta = jeRegistriran
        ? null
        : await dohvatiGostMetrikeMisija(tx, igracId, 'trening', treningId);
      const [napredak] = await tx.select({ treningPobjede: napredakDostignucaIgraca.treningPobjede })
        .from(napredakDostignucaIgraca).where(eq(napredakDostignucaIgraca.igracId, igracId));
      return {
        pobjede: napredak?.treningPobjede ?? 0,
        novaRazina: 0,
        maksimalnaRazina: PRAGOVI_ZAGRIJANOG.length,
        novaRazinaUtrenirani: 0,
        maksimalnaRazinaUtrenirani: PRAGOVI_UTRENIRANI.length,
        ishodMisija,
        metrikeMisijaGosta,
        obavijesti: [] as ObavijestOtkljucanogDostignuca[],
        sanducicZvjezdica: 0,
      };
    }

    const [napredakPrije] = await tx.select({
      treningTezineMaska: napredakDostignucaIgraca.treningTezineMaska,
    }).from(napredakDostignucaIgraca).where(eq(napredakDostignucaIgraca.igracId, igracId));

    const tezina = metrike?.profileId;
    const spoji = tezina
      ? spojiTezinuUMasku(napredakPrije?.treningTezineMaska ?? 0, tezina)
      : { maska: napredakPrije?.treningTezineMaska ?? 0, nova: false, broj: 0 };

    const [napredak] = await tx.insert(napredakDostignucaIgraca).values({
      igracId,
      treningPobjede: 1,
      treningTezineMaska: spoji.maska,
      treningTezinePobjede: spoji.broj,
    }).onConflictDoUpdate({
      target: napredakDostignucaIgraca.igracId,
      set: {
        treningPobjede: sql`${napredakDostignucaIgraca.treningPobjede} + 1`,
        ...(spoji.nova
          ? {
            treningTezineMaska: spoji.maska,
            treningTezinePobjede: spoji.broj,
          }
          : {}),
        azurirano: new Date(),
      },
    }).returning({
      treningPobjede: napredakDostignucaIgraca.treningPobjede,
      treningTezinePobjede: napredakDostignucaIgraca.treningTezinePobjede,
    });
    if (!napredak) throw new Error('Nije moguće spremiti napredak treninga.');

    const definicija = DEFINICIJE_DOSTIGNUCA.find((stavka) => stavka.id === 'zagrijan');
    if (!definicija) throw new Error('Nedostaje definicija dostignuća Zagrijan.');
    const prije = izracunajRazinuDostignuca(definicija, napredak.treningPobjede - 1);
    const poslije = izracunajRazinuDostignuca(definicija, napredak.treningPobjede);
    let novaRazina = 0;
    let novaRazinaUtrenirani = 0;
    let sanducicZvjezdica = 0;
    if (poslije > prije) {
      novaRazina = poslije;
      await tx.insert(dostignucaIgraca).values({
        igracId,
        dostignuceId: 'zagrijan',
        razina: poslije,
        prvoOtkljucano: zavrsenoU,
        zadnjeOtkljucavanje: zavrsenoU,
      }).onConflictDoUpdate({
        target: [dostignucaIgraca.igracId, dostignucaIgraca.dostignuceId],
        set: { razina: poslije, zadnjeOtkljucavanje: zavrsenoU },
      });
      sanducicZvjezdica = await stvoriPorukeZvjezdica({
        igracId,
        dostignuceId: 'zagrijan',
        staraRazina: prije,
        novaRazina: poslije,
        tx,
        izvorTip: 'trening',
        izvorId: treningId,
      });
    }

    const defUtrenirani = DEFINICIJE_DOSTIGNUCA.find((stavka) => stavka.id === 'utrenirani');
    if (!defUtrenirani) throw new Error('Nedostaje definicija dostignuća Utrenirani.');
    if (spoji.nova) {
      const prijeU = izracunajRazinuDostignuca(defUtrenirani, spoji.broj - 1);
      const poslijeU = izracunajRazinuDostignuca(defUtrenirani, spoji.broj);
      if (poslijeU > prijeU) {
        novaRazinaUtrenirani = poslijeU;
        await tx.insert(dostignucaIgraca).values({
          igracId,
          dostignuceId: 'utrenirani',
          razina: poslijeU,
          prvoOtkljucano: zavrsenoU,
          zadnjeOtkljucavanje: zavrsenoU,
        }).onConflictDoUpdate({
          target: [dostignucaIgraca.igracId, dostignucaIgraca.dostignuceId],
          set: { razina: poslijeU, zadnjeOtkljucavanje: zavrsenoU },
        });
        sanducicZvjezdica += await stvoriPorukeZvjezdica({
          igracId,
          dostignuceId: 'utrenirani',
          staraRazina: prijeU,
          novaRazina: poslijeU,
          tx,
          izvorTip: 'trening',
          izvorId: treningId,
        });
      }
    }

    // PR08: klasični trening smije biti tri_igraca; nije javni Troboj (politika trening izolira agregate).
    const modTreninga = metrike?.mod ?? 'dva_igraca';
    // HINT PR12: trening ne napreduje D21–W24 (kontekst trening + filter).
    // Polja pravila/dokaza moraju postojati jer je MetrikeMisijaIgre strogi tip.
    const potpuneMetrike: MetrikeMisijaIgre = {
      izvorId: treningId,
      kontekst: 'trening',
      mod: modTreninga,
      igracId,
      zavrsenoU,
      plasman: metrike?.plasman ?? 1,
      nacinIspadanja: metrike?.nacinIspadanja ?? 'pobjednik',
      prihvaceneRijeci: metrike?.prihvaceneRijeci ?? 0,
      najduziNiz: metrike?.najduziNiz ?? 0,
      dugeRijeci: 0,
      jakoDugeRijeci: 0,
      rijetkeRijeci: 0,
      jakoRijetkeRijeci: 0,
      dugeIRijetkeRijeci: 0,
      eliminacije: 0,
      kaladontIzvedbe: 0,
      razlicitiPoceci: [],
      pravila: ZADANI_PRAVILNIK,
      odabranaPravila: ZADANI_PRAVILNIK,
      spojeniDvoboj: false,
      uspjesniDokazi: 0,
      kaladontSljedeciUzTriPlus: 0,
    };

    // Nakon word XP-a DB već uključuje partijski XP; prije mora biti vrijednost s početka partije.
    const iskustvoNakonPartije = igrac.iskustvoUkupno;
    const iskustvoPrijePartije = metrike?.iskustvoPrijePartije ?? iskustvoNakonPartije;
    const ishodMisija = jeRegistriran
      ? await obracunajMisijeZaIgraca(tx, potpuneMetrike, iskustvoNakonPartije, iskustvoPrijePartije)
      : null;
    const metrikeMisijaGosta = jeRegistriran
      ? null
      : await spremiGostMetrikeMisija(tx, potpuneMetrike);

    return {
      pobjede: napredak.treningPobjede,
      novaRazina,
      maksimalnaRazina: PRAGOVI_ZAGRIJANOG.length,
      novaRazinaUtrenirani,
      maksimalnaRazinaUtrenirani: PRAGOVI_UTRENIRANI.length,
      ishodMisija,
      metrikeMisijaGosta,
      obavijesti: ishodMisija?.noveObavijesti ?? [],
      sanducicZvjezdica,
    };
  });

  if (rezultat?.obavijesti.length) emitirajNovostiDostignuca(igracId, rezultat.obavijesti);
  if (rezultat && (
    rezultat.sanducicZvjezdica > 0
    || (rezultat.ishodMisija?.novaDostignuca.length ?? 0) > 0
  )) {
    emitirajPromjeneSanducica([igracId]);
  }
  if (!rezultat) return null;
  return {
    pobjede: rezultat.pobjede,
    novaRazina: rezultat.novaRazina,
    maksimalnaRazina: rezultat.maksimalnaRazina,
    novaRazinaUtrenirani: rezultat.novaRazinaUtrenirani,
    maksimalnaRazinaUtrenirani: rezultat.maksimalnaRazinaUtrenirani,
    ishodMisija: rezultat.ishodMisija,
    metrikeMisijaGosta: rezultat.metrikeMisijaGosta,
  };
}

export async function promovirajTreningGrupe(igracId: string, grupe: readonly string[]) {
  if (!grupe.length) return [];
  return baza.update(otkljucaneGrupeIgraca).set({ zaDostignuca: true })
    .where(and(eq(otkljucaneGrupeIgraca.igracId, igracId), eq(otkljucaneGrupeIgraca.zaDostignuca, false), inArray(otkljucaneGrupeIgraca.grupa, [...grupe])))
    .returning({ grupa: otkljucaneGrupeIgraca.grupa });
}
