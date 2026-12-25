/**
 * Upravljanje privatnim sobama za igru (2-8 igrača, prilagođena pravila i ljestvica sobe).
 */
import {
  SVE_VRSTE_RIJECI,
  stanjeIskustva,
  ZADANI_PRAVILNIK,
  type PostavkePrivatneSobe,
  type StanjePrivatneSobe,
  type AvatarConfigV1,
} from 'zajednicko';
import type { KaladontIo, KaladontSocket } from '../server.js';
import type { StavkaReda } from '../red/red-cekanja.js';
import { z } from 'zod';
import { hashSlikeAvatara } from '../avatar/hash.js';
import { iskustvoClanaNakonPartije } from '../igra/iskustvo-veze.js';
import { javniRangIzPolja } from '../igra/javni-rang.js';
import type { ProvjeriOgranicenjeDogadaja } from '../sigurnost/socket-ogranicenja.js';
import { omotajSocketHandler, type ZapisSocketHandlerGreske } from '../sigurnost/socket-handler.js';

const ShemaVrstaRijeci = z.enum([
  'imenica',
  'glagol',
  'pridjev',
  'prilog',
  'zamjenica',
  'broj',
  'prijedlog',
  'veznik',
  'cestica',
  'uzvik',
  'vlastito_ime',
]);

const ShemaPostavkePrivatneSobe = z
  .object({
    trajanjePotezaSek: z.union([z.literal(0), z.literal(15), z.literal(30), z.literal(60)]).optional(),
    dopusteneVrste: z.array(ShemaVrstaRijeci).max(11).optional(),
    eliminacijskiBodovi: z.boolean().optional(),
    pravila: z.enum(['klasicni', 'ka_zna', 'dokazi_nastavak']).optional(),
  })
  .strict();

const ShemaStvoriSobu = z
  .object({ postavke: ShemaPostavkePrivatneSobe.optional() })
  .strict()
  .optional();

const ShemaKodSobe = z
  .object({ kod: z.string().trim().regex(/^[A-Z0-9]{6}$/i) })
  .strict();

const ShemaIzbaciIzSobe = z
  .object({ igracId: z.string().uuid() })
  .strict();

const PORUKA_NEVALJANOG_PAYLOADA = 'Poslane postavke nisu ispravne.';

const ALFABET_KODA = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function generirajKodSobe(): string {
  let rez = '';
  for (let i = 0; i < 6; i += 1) {
    rez += ALFABET_KODA[Math.floor(Math.random() * ALFABET_KODA.length)];
  }
  return rez;
}

const SOBA_PREFIX = (kod: string) => `soba:${kod.toUpperCase()}`;
const TRAJANJE_NEAKTIVNE_SOBE_MS = 15 * 60_000;
/** Grace za privremeni prekid veze u privatnoj čekaonici (#141). */
export const GRACE_PREKID_PRIVATNE_CEKAONICE_MS = 300_000;

type ClanSobeInterni = {
  igracId: string;
  vrsta: 'gost' | 'registriran' | 'admin';
  nadimak: string;
  avatarId: number;
  avatarConfig: AvatarConfigV1 | null;
  avatarRevision: number;
  rang: string | null;
  odigrane: number;
  pobjede: number;
  bodoviUkupno: number;
  odigrane1v1?: number;
  pobjede1v1?: number;
  bodovi1v1?: number;
  odigrane3p?: number;
  pobjede3p?: number;
  /** PR09 univerzalni rang. */
  rangBrojPartija?: number;
  rangSumaJedinica?: number;
  iskustvoUkupno?: number;
  privremenoOdspojen?: boolean;
};

export interface Soba {
  kod: string;
  vlasnikId: string;
  postavke: PostavkePrivatneSobe;
  clanoviMap: Map<string, ClanSobeInterni>;
  partijaId: string | null;
  status: 'cekanje' | 'u_tijeku' | 'zavrsena';
  brisanjeTimer: NodeJS.Timeout | null;
  graceTimeri: Map<string, NodeJS.Timeout>;
  pobjedeUSeriji: Map<string, number>;
  bodoviUSeriji: Map<string, number>;
  obradenePartije: Set<string>;
  izbaceniIds: Set<string>;
}

