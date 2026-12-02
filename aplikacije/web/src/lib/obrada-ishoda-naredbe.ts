/**
 * Jedinstvena odluka obrade PotvrdaNaredbePoteza (#222 C04).
 * Čista logika — bez storea / socket listenera.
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
      return 'Riječ ne postoji.';
    case 'RIJEC_ISKORISTENA': {
      const oblik = izvuciIskoristeniOblikIzPoruke(ulaz.poruka);
      if (oblik) return `Oblik te riječi već iskorišten: ${oblik}.`;
      return 'Riječ je već bila.';
    }
    case 'VLASTITO_IME':
      return 'Nema osobnih imena.';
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
  aktualniDraftRev: number;
  trenutnaNormaliziranaRijec: string;
  /** Trenutačni mobilni prikaz (samo za vizualni popup). */
  potvrdenMobilni: boolean;
  /** Prefiks za KRIVA_SLOVA mobilni tekst. */
  prefiksRijeci?: string | null;
}): {
  prihvati: boolean;
  razrijesiTransport: boolean;
  evidentirajOdbijenu: boolean;
  rijecZaEvidenciju: string | null;
  stickyKod: StickyKod;
  stickyRijec: string | null;
  iskoristeniOblik: string | null;
  /** Sticky smije biti aktivan samo dok draft još pripada toj naredbi / isti potez. */
  stickyAktivanZaTrenutniUnos: boolean;
  prikaziMobilniPopup: boolean;
  popupTekst: string | null;
  popupKod: string | null;
  ocistiDraft: boolean;
  desktopJezičnaObrada: boolean;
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
  };

  const z = ulaz.zahtjev;
  if (!z) return negativan;
  if (!ackPripadaZahtjevu(ulaz.potvrda, z)) return negativan;

  // Idempotencija: već terminalan isti request — ne radi ništa.
  if (z.status === 'prihvacen' || z.status === 'odbijen') {
    return { ...negativan, prihvati: false };
  }

  const potvrda = ulaz.potvrda;
  const istaPartija =
    (ulaz.aktualnaPartijaId?.trim() || null) === z.partijaId;

  const draftPripadaNaredbi =
    istaPartija && ulaz.aktualniDraftRev === z.draftRev && z.vrsta === 'rijec';

  const ocistiDraft =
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

  let stickyKod: StickyKod = null;
  let stickyRijec: string | null = null;
  let iskoristeniOblik: string | null = null;
  if (jezična && rijec && istaPartija && z.vrsta === 'rijec') {
    // Sticky samo za postojeća dva koda; i samo u kontekstu istog poteza (draftRev).
    if (kod === 'RIJEC_NE_POSTOJI' && draftPripadaNaredbi) {
      stickyKod = 'ne_postoji';
      stickyRijec = rijec;
    } else if (kod === 'RIJEC_ISKORISTENA' && draftPripadaNaredbi) {
      stickyKod = 'iskoristena';
      stickyRijec = rijec;
      iskoristeniOblik = izvuciIskoristeniOblikIzPoruke(poruka);
    }
  }

  const stickyAktivanZaTrenutniUnos =
    stickyRijec !== null &&
    ulaz.trenutnaNormaliziranaRijec.normalize('NFC').trim() === stickyRijec;

  const mobilniPopup =
    z.putanja === 'mobilni' &&
    ulaz.potvrdenMobilni &&
    jezična &&
    draftPripadaNaredbi &&
    istaPartija;

  const popupTekst = mobilniPopup
    ? mobilniTekstJezičneGreske({
        kod,
        poruka,
        prefiks: ulaz.prefiksRijeci,
      })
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
    desktopJezičnaObrada: z.putanja === 'desktop' && jezična && istaPartija,
  };
}

/**
 * Legacy `potez:odbijen` / `greska` ne smiju potvrđivati mobilni in-flight request.
 * Desktop putanja zadržava postojeći route UX.
 */
export function legacySmijeObradjivatiZahtjev(ulaz: {
  zahtjev: AktivniZahtjevPoteza | null;
}): 'desktop' | 'preskoci_mobilni' | 'nema_zahtjeva' {
  const z = ulaz.zahtjev;
  if (!z) return 'nema_zahtjeva';
  const inFlight =
    z.status === 'slanje' ||
    z.status === 'nepoznat_ishod' ||
    z.status === 'sinkronizacija';
  if (!inFlight) {
    // Tek završen mobilni ACK — legacy ne smije duplo evidencirati.
    if (z.putanja === 'mobilni') return 'preskoci_mobilni';
    return 'desktop';
  }
  if (z.putanja === 'mobilni') return 'preskoci_mobilni';
  return 'desktop';
}
