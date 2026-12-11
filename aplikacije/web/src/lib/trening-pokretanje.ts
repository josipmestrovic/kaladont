/**
 * Zajedničko pokretanje Treninga za /trening i legacy /zagrijavanje.
 * Jedan emit, ACK + post-ACK recovery, korelacija događaja po pokušaju,
 * navigacija bez lokalnog ID-dedupea (idiNaPartiju već deduplicira).
 */

import type {
  PocetakPartije,
  PotvrdaTreninga,
  ProfilBotaIzazova,
  StanjePartije,
} from 'zajednicko';
import {
  idiNaPartiju,
  otkaziAktivnuNavigacijuPartijeAko,
  type RazlogGreskeNavigacijePartije,
} from './navigacija-partija.js';
import {
  obavijestOZauzetojSobi,
  zabiljeziNastavakNakonSobe,
} from './zauzeta-privatna-soba.js';

const PRAVILNIK_TRENINGA = 'klasicni' as const;
const ACK_TIMEOUT_MS = 8_000;
const POST_ACK_TIMEOUT_MS = 8_000;

export type TreningSocket = {
  emit: (
    dogadaj: 'trening:zapocni' | 'partija:stanje',
    payload?: {
      pravila?: typeof PRAVILNIK_TRENINGA;
      brojRacunala?: 1 | 2 | 3;
      profileId?: ProfilBotaIzazova;
    },
    potvrda?: PotvrdaTreninga,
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
  odustani: (opcije?: { otkaziNavigaciju?: boolean }) => void;
  pretplatiSocket: () => () => void;
  jeAktivan: () => boolean;
  jePrijelazPokrenut: () => boolean;
  dohvatiPokusajZaTestove: () => number;
  dohvatiAckZaPokusajZaTestove: () => number;
};

function jeTreningKontekst(kontekst: string | null | undefined): boolean {
  return !kontekst || kontekst === 'trening';
}

export function stvoriPokretanjeTreninga(
  ovisnosti: OvisnostiPokretanjaTreninga,
): KontrolerPokretanjaTreninga {
  let pokusaj = 0;
  let pending = false;
  /** Pokušaj za koji je ACK `pokrenut` (ili VEC_U_PARTIJI navigacija) već prošao. */
  let ackZaPokusaj = 0;
  let prihvaceniPartijaId: string | null = null;
  let prijelazPokrenut = false;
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

  function pokreniPostAckTimeout(lokalniPokusaj: number) {
    ocistiTimeout();
    // Sinkronizacija postojećeg stanja — ne emitira novi trening:zapocni.
    try {
      ovisnosti.dohvatiSocket().emit('partija:stanje');
    } catch {
      /* ignore */
    }
    timeoutPotvrde = setTimeout(() => {
      if (pokusaj !== lokalniPokusaj || !pending) return;
      if (prihvaceniPartijaId) return;
      postaviPending(false);
      ackZaPokusaj = 0;
      ovisnosti.onPoruka('Partija nije spremna. Pokušaj ponovno.');
    }, POST_ACK_TIMEOUT_MS);
  }

  function navigiraj(partijaId: string, izvor: string, deadlineIso?: string) {
    if (!partijaId || !pending) return;
    if (prihvaceniPartijaId && prihvaceniPartijaId !== partijaId) return;
    prihvaceniPartijaId = partijaId;
    ocistiTimeout();
    const lokalniPokusaj = pokusaj;
    prijelazPokrenut = true;
    idiNaPartiju(partijaId, {
      izvor,
      replaceState: aktivniReplaceState,
      ...(deadlineIso ? { deadlineIso } : {}),
      onGreska: (razlog: RazlogGreskeNavigacijePartije) => {
        if (pokusaj !== lokalniPokusaj) return;
        prijelazPokrenut = false;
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
    ackZaPokusaj = 0;
    prihvaceniPartijaId = null;
    prijelazPokrenut = false;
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
        ackZaPokusaj = lokalniPokusaj;
        // Kao Izazovi: navigacija iz ACK-a s partijaId (rani pocetak smije pasti na filter).
        if (ishod.partijaId) {
          ocistiTimeout();
          navigiraj(ishod.partijaId, aktivniIzvor);
          return;
        }
        // Fallback: stari ACK bez ID-a — sync + post-ACK timeout.
        pokreniPostAckTimeout(lokalniPokusaj);
        return;
      }
      ocistiTimeout();
      postaviPending(false);
      if (ishod.kod === 'VEC_U_SOBI') {
        postaviPending(false);
        zabiljeziNastavakNakonSobe(() => zapocni(opcije));
        obavijestOZauzetojSobi();
        return;
      }
      if (ishod.kod === 'VEC_U_PARTIJI') {
        const postojeca = ovisnosti.dohvatiPartijaId();
        if (postojeca) {
          ackZaPokusaj = lokalniPokusaj;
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

  function odustani(opcije?: { otkaziNavigaciju?: boolean }) {
    // Default true: ručni Odustani. Unmount nakon uspješnog goto šalje false
    // (otkaziAko ionako ne dira stanje `gotovo`).
    const otkaziNavigaciju = opcije?.otkaziNavigaciju !== false;
    const idZaOtkaz = prihvaceniPartijaId;
    pokusaj += 1;
    ackZaPokusaj = 0;
    ocistiTimeout();
    postaviPending(false);
    ovisnosti.onPoruka(null);
    if (otkaziNavigaciju) {
      if (idZaOtkaz) otkaziAktivnuNavigacijuPartijeAko(idZaOtkaz);
      prijelazPokrenut = false;
      prihvaceniPartijaId = null;
    }
  }

  function pretplatiSocket() {
    const socket = ovisnosti.dohvatiSocket();
    const naPocetak = ((pocetak: PocetakPartije) => {
      if (!pending) return;
      if (pokusaj !== ackZaPokusaj) return;
      if (!jeTreningKontekst(pocetak.kontekst)) return;
      navigiraj(pocetak.partijaId, aktivniIzvor, pocetak.pocetakIso ?? undefined);
    }) as (...args: never[]) => void;
    const naStanje = ((stanje: StanjePartije) => {
      if (!pending) return;
      if (pokusaj !== ackZaPokusaj) return;
      if (!jeTreningKontekst(stanje.kontekst)) return;
      if (stanje.zavrsena) return;
      navigiraj(
        stanje.partijaId,
        `${aktivniIzvor}_stanje`,
        ovisnosti.dohvatiPocetakPartijeIso?.() ?? undefined,
      );
    }) as (...args: never[]) => void;
    const naRundu = (() => {
      if (!pending) return;
      if (pokusaj !== ackZaPokusaj) return;
      if (!jeTreningKontekst(ovisnosti.dohvatiKontekst())) return;
      const partijaId = ovisnosti.dohvatiPartijaId();
      if (!partijaId) return;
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
    jePrijelazPokrenut: () => prijelazPokrenut,
    dohvatiPokusajZaTestove: () => pokusaj,
    dohvatiAckZaPokusajZaTestove: () => ackZaPokusaj,
  };
}
