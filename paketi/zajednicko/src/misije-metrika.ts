import { lokalniDatumIso } from './aktivni-dani.js';
import type { ModPartije, PravilnikPartije } from './katalog-partije.js';
import {
  jeTopDvaCetverobojMisija,
  pravilaZaMisijskiFilter,
  type KontekstMisije,
  type MetrikeMisijaIgre,
  type MisijaDto,
  type ModMisije,
} from './misije.js';

export type SnapshotMisijeMatcher = {
  predlozakId?: string;
  metrika: string;
  cilj: number;
  pragMetrike?: number | null;
  podciljevi?: { kljuc: string; naziv: string; cilj: number }[] | null;
  kontekst: KontekstMisije;
  mod: ModMisije;
  modovi?: ModPartije[] | null;
  pravilnik?: PravilnikPartije | null;
};

export type PodstanjeMisijeMatcher = {
  podciljevi?: Record<string, number>;
  dani?: string[];
  poceci?: string[];
};

export function smijePrimitiMisijskiNapredak(metrike: MetrikeMisijaIgre): boolean {
  // HINT: „Ne znam” u Dokaži nastavak samo otvara dokaz — nije nacinIspadanja=prekid.
  // Potvrđeno napuštanje / prekid i dalje isključuje napredak.
  if (metrike.prihvaceneRijeci < 1) return false;
  if (metrike.nacinIspadanja === 'prekid') return false;
  return true;
}

/**
 * PR12: kontekst + format (mod / modovi) + opcionalni pravilnik.
 * Stari snapshot bez `modovi`/`pravilnik` zadržava staro ponašanje.
 * `mod === 'oba'` uključuje Troboj (tri_igraca) — generičke D01/W01… broje sva tri formata.
 * D12/W20 i dalje samo preko imenovanih podciljeva dva+četiri (metrika oba_moda).
 */
export function misijaOdgovaraKontekstu(
  snapshot: SnapshotMisijeMatcher,
  metrike: MetrikeMisijaIgre,
): boolean {
  if (snapshot.kontekst === 'trening') return metrike.kontekst === 'trening';
  if (snapshot.kontekst === 'izazov') return metrike.kontekst === 'izazov';
  if (metrike.kontekst !== 'javna') return false;

  const modovi = snapshot.modovi;
  if (modovi && modovi.length > 0) {
    if (!modovi.includes(metrike.mod)) return false;
  } else if (snapshot.mod !== 'oba' && snapshot.mod !== metrike.mod) {
    return false;
  }

  if (snapshot.pravilnik) {
    if (pravilaZaMisijskiFilter(metrike) !== snapshot.pravilnik) return false;
  }

  return true;
}

function plasmanCiljIspunjen(predlozakId: string, metrike: MetrikeMisijaIgre): boolean {
  if (jeTopDvaCetverobojMisija(predlozakId)) {
    return metrike.mod === 'cetiri_igraca' && metrike.plasman >= 1 && metrike.plasman <= 2;
  }
  return metrike.plasman === 1;
}

export interface PrimjenaMetrike {
  noviNapredak: number;
  novoPodstanje: PodstanjeMisijeMatcher;
  deltaOpis: Record<string, unknown>;
}

/**
 * Primijeni jednu igru na jednu dodjelu (snapshot + trenutni napredak/podstanje).
 * Ne prelazi cilj. Vraća isti napredak ako metrika ne raste.
 */
