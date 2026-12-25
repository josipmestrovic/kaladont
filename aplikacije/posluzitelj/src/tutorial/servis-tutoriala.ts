/**
 * Onboarding tutorial (#317): gost + 2 Početnik bota, Klasični, bez timera.
 * Poslužitelj forsira početnu riječ `suh` i zabranjuje botovima izbacivanje čovjeka.
 */
import { randomUUID } from 'node:crypto';
import {
  AVATAR_RACUNALA,
  AVATAR_RACUNALA_2,
  PORUKE,
  type AvatarConfigV1,
  type KodGreske,
  type PotvrdaTutoriala,
  type PravilnikPartije,
} from 'zajednicko';
import type { KonfiguracijaBota } from '../bot/konfiguracija-bota.js';
import {
  nadimakProfilaBota,
  razrijesiProfilBota,
  snimkaBotAnalitikeIzRazrijesenog,
  type SnimkaBotAnalitike,
} from '../bot/profili-bota.js';
import type { KaladontIo, KaladontSocket } from '../server.js';
import type { StavkaReda } from '../red/red-cekanja.js';
import type { RezultatPokretanja } from '../igra/politika-ucinka.js';
import { omotajSocketHandler, type ZapisSocketHandlerGreske } from '../sigurnost/socket-handler.js';
import type { ProvjeriOgranicenjeDogadaja } from '../sigurnost/socket-ogranicenja.js';

const PREFIKS_RACUNALA = 'racunalo-';
const PRAVILNIK_TUTORIALA: PravilnikPartije = 'klasicni';
const BROJ_RACUNALA_TUTORIALA = 2 as const;

function izradiRacunalo(indeks: number): StavkaReda {
  const nadimak = nadimakProfilaBota('pocetnik', indeks, BROJ_RACUNALA_TUTORIALA);
  const avatarConfig: AvatarConfigV1 = indeks === 2 ? AVATAR_RACUNALA_2 : AVATAR_RACUNALA;
  return {
    igracId: `${PREFIKS_RACUNALA}${randomUUID()}`,
    vrsta: 'gost',
    upravljac: 'bot',
    nadimak,
    avatarId: 0,
    avatarConfig,
    avatarRevision: 0,
    odigrane: 0,
    pobjede: 0,
    bodoviUkupno: 0,
    iskustvoUkupno: 0,
    usaoU: Date.now(),
    odabranaPravila: PRAVILNIK_TUTORIALA,
  };
}

export interface OpcijeServisaTutoriala {
  omogucen: () => boolean;
  zapocniTutorial: (
    sudionici: StavkaReda[],
    botKonfiguracija: KonfiguracijaBota,
    botAnalitika: SnimkaBotAnalitike,
  ) => Promise<{ ishod: RezultatPokretanja; partijaId?: string | null }>;
  igracImaAktivnuPartiju: (igracId: string) => boolean;
  igracImaPrivatnuSobu: (igracId: string) => boolean;
  ukloniIzJavnogReda: (igracId: string) => void;
  provjeriDogadaj: ProvjeriOgranicenjeDogadaja;
  zapisSocketHandlerGreske: ZapisSocketHandlerGreske;
}

export function registrirajTutorial(io: KaladontIo, opcije: OpcijeServisaTutoriala): void {
  function odbij(socket: KaladontSocket, potvrda: PotvrdaTutoriala | undefined, kod: KodGreske, poruka: string): void {
    socket.emit('greska', { kod, poruka });
    potvrda?.({ pokrenut: false, kod, poruka });
  }

  io.on('connection', (socket) => {
    socket.on('tutorial:zapocni', omotajSocketHandler(socket, 'tutorial:zapocni', opcije.zapisSocketHandlerGreske, async (...argumenti: unknown[]) => {
      const [prvi, drugi, ...dodatni] = argumenti;
      const potvrda = typeof prvi === 'function' ? prvi as PotvrdaTutoriala : typeof drugi === 'function' ? drugi as PotvrdaTutoriala : undefined;
      const payload = typeof prvi === 'function' ? undefined : prvi;
      const neispravno = dodatni.length > 0 || (payload !== undefined && typeof payload !== 'function') || (typeof prvi !== 'function' && drugi !== undefined && !potvrda);
      if (neispravno) {
        socket.emit('greska', { kod: 'NEVALJAN_PAYLOAD', poruka: 'Poslana poruka nije ispravna.' });
        return;
      }
      if (!opcije.provjeriDogadaj(socket.data.igracId, 'tutorial:zapocni')) {
        potvrda?.({ pokrenut: false, kod: 'PREBRZO', poruka: PORUKE.prebrzo });
        return;
      }
      if (!opcije.omogucen()) {
        odbij(socket, potvrda, 'TUTORIAL_NEDOSTUPAN', PORUKE.tutorialNedostupan);
        return;
      }
      if (opcije.igracImaAktivnuPartiju(socket.data.igracId)) {
        odbij(socket, potvrda, 'VEC_U_PARTIJI', 'Već si u igri. Završi je prije tutoriala.');
        return;
      }
      if (opcije.igracImaPrivatnuSobu(socket.data.igracId)) {
        odbij(socket, potvrda, 'VEC_U_SOBI', 'Napusti privatnu sobu prije tutoriala.');
        return;
      }
      opcije.ukloniIzJavnogReda(socket.data.igracId);

      const botRazrijeseno = razrijesiProfilBota('pocetnik');
      const covjek: StavkaReda = {
        igracId: socket.data.igracId,
        vrsta: socket.data.vrsta,
        upravljac: 'covjek',
        nadimak: socket.data.nadimak,
        avatarId: socket.data.avatarId,
        avatarConfig: socket.data.avatarConfig,
        avatarRevision: socket.data.avatarRevision,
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
        trenutniNiz4p: 0,
        trenutniNiz1v1: 0,
        usaoU: Date.now(),
        odabranaPravila: PRAVILNIK_TUTORIALA,
      };

      void opcije.zapocniTutorial(
        [covjek, izradiRacunalo(1), izradiRacunalo(2)],
        botRazrijeseno.konfiguracija,
        snimkaBotAnalitikeIzRazrijesenog(botRazrijeseno),
      ).then((rezultat) => {
        if (rezultat.ishod === 'pokrenuta' && rezultat.partijaId) {
          potvrda?.({ pokrenut: true, partijaId: rezultat.partijaId });
          return;
        }
        const kod: KodGreske = rezultat.ishod === 'limit' ? 'PREVISE_PARTIJA' : rezultat.ishod === 'zaustavljanje' ? 'TUTORIAL_NEDOSTUPAN' : 'INTERNA';
        const poruka = rezultat.ishod === 'limit'
          ? 'Poslužitelj je trenutačno zauzet. Pokušaj ponovno za koji trenutak.'
          : PORUKE.tutorialNedostupan;
        socket.emit('greska', { kod, poruka });
        potvrda?.({ pokrenut: false, kod, poruka });
      }).catch((greska: unknown) => {
        console.error('Neuspjelo pokretanje tutoriala:', greska);
        potvrda?.({ pokrenut: false, kod: 'INTERNA', poruka: PORUKE.tutorialNedostupan });
      });
    }));
  });
}
