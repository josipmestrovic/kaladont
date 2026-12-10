/**
 * Jedinstvena odluka obrade PotvrdaNaredbePoteza (#222 C04 FIX).
 * Čista logika — bez storea / socket listenera.
 *
 * Legacy `potez:odbijen` / `greska` nemaju requestId — ne smiju završavati,
 * stickyati ni evidencirati moderne naredbe (protokolarni limiter; bez server izmjene).
 */
import type { PotvrdaNaredbePoteza } from 'zajednicko';
import { izvuciIskoristeniOblikIzPoruke } from './iskoristena-rijec-poruka.js';
import {
  ackPripadaZahtjevu,
  type AktivniZahtjevPoteza,
} from './kontroler-slanja-poteza.js';

/** Sedam stvarnih jezičnih kodova (serverski KODOVI_PRAVE_POGRESKE). */
export const KODOVI_JEZICNE_GRESKE = new Set([
  'RIJEC_NE_POSTOJI',
  'VLASTITO_IME',
  'KRIVA_SLOVA',
  'RIJEC_ISKORISTENA',
  'NEDOPUSTENA_VRSTA',
  'NIJE_OSNOVNI_OBLIK',
  'PREKRATKA_RIJEC',
]);

export const KODOVI_ODBIJENE_ZA_PRIJAVU = KODOVI_JEZICNE_GRESKE;

export type StickyKod = 'ne_postoji' | 'iskoristena' | null;

export function mobilniTekstJezičneGreske(ulaz: {
  kod: string;
  poruka: string;
  prefiks?: string | null;
}): string | null {
  switch (ulaz.kod) {
    case 'RIJEC_NE_POSTOJI':
      return 'Riječ ne postoji';
    case 'RIJEC_ISKORISTENA': {
      const oblik = izvuciIskoristeniOblikIzPoruke(ulaz.poruka);
      if (oblik) return `Oblik te riječi već iskorišten: ${oblik}.`;
      return 'Riječ je već bila.';
    }
    case 'VLASTITO_IME':
      return 'Nema osobnih imena i naziva.';
    case 'KRIVA_SLOVA': {
      const prefiks = ulaz.prefiks?.normalize('NFC').trim();
      if (prefiks) return `Riječ mora početi na ${prefiks}.`;
      return 'Riječ mora početi na tražena slova.';
    }
    case 'NEDOPUSTENA_VRSTA':
      return 'Ta vrsta riječi nije dopuštena.';
    case 'NIJE_OSNOVNI_OBLIK':
      return 'Samo osnovni oblik riječi.';
    case 'PREKRATKA_RIJEC':
      return 'Premalo slova.';
    default:
      return null;
  }
}