export function primijeniMetrikuNaDodjelu(ulaz: {
  predlozakId: string;
  snapshot: SnapshotMisijeMatcher;
  napredak: number;
  podstanje: PodstanjeMisijeMatcher;
  metrike: MetrikeMisijaIgre;
}): PrimjenaMetrike {
  const { snapshot, metrike } = ulaz;
  const cilj = snapshot.cilj;
  let napredak = ulaz.napredak;
  const podstanje: PodstanjeMisijeMatcher = {
    podciljevi: { ...(ulaz.podstanje.podciljevi ?? {}) },
    dani: [...(ulaz.podstanje.dani ?? [])],
    poceci: [...(ulaz.podstanje.poceci ?? [])],
  };
  const delta: Record<string, unknown> = { metrika: snapshot.metrika };

  if (!misijaOdgovaraKontekstu(snapshot, metrike)) {
    return { noviNapredak: napredak, novoPodstanje: ulaz.podstanje, deltaOpis: { ...delta, preskoceno: 'kontekst' } };
  }

  switch (snapshot.metrika) {
    case 'partije':
      napredak = Math.min(cilj, napredak + 1);
      delta.delta = 1;
      break;
    case 'pobjede':
    case 'trening_pobjede':
      if (plasmanCiljIspunjen(ulaz.predlozakId, metrike)) {
        napredak = Math.min(cilj, napredak + 1);
        delta.delta = 1;
      }
      break;
    case 'rijeci':
      napredak = Math.min(cilj, napredak + metrike.prihvaceneRijeci);
      delta.delta = metrike.prihvaceneRijeci;
      break;
    case 'niz_max':
      napredak = Math.min(cilj, Math.max(napredak, metrike.najduziNiz));
      delta.najduziNiz = metrike.najduziNiz;
      break;
    case 'rijeci_u_partiji_max':
      napredak = Math.min(cilj, Math.max(napredak, metrike.prihvaceneRijeci));
      delta.prihvaceneRijeci = metrike.prihvaceneRijeci;
      break;
    case 'partije_s_nizom': {
      const prag = snapshot.pragMetrike ?? 5;
      if (metrike.najduziNiz >= prag) {
        napredak = Math.min(cilj, napredak + 1);
        delta.delta = 1;
      }
      break;
    }
    case 'partije_s_rijecima': {
      const prag = snapshot.pragMetrike ?? 3;
      if (metrike.prihvaceneRijeci >= prag) {
        napredak = Math.min(cilj, napredak + 1);
        delta.delta = 1;
      }
      break;
    }
    case 'duge':
      napredak = Math.min(cilj, napredak + metrike.dugeRijeci);
      delta.delta = metrike.dugeRijeci;
      break;
    case 'jako_duge':
      napredak = Math.min(cilj, napredak + metrike.jakoDugeRijeci);
      delta.delta = metrike.jakoDugeRijeci;
      break;
    case 'rijetke':
      napredak = Math.min(cilj, napredak + metrike.rijetkeRijeci);
      delta.delta = metrike.rijetkeRijeci;
      break;
    case 'jako_rijetke':
      napredak = Math.min(cilj, napredak + metrike.jakoRijetkeRijeci);
      delta.delta = metrike.jakoRijetkeRijeci;
      break;
    case 'duge_i_rijetke':
      napredak = Math.min(cilj, napredak + metrike.dugeIRijetkeRijeci);
      delta.delta = metrike.dugeIRijetkeRijeci;
      break;
    case 'eliminacije':
      napredak = Math.min(cilj, napredak + metrike.eliminacije);
      delta.delta = metrike.eliminacije;
      break;
    case 'kaladont':
      napredak = Math.min(cilj, napredak + metrike.kaladontIzvedbe);
      delta.delta = metrike.kaladontIzvedbe;
      break;
    case 'razliciti_poceci': {
      const set = new Set(podstanje.poceci);
      for (const p of metrike.razlicitiPoceci) set.add(p);
      podstanje.poceci = [...set].slice(0, Math.max(cilj, 20));
      napredak = Math.min(cilj, set.size);
      delta.poceci = podstanje.poceci.length;
      break;
    }
    case 'dani': {
      const dan = lokalniDatumIso(metrike.zavrsenoU);
      if (!podstanje.dani!.includes(dan)) podstanje.dani!.push(dan);
      napredak = Math.min(cilj, podstanje.dani!.length);
      delta.dani = podstanje.dani;
      break;
    }
    case 'oba_moda': {
      // HINT: Troboj (tri_igraca) nema podcilj u D12/W20 — namjerno ne napreduje te dodjele.
      const kljuc = metrike.mod;
      const defPod = snapshot.podciljevi?.find((p) => p.kljuc === kljuc);
      if (defPod) {
        const trenutno = podstanje.podciljevi![kljuc] ?? 0;
        podstanje.podciljevi![kljuc] = Math.min(defPod.cilj, trenutno + 1);
      }
      napredak = Math.min(
        cilj,
        (snapshot.podciljevi ?? []).reduce((suma, p) => suma + Math.min(p.cilj, podstanje.podciljevi![p.kljuc] ?? 0), 0),
      );
      delta.podciljevi = podstanje.podciljevi;
      break;
    }
    // PR12 W22: najviše +1 po igri bez obzira na broj uspješnih dokaza.
    case 'partije_s_dokazom':
      if (metrike.uspjesniDokazi >= 1) {
        napredak = Math.min(cilj, napredak + 1);
        delta.delta = 1;
      }
      break;
    // PR12 W23: najviše +1 po igri; brojač već filtrira ≥3 aktivna + meta sljedeći.
    case 'kaladont_sljedeci':
      if (metrike.kaladontSljedeciUzTriPlus >= 1) {
        napredak = Math.min(cilj, napredak + 1);
        delta.delta = 1;
      }
      break;
    // PR04: +1 po kvalificiranom pokušaju Izazova (dedup preko izvorId=attemptId).
    case 'izazov_pokusaji':
      napredak = Math.min(cilj, napredak + 1);
      delta.delta = 1;
      break;
    default:
      break;
  }

  return { noviNapredak: napredak, novoPodstanje: podstanje, deltaOpis: delta };
}

/** Snapshot za lokalni matcher iz DTO-a dodjele (gostujući prikaz). */
export function snapshotIzMisijeDto(misija: MisijaDto): SnapshotMisijeMatcher {
  return {
    predlozakId: misija.predlozakId,
    metrika: misija.metrika,
    cilj: misija.cilj,
    pragMetrike: misija.pragMetrike ?? null,
    podciljevi: misija.podciljevi?.map((p) => ({ kljuc: p.kljuc, naziv: p.naziv, cilj: p.cilj })) ?? null,
    kontekst: misija.kontekst,
    mod: misija.mod,
    modovi: misija.modovi ? [...misija.modovi] : null,
    pravilnik: misija.pravilnik ?? null,
  };
}

/** JSON završnog odgovora šalje `zavrsenoU` kao ISO string. */
export function oziviMetrikeMisijaIgre(
  sirove: Omit<MetrikeMisijaIgre, 'zavrsenoU'> & { zavrsenoU: string | Date },
): MetrikeMisijaIgre {
  return {
    ...sirove,
    zavrsenoU: sirove.zavrsenoU instanceof Date ? sirove.zavrsenoU : new Date(sirove.zavrsenoU),
  };
}