export function dodijeliRezultatSobeAkoNijeObraden(
  soba: Pick<Soba, 'obradenePartije' | 'pobjedeUSeriji' | 'bodoviUSeriji'>,
  partijaId: string,
  pobjednikId: string,
  rezultati: { igracId: string; bodovi: number }[],
): void {
  if (soba.obradenePartije.has(partijaId)) return;
  soba.obradenePartije.add(partijaId);

  const trenutnePobjede = (soba.pobjedeUSeriji.get(pobjednikId) ?? 0) + 1;
  soba.pobjedeUSeriji.set(pobjednikId, trenutnePobjede);

  for (const rezultat of rezultati) {
    const stariBodovi = soba.bodoviUSeriji.get(rezultat.igracId) ?? 0;
    soba.bodoviUSeriji.set(rezultat.igracId, stariBodovi + rezultat.bodovi);
  }
}

function normalizirajPostavke(
  p: Partial<PostavkePrivatneSobe> | undefined,
  dopustiVlastitaImena: boolean,
): PostavkePrivatneSobe {
  const trajanjePotezaSek =
    p?.trajanjePotezaSek === 0 || p?.trajanjePotezaSek === 15 || p?.trajanjePotezaSek === 60
      ? p.trajanjePotezaSek
      : 30;

  const dostupneVrste = dopustiVlastitaImena
    ? SVE_VRSTE_RIJECI
    : SVE_VRSTE_RIJECI.filter((vrsta) => vrsta !== 'vlastito_ime');
  const dopusteniSkup = new Set(p?.dopusteneVrste ?? []);
  const filtrirane = dostupneVrste.filter((v) => dopusteniSkup.has(v));
  const dopusteneVrste = filtrirane.length > 0
    ? dostupneVrste.filter((vrsta) => vrsta === 'imenica' || dopusteniSkup.has(vrsta))
    : [...dostupneVrste];

  return {
    trajanjePotezaSek,
    dopusteneVrste,
    eliminacijskiBodovi: Boolean(p?.eliminacijskiBodovi),
    pravila: p?.pravila ?? ZADANI_PRAVILNIK,
  };
}

