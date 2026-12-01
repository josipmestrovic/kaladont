/**
 * Zajedničko pokretanje Treninga za /trening i legacy /zagrijavanje.
 * Jedan emit, ACK timeout, filtriranje događaja po kontekstu/pokušaju,
 * navigacija bez lokalnog ID-dedupea (idiNaPartiju već deduplicira).
 */

import type {
  PocetakPartije,
  PotvrdaTreninga,
  ProfilBotaIzazova,
  RundaOtvorena,
  StanjePartije,
} from 'zajednicko';
import { idiNaPartiju, type RazlogGreskeNavigacijePartije } from './navigacija-partija.js';

const PRAVILNIK_TRENINGA = 'klasicni' as const;
const ACK_TIMEOUT_MS = 8_000;

export type TreningSocket = {
  emit: (
    dogadaj: 'trening:zapocni',
    payload: {
      pravila: typeof PRAVILNIK_TRENINGA;
      brojRacunala?: 1 | 2 | 3;
      profileId: ProfilBotaIzazova;
    },
    potvrda: PotvrdaTreninga,
  ) => void;
  on: (dogadaj: string, handler: (...args: never[]) => void) => void;
  off: (dogadaj: string, handler: (...args: never[]) => void) => void;
};

export type OpcijeZapocinjanjaTreninga = {
  profileId: ProfilBotaIzazova;
  /** Ako nedostaje, server bira zadani bot (legacy URL). */
  brojRacunala?: 1 | 2 | 3;
  /** Dijagnostički izvor za idiNaPartiju. */
  izvor: string;
  /** true samo za prolaznu /zagrijavanje (#208). /trening ne smije replaceState. */
  replaceState?: boolean;
};

export type OvisnostiPokretanjaTreninga = {
  dohvatiSocket: () => TreningSocket;
  dohvatiPartijaId: () => string | null | undefined;
  dohvatiKontekst: () => string | null | undefined;
  dohvatiPocetakPartijeIso?: () => string | null | undefined;
  onPending: (pending: boolean) => void;
  onPoruka: (poruka: string | null) => void;
};

export type KontrolerPokretanjaTreninga = {
  zapocni: (opcije: OpcijeZapocinjanjaTreninga) => void;
  odustani: () => void;
  pretplatiSocket: () => () => void;
  jeAktivan: () => boolean;
  dohvatiPokusajZaTestove: () => number;
};

function jeTreningKontekst(kontekst: string | null | undefined): boolean {
  return !kontekst || kontekst === 'trening';
}

