import type { PotvrdaTutoriala, StanjePartije } from 'zajednicko';
import { idiNaPartiju, otkaziAktivnuNavigacijuPartijeAko } from './navigacija-partija.js';

export type TutorialSocket = {
  emit: {
    (dogadaj: 'tutorial:zapocni', potvrda?: PotvrdaTutoriala): void;
    (dogadaj: 'partija:izadji'): void;
    (
      dogadaj: 'partija:stanje',
      potvrda: (odgovor: { snimka: StanjePartije | null }) => void,
    ): void;
  };
  connected: boolean;
  once: (dogadaj: 'connect', handler: () => void) => void;
  off: (dogadaj: 'connect', handler: () => void) => void;
};

export type OpcijeOtkazaTutoriala = {
  /** true kad /tutorial nestaje jer je prijelaz na partiju već krenuo. */
  zadrziNavigaciju?: boolean;
};

export function zapocniTutorialPartiju(
  socket: TutorialSocket,
  onPoruka: (poruka: string | null) => void,
): (opcije?: OpcijeOtkazaTutoriala) => void {
  let otkazano = false;
  let partijaId: string | null = null;
  let prijelazPokrenut = false;

  function napustiPripremu(): void {
    if (!partijaId) return;
    try {
      socket.emit('partija:izadji');
    } catch {
      /* socket može biti već zatvoren */
    }
    partijaId = null;
  }

  function nastaviNaPartiju(id: string): void {
    partijaId = id;
    if (otkazano) {
      napustiPripremu();
      return;
    }
    prijelazPokrenut = true;
    idiNaPartiju(id, {
      izvor: 'tutorial',
      onGreska: () => {
        prijelazPokrenut = false;
      },
    });
  }

  function nastaviPostojecuTutorialPartiju(): void {
    socket.emit('partija:stanje', (odgovor) => {
      if (otkazano) return;
      const snimka = odgovor?.snimka;
      if (snimka?.partijaId && snimka.kontekst === 'tutorial' && !snimka.zavrsena) {
        nastaviNaPartiju(snimka.partijaId);
        return;
      }
      onPoruka('Već si u igri. Završi je prije tutoriala.');
    });
  }

  const posalji = () => {
    if (otkazano) return;
    socket.emit('tutorial:zapocni', (ishod) => {
      if (ishod.pokrenut && ishod.partijaId) {
        nastaviNaPartiju(ishod.partijaId);
        return;
      }
      if (otkazano) return;
      if (!ishod.pokrenut && ishod.kod === 'VEC_U_PARTIJI') {
        nastaviPostojecuTutorialPartiju();
        return;
      }
      onPoruka(ishod.pokrenut ? 'Tutorial nije moguće pokrenuti.' : ishod.poruka);
    });
  };

  if (socket.connected) posalji();
  else socket.once('connect', posalji);

  return (opcije) => {
    otkazano = true;
    socket.off('connect', posalji);
    if (opcije?.zadrziNavigaciju && prijelazPokrenut) return;
    if (partijaId) otkaziAktivnuNavigacijuPartijeAko(partijaId);
    prijelazPokrenut = false;
    napustiPripremu();
  };
}