export function registrirajPrivatneSobe(
  io: KaladontIo,
  zapocniPrivatnuPartiju: (
    sudionici: StavkaReda[],
    postavke: PostavkePrivatneSobe,
    kodSobe: string,
  ) => string | Promise<string>,
  opcije: {
    maksimalnoSoba: number;
    maksimalnoAktivnihPartija: number;
    brojAktivnihPartija: () => number;
    mozeStvoritiPartiju: () => boolean;
    provjeriDogadaj: ProvjeriOgranicenjeDogadaja;
    zapisSocketHandlerGreske: ZapisSocketHandlerGreske;
    igracImaAktivnuPartiju: (igracId: string) => boolean;
    razlogBlokadeIgre: (socket: KaladontSocket) => Promise<{ kod: 'EMAIL_NIJE_POTVRDEN'; poruka: string } | null>;
    ukloniIzJavnogReda: (igracId: string) => void;
    dopustiVlastitaImena?: boolean;
    /** Override grace perioda (samo testovi). */
    gracePrekidCekaoniceMs?: number;
    /** RS-18: jedina veza čije se iskustvo smije prepisati na člana sobe. */
    dohvatiAktivniSocket?: (igracId: string) => KaladontSocket | undefined;
  },
) {
  const dopustiVlastitaImena = opcije.dopustiVlastitaImena !== false;
  const gracePrekidMs = opcije.gracePrekidCekaoniceMs ?? GRACE_PREKID_PRIVATNE_CEKAONICE_MS;
  const sobe = new Map<string, Soba>(); // kod -> Soba
  const sobaPoIgracu = new Map<string, string>(); // igracId -> kod

  function ponistiBrisanjeSobe(soba: Soba) {
    if (soba.brisanjeTimer) {
      clearTimeout(soba.brisanjeTimer);
      soba.brisanjeTimer = null;
    }
  }

  function ponistiGracePrekid(soba: Soba, igracId: string) {
    const timer = soba.graceTimeri.get(igracId);
    if (!timer) return;
    clearTimeout(timer);
    soba.graceTimeri.delete(igracId);
  }

  function ponistiSveGraceTimere(soba: Soba) {
    for (const timer of soba.graceTimeri.values()) clearTimeout(timer);
    soba.graceTimeri.clear();
  }

  function zakaziBrisanjeSobe(soba: Soba, odgodaMs = 300_000) {
    ponistiBrisanjeSobe(soba);
    soba.brisanjeTimer = setTimeout(() => {
      soba.brisanjeTimer = null;
      ponistiSveGraceTimere(soba);
      for (const [igracId, kod] of sobaPoIgracu.entries()) {
        if (kod === soba.kod) sobaPoIgracu.delete(igracId);
      }
      sobe.delete(soba.kod);
    }, odgodaMs);
    soba.brisanjeTimer.unref();
  }

  function zatvoriSobuZbogVlasnika(soba: Soba): void {
    ponistiBrisanjeSobe(soba);
    ponistiSveGraceTimere(soba);
    const sobaSocketi = io.sockets.adapter.rooms.get(SOBA_PREFIX(soba.kod));
    if (sobaSocketi) {
      for (const socketId of sobaSocketi) {
        const socket = io.sockets.sockets.get(socketId);
        socket?.emit('soba:vlasnik-napustio', { kod: soba.kod });
        socket?.leave(SOBA_PREFIX(soba.kod));
      }
    }
    for (const igracId of soba.clanoviMap.keys()) {
      if (sobaPoIgracu.get(igracId) === soba.kod) sobaPoIgracu.delete(igracId);
    }
    sobe.delete(soba.kod);
  }

  function zavrsiGracePrekid(soba: Soba, igracId: string) {
    if (!sobe.has(soba.kod) || !soba.clanoviMap.has(igracId)) return;

    if (soba.vlasnikId === igracId) {
      zatvoriSobuZbogVlasnika(soba);
      return;
    }

    soba.clanoviMap.delete(igracId);
    if (sobaPoIgracu.get(igracId) === soba.kod) sobaPoIgracu.delete(igracId);

    if (soba.clanoviMap.size === 0) {
      zakaziBrisanjeSobe(soba, TRAJANJE_NEAKTIVNE_SOBE_MS);
    } else {
      zakaziBrisanjeSobe(soba, TRAJANJE_NEAKTIVNE_SOBE_MS);
      emitirajStanje(soba);
    }
  }

  function zakaziGracePrekid(soba: Soba, igracId: string) {
    ponistiGracePrekid(soba, igracId);
    const timer = setTimeout(() => {
      soba.graceTimeri.delete(igracId);
      zavrsiGracePrekid(soba, igracId);
    }, gracePrekidMs);
    timer.unref();
    soba.graceTimeri.set(igracId, timer);
  }

  function izradiStanje(soba: Soba, mojIgracId: string): StanjePrivatneSobe {
    const clanovi = [...soba.clanoviMap.values()].map((c) => {
      // PR09: jedan univerzalni rang; vratiVeciRang više ne određuje prikaz.
      const rang = javniRangIzPolja(c).rang;

      return {
        igracId: c.igracId,
        nadimak: c.nadimak,
        jeGost: c.vrsta === 'gost',
        avatarId: c.avatarId,
        avatarConfig: c.avatarConfig,
        avatarSlikaHash: hashSlikeAvatara(c.avatarConfig),
        avatarRevision: c.avatarRevision,
        rang: rang === 'Piskaralo' ? null : rang,
        razina: stanjeIskustva(c.iskustvoUkupno ?? 0).razina,
        jeVlasnik: c.igracId === soba.vlasnikId,
        pobjedeUSobi: soba.pobjedeUSeriji.get(c.igracId) ?? 0,
        bodoviUSobi: soba.bodoviUSeriji.get(c.igracId) ?? 0,
        ...(c.privremenoOdspojen ? { privremenoOdspojen: true as const } : {}),
      };
    });

    clanovi.sort((a, b) => b.bodoviUSobi - a.bodoviUSobi || b.pobjedeUSobi - a.pobjedeUSobi);

    return {
      kod: soba.kod,
      mojIgracId,
      postavke: soba.postavke,
      vlasnikId: soba.vlasnikId,
      clanovi,
      partijaId: soba.partijaId,
      status: soba.status,
    };
  }

  function emitirajStanje(soba: Soba) {
    const ioSoba = io.sockets.adapter.rooms.get(SOBA_PREFIX(soba.kod));
    if (!ioSoba) return;
    for (const socketId of ioSoba) {
      const socket = io.sockets.sockets.get(socketId);
      if (socket) {
        socket.emit('soba:stanje', izradiStanje(soba, socket.data.igracId));
      }
    }
  }

  /** Tko je još u socket sobi. Prekid u partiji ne stavlja privremenoOdspojen. */
  function clanJeSpojen(soba: Soba, igracId: string): boolean {
    const sobaSocketi = io.sockets.adapter.rooms.get(SOBA_PREFIX(soba.kod));
    if (!sobaSocketi) return false;
    for (const socketId of sobaSocketi) {
      if (io.sockets.sockets.get(socketId)?.data.igracId === igracId) return true;
    }
    return false;
  }

  /**
   * Vlasništvo ide spojenom članu. Inače prvi preostali ključ može biti
   * netko tko je ispustio vezu usred partije, a soba se nakon kraja ne može pokrenuti.
   */
  function sljedeciSpojeniVlasnik(soba: Soba): string | undefined {
    const clanovi = [...soba.clanoviMap.keys()];
    return clanovi.find((id) => clanJeSpojen(soba, id)) ?? clanovi[0];
  }

  function izadjiIzSobe(socket: KaladontSocket) {
    const igracId = socket.data.igracId;
    const kod = sobaPoIgracu.get(igracId);
    if (!kod) return;

    const soba = sobe.get(kod);
    if (!soba) {
      sobaPoIgracu.delete(igracId);
      return;
    }

    if (soba.vlasnikId === igracId && soba.status !== 'u_tijeku') {
      zatvoriSobuZbogVlasnika(soba);
      return;
    }

    ponistiGracePrekid(soba, igracId);
    socket.leave(SOBA_PREFIX(kod));

    const bioVlasnik = soba.vlasnikId === igracId;
    // Namjerni izlazak briše članstvo i dok partija traje (#292). Inače
    // eliminirani igrač ostane u sobaPoIgracu, Brza igra vrati VEC_U_SOBI,
    // a „Izađi” se vrti u krug jer se članstvo nikad ne skine.
    soba.clanoviMap.delete(igracId);
    if (sobaPoIgracu.get(igracId) === kod) sobaPoIgracu.delete(igracId);

    if (bioVlasnik && soba.status === 'u_tijeku') {
      const sljedeci = sljedeciSpojeniVlasnik(soba);
      if (sljedeci) soba.vlasnikId = sljedeci;
    }

    if (soba.clanoviMap.size === 0) {
      // Prazna soba usred partije ostaje do završetka: naPartijaZavrsila
      // je još treba pronaći. Brisanje usred partije ostavlja igru bez sobe.
      if (soba.status !== 'u_tijeku') zakaziBrisanjeSobe(soba, TRAJANJE_NEAKTIVNE_SOBE_MS);
      return;
    }

    if (soba.status === 'cekanje') zakaziBrisanjeSobe(soba, TRAJANJE_NEAKTIVNE_SOBE_MS);
    emitirajStanje(soba);
  }

  /** Privremeni prekid veze: u čekaonici zadrži članstvo kroz grace period. */
  function obradiPrekidVezeUSobi(socket: KaladontSocket) {
    const igracId = socket.data.igracId;
    const kod = sobaPoIgracu.get(igracId);
    if (!kod) return;

    const soba = sobe.get(kod);
    if (!soba) {
      sobaPoIgracu.delete(igracId);
      return;
    }

    socket.leave(SOBA_PREFIX(kod));

    if (soba.status !== 'cekanje') {
      // U partiji membership već ostaje; grace čekaonice se ne primjenjuje.
      return;
    }

    const clan = soba.clanoviMap.get(igracId);
    if (!clan) return;

    clan.privremenoOdspojen = true;
    zakaziGracePrekid(soba, igracId);
    emitirajStanje(soba);
  }

  io.on('connection', (socket) => {
    socket.on('soba:stvori', omotajSocketHandler(socket, 'soba:stvori', opcije.zapisSocketHandlerGreske, async (...argumenti: unknown[]) => {
      const [payload, ...dodatniArgumenti] = argumenti;
      const rezultat = ShemaStvoriSobu.safeParse(payload);
      if (!rezultat.success || dodatniArgumenti.length > 0) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: PORUKA_NEVALJANOG_PAYLOADA });
        return;
      }
      if (!opcije.provjeriDogadaj(socket.data.igracId, 'soba:stvori')) return;
      const blokadaIgre = await opcije.razlogBlokadeIgre(socket);
      if (blokadaIgre) {
        socket.emit('greska', blokadaIgre);
        return;
      }
      if (!opcije.mozeStvoritiPartiju()) {
        socket.emit('greska', { kod: 'INTERNA', poruka: 'Poslužitelj se upravo gasi. Pokušaj ponovno malo kasnije.' });
        return;
      }
      if (opcije.igracImaAktivnuPartiju(socket.data.igracId)) {
        socket.emit('greska', { kod: 'VEC_U_PARTIJI', poruka: 'Ne možeš stvoriti sobu dok je igra aktivna.' });
        return;
      }
      if (sobaPoIgracu.has(socket.data.igracId)) {
        socket.emit('greska', { kod: 'VEC_U_SOBI', poruka: 'Već si u privatnoj sobi.' });
        return;
      }
      if (sobe.size >= opcije.maksimalnoSoba) {
        socket.emit('greska', { kod: 'PREVISE_SOBA', poruka: 'Privremeno je dosegnut najveći broj privatnih soba.' });
        return;
      }
      izadjiIzSobe(socket);

      const postavke = normalizirajPostavke(rezultat.data?.postavke, dopustiVlastitaImena);
      opcije.ukloniIzJavnogReda(socket.data.igracId);
      let kod = generirajKodSobe();
      while (sobe.has(kod)) kod = generirajKodSobe();

      const igracId = socket.data.igracId;
      const soba: Soba = {
        kod,
        vlasnikId: igracId,
        postavke,
        clanoviMap: new Map([
          [
            igracId,
            {
              igracId,
              vrsta: socket.data.vrsta,
              nadimak: socket.data.nadimak,
              avatarId: socket.data.avatarId,
              avatarConfig: socket.data.avatarConfig,
              avatarRevision: socket.data.avatarRevision,
              rang: null,
              odigrane: socket.data.odigrane ?? 0,
              pobjede: socket.data.pobjede ?? 0,
              bodoviUkupno: socket.data.bodoviUkupno ?? 0,
              odigrane1v1: socket.data.odigrane1v1 ?? 0,
              pobjede1v1: socket.data.pobjede1v1 ?? 0,
              bodovi1v1: socket.data.bodovi1v1 ?? 0,
              odigrane3p: socket.data.odigrane3p ?? 0,
              pobjede3p: socket.data.pobjede3p ?? 0,
              rangBrojPartija: socket.data.rangBrojPartija ?? 0,
              rangSumaJedinica: socket.data.rangSumaJedinica ?? 0,
              iskustvoUkupno: socket.data.iskustvoUkupno ?? 0,
            },
          ],
        ]),
        partijaId: null,
        status: 'cekanje',
        brisanjeTimer: null,
        graceTimeri: new Map(),
        pobjedeUSeriji: new Map(),
        bodoviUSeriji: new Map(),
        obradenePartije: new Set(),
        izbaceniIds: new Set(),
      };

      sobe.set(kod, soba);
      sobaPoIgracu.set(igracId, kod);
      socket.join(SOBA_PREFIX(kod));
      zakaziBrisanjeSobe(soba, TRAJANJE_NEAKTIVNE_SOBE_MS);

      socket.emit('soba:stvorena', { kod });
      emitirajStanje(soba);
    }));

    socket.on('soba:udji', omotajSocketHandler(socket, 'soba:udji', opcije.zapisSocketHandlerGreske, async (...argumenti: unknown[]) => {
      const [payload, ...dodatniArgumenti] = argumenti;
      const rezultat = ShemaKodSobe.safeParse(payload);
      if (!rezultat.success || dodatniArgumenti.length > 0) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Kod sobe nije ispravan.' });
        return;
      }
      if (!opcije.provjeriDogadaj(socket.data.igracId, 'soba:udji')) return;
      const blokadaIgre = await opcije.razlogBlokadeIgre(socket);
      if (blokadaIgre) {
        socket.emit('greska', blokadaIgre);
        return;
      }
      const kod = rezultat.data.kod.toUpperCase();

      if (opcije.igracImaAktivnuPartiju(socket.data.igracId)) {
        socket.emit('greska', { kod: 'VEC_U_PARTIJI', poruka: 'Ne možeš ući u sobu dok je igra aktivna.' });
        return;
      }

      const soba = sobe.get(kod);
      if (!soba) {
        socket.emit('greska', { kod: 'SOBA_NE_POSTOJI', poruka: 'Soba s tim kodom ne postoji.' });
        return;
      }

      const igracId = socket.data.igracId;

      if (soba.izbaceniIds.has(igracId)) {
        socket.emit('greska', { kod: 'IZBACEN_IZ_SOBE', poruka: 'Nemaš pristup ovoj sobi.' });
        return;
      }

      ponistiBrisanjeSobe(soba);

      if (soba.clanoviMap.has(igracId)) {
        const clan = soba.clanoviMap.get(igracId)!;
        ponistiGracePrekid(soba, igracId);
        clan.privremenoOdspojen = false;
        const aktivni = opcije.dohvatiAktivniSocket?.(igracId);
        if ((!aktivni || aktivni.id === socket.id) && typeof socket.data.iskustvoUkupno === 'number') {
          clan.iskustvoUkupno = socket.data.iskustvoUkupno;
        }
        sobaPoIgracu.set(igracId, kod);
        socket.join(SOBA_PREFIX(kod));
        emitirajStanje(soba);
        return;
      }

      if (soba.status !== 'cekanje') {
        socket.emit('greska', { kod: 'SOBA_U_TIJEKU', poruka: 'Igra u ovoj sobi je već u tijeku.' });
        return;
      }

      if (soba.clanoviMap.size >= 8) {
        socket.emit('greska', { kod: 'SOBA_PUNA', poruka: 'Soba je puna (maksimalno 8 igrača).' });
        return;
      }

      izadjiIzSobe(socket);
      opcije.ukloniIzJavnogReda(socket.data.igracId);

      soba.clanoviMap.set(igracId, {
        igracId,
        vrsta: socket.data.vrsta,
        nadimak: socket.data.nadimak,
        avatarId: socket.data.avatarId,
        avatarConfig: socket.data.avatarConfig,
        avatarRevision: socket.data.avatarRevision,
        rang: null,
        odigrane: socket.data.odigrane ?? 0,
        pobjede: socket.data.pobjede ?? 0,
        bodoviUkupno: socket.data.bodoviUkupno ?? 0,
        odigrane1v1: socket.data.odigrane1v1 ?? 0,
        pobjede1v1: socket.data.pobjede1v1 ?? 0,
        bodovi1v1: socket.data.bodovi1v1 ?? 0,
        odigrane3p: socket.data.odigrane3p ?? 0,
        pobjede3p: socket.data.pobjede3p ?? 0,
        rangBrojPartija: socket.data.rangBrojPartija ?? 0,
        rangSumaJedinica: socket.data.rangSumaJedinica ?? 0,
        iskustvoUkupno: socket.data.iskustvoUkupno ?? 0,
      });
      sobaPoIgracu.set(igracId, kod);
      socket.join(SOBA_PREFIX(kod));
      zakaziBrisanjeSobe(soba, TRAJANJE_NEAKTIVNE_SOBE_MS);

      emitirajStanje(soba);
    }));

    socket.on('soba:izadji', omotajSocketHandler(socket, 'soba:izadji', opcije.zapisSocketHandlerGreske, (...argumenti: unknown[]) => {
      if (argumenti.length > 0) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: PORUKA_NEVALJANOG_PAYLOADA });
        return;
      }
      if (!opcije.provjeriDogadaj(socket.data.igracId, 'soba:izadji')) return;
      izadjiIzSobe(socket);
    }));

    socket.on('soba:stanje', omotajSocketHandler(socket, 'soba:stanje', opcije.zapisSocketHandlerGreske, (...argumenti: unknown[]) => {
      if (argumenti.length > 0) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: PORUKA_NEVALJANOG_PAYLOADA });
        return;
      }
      if (!opcije.provjeriDogadaj(socket.data.igracId, 'soba:stanje')) return;
      const kod = sobaPoIgracu.get(socket.data.igracId);
      if (!kod) return;
      const soba = sobe.get(kod);
      if (soba) {
        if (soba.status === 'cekanje') zakaziBrisanjeSobe(soba, TRAJANJE_NEAKTIVNE_SOBE_MS);
        socket.emit('soba:stanje', izradiStanje(soba, socket.data.igracId));
      }
    }));

    socket.on('soba:pokreni', omotajSocketHandler(socket, 'soba:pokreni', opcije.zapisSocketHandlerGreske, async (...argumenti: unknown[]) => {
      if (argumenti.length > 0) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: PORUKA_NEVALJANOG_PAYLOADA });
        return;
      }
      if (!opcije.provjeriDogadaj(socket.data.igracId, 'soba:pokreni')) return;
      const blokadaIgre = await opcije.razlogBlokadeIgre(socket);
      if (blokadaIgre) {
        socket.emit('greska', blokadaIgre);
        return;
      }
      if (!opcije.mozeStvoritiPartiju()) {
        socket.emit('greska', { kod: 'INTERNA', poruka: 'Poslužitelj se upravo gasi. Pokušaj ponovno malo kasnije.' });
        return;
      }
      const igracId = socket.data.igracId;
      const kod = sobaPoIgracu.get(igracId);
      if (!kod) return;

      const soba = sobe.get(kod);
      if (!soba || soba.vlasnikId !== igracId) {
        socket.emit('greska', { kod: 'NISI_VLASNIK', poruka: 'Samo vlasnik sobe može pokrenuti igru.' });
        return;
      }

      if (soba.clanoviMap.size < 2) {
        socket.emit('greska', { kod: 'NEDOVOLJNO_IGRACA', poruka: 'Za igru su potrebna najmanje 2 igrača.' });
        return;
      }

      if ([...soba.clanoviMap.values()].some((c) => c.privremenoOdspojen)) {
        socket.emit('greska', {
          kod: 'CLANOVI_NEDOSTUPNI',
          poruka: 'Ne možeš pokrenuti igru dok su neki igrači privremeno odspojeni.',
        });
        return;
      }

      if (soba.status !== 'cekanje') return;

      if (opcije.brojAktivnihPartija() >= opcije.maksimalnoAktivnihPartija) {
        socket.emit('greska', { kod: 'PREVISE_PARTIJA', poruka: 'Privremeno je dosegnut najveći broj aktivnih igara.' });
        return;
      }

      ponistiBrisanjeSobe(soba);
      soba.status = 'u_tijeku';
      // Odmah javi klijentima da je pokretanje u tijeku — Start se gasi prije awaita na bazu.
      emitirajStanje(soba);

      const sudioniciUlaz: StavkaReda[] = [...soba.clanoviMap.values()].map((c) => ({
        igracId: c.igracId,
        vrsta: c.vrsta,
        nadimak: c.nadimak,
        avatarId: c.avatarId,
        avatarConfig: c.avatarConfig,
        avatarRevision: c.avatarRevision,
        odigrane: c.odigrane,
        pobjede: c.pobjede,
        bodoviUkupno: c.bodoviUkupno,
        usaoU: Date.now(),
      }));

      let partijaId: string;
      try {
        partijaId = await zapocniPrivatnuPartiju(sudioniciUlaz, soba.postavke, soba.kod);
      } catch {
        soba.status = 'cekanje';
        soba.partijaId = null;
        zakaziBrisanjeSobe(soba, TRAJANJE_NEAKTIVNE_SOBE_MS);
        emitirajStanje(soba);
        // Motor je već emitirao UPIS_PARTIJE_NEUSPJEO prije throwa; ponovi nakon stanja
        // da soba:stanje ne pregazi soft poruku u lobbyju. Ne rethrowaj (inače INTERNA).
        io.to(SOBA_PREFIX(soba.kod)).emit('greska', {
          kod: 'UPIS_PARTIJE_NEUSPJEO',
          poruka: 'Igru nije moguće pokrenuti zbog pogreške pri spremanju. Pokušaj ponovno.',
        });
        return;
      }
      if (!partijaId) {
        soba.status = 'cekanje';
        soba.partijaId = null;
        zakaziBrisanjeSobe(soba, TRAJANJE_NEAKTIVNE_SOBE_MS);
        emitirajStanje(soba);
        socket.emit('greska', { kod: 'PREVISE_PARTIJA', poruka: 'Privremeno je dosegnut najveći broj aktivnih igara.' });
        return;
      }
      soba.partijaId = partijaId;

      emitirajStanje(soba);
    }));

    socket.on('soba:izbaci', omotajSocketHandler(socket, 'soba:izbaci', opcije.zapisSocketHandlerGreske, (...argumenti: unknown[]) => {
      const [payload, ...dodatniArgumenti] = argumenti;
      const rezultat = ShemaIzbaciIzSobe.safeParse(payload);
      if (!rezultat.success || dodatniArgumenti.length > 0) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: PORUKA_NEVALJANOG_PAYLOADA });
        return;
      }
      if (!opcije.provjeriDogadaj(socket.data.igracId, 'soba:izbaci')) return;

      const vlasnikId = socket.data.igracId;
      const kod = sobaPoIgracu.get(vlasnikId);
      if (!kod) return;

      const soba = sobe.get(kod);
      if (!soba || soba.vlasnikId !== vlasnikId) {
        socket.emit('greska', { kod: 'NISI_VLASNIK', poruka: 'Samo vlasnik sobe može izbaciti igrača.' });
        return;
      }

      if (soba.status !== 'cekanje') {
        socket.emit('greska', { kod: 'SOBA_U_TIJEKU', poruka: 'Ne možeš izbaciti igrača dok je igra u tijeku.' });
        return;
      }

      const metaId = rezultat.data.igracId;
      if (metaId === vlasnikId) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Ne možeš izbaciti sebe iz sobe.' });
        return;
      }

      // Idempotentno: član je već otišao ili je već izbačen — bez greske da ne sruši lobby vlasniku.
      if (!soba.clanoviMap.has(metaId)) {
        return;
      }

      ponistiGracePrekid(soba, metaId);
      soba.izbaceniIds.add(metaId);
      soba.clanoviMap.delete(metaId);
      soba.pobjedeUSeriji.delete(metaId);
      soba.bodoviUSeriji.delete(metaId);
      if (sobaPoIgracu.get(metaId) === kod) sobaPoIgracu.delete(metaId);

      const sobaSocketi = io.sockets.adapter.rooms.get(SOBA_PREFIX(kod));
      if (sobaSocketi) {
        for (const socketId of [...sobaSocketi]) {
          const ciljni = io.sockets.sockets.get(socketId);
          if (!ciljni || ciljni.data.igracId !== metaId) continue;
          ciljni.emit('soba:izbacen', { kod });
          ciljni.leave(SOBA_PREFIX(kod));
        }
      }

      zakaziBrisanjeSobe(soba, TRAJANJE_NEAKTIVNE_SOBE_MS);
      emitirajStanje(soba);
    }));

    socket.on('disconnect', omotajSocketHandler(socket, 'disconnect', opcije.zapisSocketHandlerGreske, () => {
      obradiPrekidVezeUSobi(socket);
    }));
  });

  return {
    imaPrivatnuSobu: (igracId: string) => sobaPoIgracu.has(igracId),
    registrirajRezultatPartije: (kodSobe: string, partijaId: string, pobjednikId: string, rezultati: { igracId: string; bodovi: number }[]) => {
      const soba = sobe.get(kodSobe);
      if (!soba) return;
      dodijeliRezultatSobeAkoNijeObraden(soba, partijaId, pobjednikId, rezultati);
    },
    naPartijaZavrsila: (partijaId: string) => {
      for (const soba of sobe.values()) {
        if (soba.partijaId === partijaId) {
          soba.status = 'cekanje';
          soba.partijaId = null;
          for (const clan of soba.clanoviMap.values()) {
            const aktivni = opcije.dohvatiAktivniSocket?.(clan.igracId);
            clan.iskustvoUkupno = iskustvoClanaNakonPartije(
              clan.iskustvoUkupno,
              aktivni?.data.iskustvoUkupno,
            );
          }
          emitirajStanje(soba);
          zakaziBrisanjeSobe(soba, TRAJANJE_NEAKTIVNE_SOBE_MS);
          break;
        }
      }
    },
  };
}