export function stvoriPokretanjeTreninga(
  ovisnosti: OvisnostiPokretanjaTreninga,
): KontrolerPokretanjaTreninga {
  let pokusaj = 0;
  let pending = false;
  let timeoutPotvrde: ReturnType<typeof setTimeout> | null = null;
  let aktivniIzvor = 'trening';
  let aktivniReplaceState = false;

  function postaviPending(vrijednost: boolean) {
    pending = vrijednost;
    ovisnosti.onPending(vrijednost);
  }

  function ocistiTimeout() {
    if (timeoutPotvrde) {
      clearTimeout(timeoutPotvrde);
      timeoutPotvrde = null;
    }
  }

  function navigiraj(partijaId: string, izvor: string, deadlineIso?: string) {
    if (!partijaId || !pending) return;
    const lokalniPokusaj = pokusaj;
    idiNaPartiju(partijaId, {
      izvor,
      replaceState: aktivniReplaceState,
      ...(deadlineIso ? { deadlineIso } : {}),
      onGreska: (razlog: RazlogGreskeNavigacijePartije) => {
        if (pokusaj !== lokalniPokusaj) return;
        postaviPending(false);
        if (razlog === 'reject') {
          ovisnosti.onPoruka('Prijelaz na partiju nije uspio. Pokušaj ponovno.');
        }
      },
    });
  }

  function zapocni(opcije: OpcijeZapocinjanjaTreninga) {
    if (pending) return;
    pokusaj += 1;
    const lokalniPokusaj = pokusaj;
    aktivniIzvor = opcije.izvor;
    aktivniReplaceState = opcije.replaceState === true;
    postaviPending(true);
    ovisnosti.onPoruka(null);
    ocistiTimeout();
    timeoutPotvrde = setTimeout(() => {
      if (pokusaj !== lokalniPokusaj) return;
      postaviPending(false);
      ovisnosti.onPoruka('Poslužitelj ne odgovara. Pokušaj ponovno.');
    }, ACK_TIMEOUT_MS);

    const potvrda: PotvrdaTreninga = (ishod) => {
      if (pokusaj !== lokalniPokusaj) return;
      if (ishod.pokrenut) {
        // Valjana potvrda dodjele — stani ACK timeout; pending ostaje do navigacije/unmounta.
        ocistiTimeout();
        return;
      }
      ocistiTimeout();
      postaviPending(false);
      if (ishod.kod === 'VEC_U_PARTIJI') {
        const postojeca = ovisnosti.dohvatiPartijaId();
        if (postojeca) {
          postaviPending(true);
          navigiraj(postojeca, `${aktivniIzvor}_vec_u_partiji`);
          return;
        }
      }
      ovisnosti.onPoruka(ishod.poruka);
    };

    const socket = ovisnosti.dohvatiSocket();
    if (opcije.brojRacunala) {
      socket.emit(
        'trening:zapocni',
        {
          pravila: PRAVILNIK_TRENINGA,
          brojRacunala: opcije.brojRacunala,
          profileId: opcije.profileId,
        },
        potvrda,
      );
    } else {
      socket.emit(
        'trening:zapocni',
        { pravila: PRAVILNIK_TRENINGA, profileId: opcije.profileId },
        potvrda,
      );
    }
  }

  function odustani() {
    pokusaj += 1;
    ocistiTimeout();
    postaviPending(false);
    ovisnosti.onPoruka(null);
  }

  function pretplatiSocket() {
    const socket = ovisnosti.dohvatiSocket();
    const naPocetak = ((pocetak: PocetakPartije) => {
      if (!pending) return;
      if (!jeTreningKontekst(pocetak.kontekst)) return;
      ocistiTimeout();
      navigiraj(pocetak.partijaId, aktivniIzvor, pocetak.pocetakIso ?? undefined);
    }) as (...args: never[]) => void;
    const naStanje = ((stanje: StanjePartije) => {
      if (!pending) return;
      if (!jeTreningKontekst(stanje.kontekst)) return;
      if (stanje.zavrsena) return;
      ocistiTimeout();
      navigiraj(
        stanje.partijaId,
        `${aktivniIzvor}_stanje`,
        ovisnosti.dohvatiPocetakPartijeIso?.() ?? undefined,
      );
    }) as (...args: never[]) => void;
    const naRundu = ((_runda: RundaOtvorena) => {
      if (!pending) return;
      if (!jeTreningKontekst(ovisnosti.dohvatiKontekst())) return;
      const partijaId = ovisnosti.dohvatiPartijaId();
      if (!partijaId) return;
      ocistiTimeout();
      navigiraj(
        partijaId,
        `${aktivniIzvor}_runda`,
        ovisnosti.dohvatiPocetakPartijeIso?.() ?? undefined,
      );
    }) as (...args: never[]) => void;

    socket.on('partija:pocetak', naPocetak);
    socket.on('partija:stanje', naStanje);
    socket.on('partija:runda-otvorena', naRundu);
    return () => {
      socket.off('partija:pocetak', naPocetak);
      socket.off('partija:stanje', naStanje);
      socket.off('partija:runda-otvorena', naRundu);
    };
  }

  return {
    zapocni,
    odustani,
    pretplatiSocket,
    jeAktivan: () => pending,
    dohvatiPokusajZaTestove: () => pokusaj,
  };
}