export function odlukaObradePotvrdeNaredbe(ulaz: {
  potvrda: PotvrdaNaredbePoteza;
  zahtjev: AktivniZahtjevPoteza | null;
  aktualnaPartijaId: string | null | undefined;
  /** Aktualni turnToken partije — sticky/popup samo unutar istog poteza. */
  aktualniTurnToken: string | null | undefined;
  aktualniDraftRev: number;
  trenutnaNormaliziranaRijec: string;
  /** Trenutačni mobilni prikaz (samo za vizualni popup). */
  potvrdenMobilni: boolean;
  /** Prefiks za KRIVA_SLOVA mobilni tekst. */
  prefiksRijeci?: string | null;
  /** Lokalni sudionik na redu (vizualni popup). */
  lokalniNaPotezu?: boolean;
  /** Terminal / početni prijelaz — bez vizualnog popupa. */
  terminalnoStanje?: boolean;
  /**
   * ACK arhiviranog zahtjeva: evidencija OK, bez draft clear / popup / sticky novog poteza.
   */
  arhiviraniIshod?: boolean;
}): {
  prihvati: boolean;
  razrijesiTransport: boolean;
  evidentirajOdbijenu: boolean;
  rijecZaEvidenciju: string | null;
  stickyKod: StickyKod;
  stickyRijec: string | null;
  iskoristeniOblik: string | null;
  /** Sticky smije biti aktivan samo dok unos još odgovara odbijenoj riječi. */
  stickyAktivanZaTrenutniUnos: boolean;
  prikaziMobilniPopup: boolean;
  popupTekst: string | null;
  popupKod: string | null;
  ocistiDraft: boolean;
  desktopJezičnaObrada: boolean;
  /** Tehnička odbijanja na desktopu — zadrži postojeće poruke preko ACK-a. */
  desktopTehnickaPoruka: string | null;
  /** Tehnička odbijanja na mobilnom — prikazuju se odvojeno od jezičnog popupa. */
  mobilniTehnickaPoruka: string | null;
} {
  const negativan = {
    prihvati: false,
    razrijesiTransport: false,
    evidentirajOdbijenu: false,
    rijecZaEvidenciju: null as string | null,
    stickyKod: null as StickyKod,
    stickyRijec: null as string | null,
    iskoristeniOblik: null as string | null,
    stickyAktivanZaTrenutniUnos: false,
    prikaziMobilniPopup: false,
    popupTekst: null as string | null,
    popupKod: null as string | null,
    ocistiDraft: false,
    desktopJezičnaObrada: false,
    desktopTehnickaPoruka: null as string | null,
    mobilniTehnickaPoruka: null as string | null,
  };

  const z = ulaz.zahtjev;
  if (!z) return negativan;
  if (!ackPripadaZahtjevu(ulaz.potvrda, z)) return negativan;

  // Idempotencija: već terminalan isti request — ne radi ništa (ni dupla evidencija).
  if (z.status === 'prihvacen' || z.status === 'odbijen') {
    return { ...negativan, prihvati: false };
  }

  const potvrda = ulaz.potvrda;
  const istaPartija =
    (ulaz.aktualnaPartijaId?.trim() || null) === z.partijaId;

  const istiPotez =
    istaPartija &&
    (ulaz.aktualniTurnToken?.trim() || null) === z.turnToken &&
    z.vrsta === 'rijec';

  const draftPripadaNaredbi =
    istaPartija && ulaz.aktualniDraftRev === z.draftRev && z.vrsta === 'rijec';

  const arhivirani = ulaz.arhiviraniIshod === true;

  const ocistiDraft =
    !arhivirani &&
    potvrda.ishod === 'prihvacen' &&
    draftPripadaNaredbi &&
    z.vrsta === 'rijec';

  if (potvrda.ishod === 'prihvacen') {
    return {
      ...negativan,
      prihvati: true,
      razrijesiTransport: true,
      ocistiDraft,
    };
  }

  if (potvrda.ishod === 'ignoriran') {
    return {
      ...negativan,
      prihvati: true,
      razrijesiTransport: true,
    };
  }

  // odbijen
  const kod = potvrda.kod;
  const poruka = potvrda.poruka;
  const jezična = KODOVI_JEZICNE_GRESKE.has(kod);
  const rijec = z.rijec?.normalize('NFC').trim() || null;
  const evidentiraj =
    jezična && Boolean(rijec) && istaPartija && z.vrsta === 'rijec';

  // Sticky vezan uz potez (turnToken), ne uz draftRev — uređivanje B tijekom pendinga
  // ne gubi zaštitu A; zakašnjeli ACK starog poteza ne sticky-a novi potez.
  let stickyKod: StickyKod = null;
  let stickyRijec: string | null = null;
  let iskoristeniOblik: string | null = null;
  if (
    !arhivirani &&
    jezična &&
    rijec &&
    istiPotez &&
    ulaz.terminalnoStanje !== true
  ) {
    if (kod === 'RIJEC_NE_POSTOJI') {
      stickyKod = 'ne_postoji';
      stickyRijec = rijec;
    } else if (kod === 'RIJEC_ISKORISTENA') {
      stickyKod = 'iskoristena';
      stickyRijec = rijec;
      iskoristeniOblik = izvuciIskoristeniOblikIzPoruke(poruka);
    }
  }

  const stickyAktivanZaTrenutniUnos =
    stickyRijec !== null &&
    ulaz.trenutnaNormaliziranaRijec.normalize('NFC').trim() === stickyRijec;

  const smijeVizualniPopup =
    !arhivirani &&
    z.putanja === 'mobilni' &&
    ulaz.potvrdenMobilni &&
    jezična &&
    draftPripadaNaredbi &&
    istiPotez &&
    ulaz.lokalniNaPotezu !== false &&
    ulaz.terminalnoStanje !== true;

  const popupTekst = smijeVizualniPopup
    ? mobilniTekstJezičneGreske({
        kod,
        poruka,
        prefiks: ulaz.prefiksRijeci,
      })
    : null;

  // Desktop UX (jezični + tehnički) dijeli turnToken zaštitu sa stickyjem —
  // zakašnjeli ACK starog poteza ne smije postaviti grešku / vratiti fokus novog ili terminalnog stanja.
  const desktopUxDozvoljen =
    !arhivirani &&
    z.putanja === 'desktop' &&
    istaPartija &&
    (ulaz.aktualniTurnToken?.trim() || null) === z.turnToken &&
    ulaz.terminalnoStanje !== true;

  const desktopJezična = desktopUxDozvoljen && jezična;

  const desktopTehnicka =
    desktopUxDozvoljen && !jezična && Boolean(poruka) ? poruka : null;

  const mobilniTehnicka =
    !arhivirani &&
    z.putanja === 'mobilni' &&
    ulaz.potvrdenMobilni &&
    !jezična &&
    Boolean(poruka) &&
    istaPartija &&
    (ulaz.aktualniTurnToken?.trim() || null) === z.turnToken &&
    ulaz.lokalniNaPotezu !== false &&
    ulaz.terminalnoStanje !== true
      ? poruka
      : null;

  return {
    prihvati: true,
    razrijesiTransport: true,
    evidentirajOdbijenu: evidentiraj,
    rijecZaEvidenciju: evidentiraj ? rijec : null,
    stickyKod,
    stickyRijec,
    iskoristeniOblik,
    stickyAktivanZaTrenutniUnos,
    prikaziMobilniPopup: Boolean(popupTekst),
    popupTekst,
    popupKod: popupTekst ? kod : null,
    ocistiDraft: false,
    desktopJezičnaObrada: desktopJezična,
    desktopTehnickaPoruka: desktopTehnicka,
    mobilniTehnickaPoruka: mobilniTehnicka,
  };
}

/**
 * Legacy `potez:odbijen` / `greska` ne smiju potvrđivati, stickyati ni evidencirati
 * moderne naredbe — eventi nemaju requestId (protokolarni limiter).
 * Globalni domenski listener (zvuk/streak) ostaje izvan ovog helpera.
 */
export function legacySmijeObradjivatiZahtjev(ulaz: {
  zahtjev: AktivniZahtjevPoteza | null;
}): 'preskoci_naredbu' | 'nema_zahtjeva' {
  if (!ulaz.zahtjev) return 'nema_zahtjeva';
  // Bilo koji moderni zahtjev (in-flight ili tek razriješen) — ACK je autoritet.
  return 'preskoci_naredbu';
}
