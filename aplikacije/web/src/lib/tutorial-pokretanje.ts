import type { PotvrdaTutoriala } from 'zajednicko';
import { idiNaPartiju } from './navigacija-partija.js';

export type TutorialSocket = {
  emit: (dogadaj: 'tutorial:zapocni', potvrda?: PotvrdaTutoriala) => void;
  connected: boolean;
  once: (dogadaj: 'connect', handler: () => void) => void;
  off: (dogadaj: 'connect', handler: () => void) => void;
};

export function zapocniTutorialPartiju(
  socket: TutorialSocket,
  onPoruka: (poruka: string | null) => void,
): () => void {
  let otkazano = false;
  const posalji = () => {
    if (otkazano) return;
    socket.emit('tutorial:zapocni', (ishod) => {
      if (otkazano) return;
      if (ishod.pokrenut && ishod.partijaId) {
        void idiNaPartiju(ishod.partijaId, { izvor: 'tutorial' });
        return;
      }
      onPoruka(ishod.pokrenut ? 'Tutorial nije moguće pokrenuti.' : ishod.poruka);
    });
  };
  if (socket.connected) posalji();
  else socket.once('connect', posalji);
  return () => {
    otkazano = true;
    socket.off('connect', posalji);
  };
}
