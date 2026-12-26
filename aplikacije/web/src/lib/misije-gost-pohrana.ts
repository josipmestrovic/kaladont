/**
 * Lokalni prikaz gostujućeg napretka misija. Nije autoritet migracije —
 * poslužitelj replaya samo `misije_gost_metrici`.
 */
import {
  lokalniDatumIso,
  oziviMetrikeMisijaIgre,
  primijeniMetrikuNaDodjelu,
  smijePrimitiMisijskiNapredak,
  snapshotIzMisijeDto,
  type MetrikeMisijaIgre,
  type MisijaDto,
  type StanjeMisijaDto,
} from 'zajednicko';

export const KLJUC_GOST_MISIJA = 'kaladont_misije_gost_v1';

export type GostMisijaUnos = {
  predlozakId: string;
  vrsta: 'dnevna' | 'tjedna';
  napredak: number;
  cilj: number;
  podstanje: { podciljevi?: Record<string, number>; dani?: string[]; poceci?: string[] };
  dovrsenaLokalno: boolean;
};

export type GostMisijePohranaV1 = {
  verzija: 1;
  igracId: string;
  dnevniDatumIso: string;
  tjedniPocetakIso: string;
  azuriranoU: string;
  obradjeniIzvori: string[];
  dodjele: Record<string, GostMisijaUnos>;
};

function pohranaDostupna(): boolean {
  return typeof localStorage !== 'undefined';
}

export function kljucIzvora(metrike: Pick<MetrikeMisijaIgre, 'kontekst' | 'izvorId'>): string {
  return `${metrike.kontekst}:${metrike.izvorId}`;
}

export function procitajGostMisijePohranu(): GostMisijePohranaV1 | null {
  if (!pohranaDostupna()) return null;
  try {
    const sirovo = localStorage.getItem(KLJUC_GOST_MISIJA);
    if (!sirovo) return null;
    const parsed = JSON.parse(sirovo) as GostMisijePohranaV1;
    if (parsed?.verzija !== 1 || typeof parsed.igracId !== 'string' || !parsed.dodjele) {
      localStorage.removeItem(KLJUC_GOST_MISIJA);
      return null;
    }
    return parsed;
  } catch {
    localStorage.removeItem(KLJUC_GOST_MISIJA);
    return null;
  }
}

export function spremiGostMisijePohranu(pohrana: GostMisijePohranaV1): void {
  if (!pohranaDostupna()) return;
  localStorage.setItem(KLJUC_GOST_MISIJA, JSON.stringify(pohrana));
}

export function obrisiGostMisijePohranu(): void {
  if (!pohranaDostupna()) return;
  localStorage.removeItem(KLJUC_GOST_MISIJA);
}

function praznaPohrana(igracId: string, stanje: StanjeMisijaDto): GostMisijePohranaV1 {
  return {
    verzija: 1,
    igracId,
    dnevniDatumIso: lokalniDatumIso(new Date(stanje.serverVrijemeIso)),
    tjedniPocetakIso: stanje.tjedne.pocetakIso,
    azuriranoU: new Date().toISOString(),
    obradjeniIzvori: [],
    dodjele: {},
  };
}

function aktivneDodjele(stanje: StanjeMisijaDto): MisijaDto[] {
  return [
    ...stanje.dnevne.aktivne,
    ...stanje.dnevne.danasDovrsene,
    ...stanje.tjedne.misije,
  ];
}

export function uskladiGostPohranuSaStanjem(
  igracId: string,
  stanje: StanjeMisijaDto,
  postojeca: GostMisijePohranaV1 | null = procitajGostMisijePohranu(),
): GostMisijePohranaV1 {
  const danas = lokalniDatumIso(new Date(stanje.serverVrijemeIso));
  let pohrana = postojeca;
  if (!pohrana || pohrana.igracId !== igracId) {
    pohrana = praznaPohrana(igracId, stanje);
  }
  if (pohrana.tjedniPocetakIso !== stanje.tjedne.pocetakIso) {
    for (const [id, unos] of Object.entries(pohrana.dodjele)) {
      if (unos.vrsta === 'tjedna') delete pohrana.dodjele[id];
    }
    pohrana.tjedniPocetakIso = stanje.tjedne.pocetakIso;
  }
  pohrana.dnevniDatumIso = danas;
  const vazeci = new Set(aktivneDodjele(stanje).map((m) => m.dodjelaId));
  for (const id of Object.keys(pohrana.dodjele)) {
    if (!vazeci.has(id)) delete pohrana.dodjele[id];
  }
  pohrana.azuriranoU = new Date().toISOString();
  return pohrana;
}

function primijeniNaMisiju(misija: MisijaDto, unos: GostMisijaUnos | undefined): MisijaDto {
  if (!unos) return misija;
  const napredak = Math.min(misija.cilj, Math.max(misija.napredak, unos.napredak));
  const dovrsena = unos.dovrsenaLokalno || napredak >= misija.cilj;
  return {
    ...misija,
    napredak,
    status: dovrsena ? 'dovrsena' : 'aktivna',
    podciljevi: misija.podciljevi?.map((p) => ({
      ...p,
      napredak: Math.min(p.cilj, unos.podstanje.podciljevi?.[p.kljuc] ?? p.napredak),
    })),
  };
}

/** Overlay lokalnog napretka na serverski DTO (serverski napredak gosta je 0). */
export function primijeniGostPohranuNaStanje(
  stanje: StanjeMisijaDto,
  pohrana: GostMisijePohranaV1,
): StanjeMisijaDto {
  const aktivneDnevne: MisijaDto[] = [];
  const danasDovrsene = [...stanje.dnevne.danasDovrsene];
  for (const misija of stanje.dnevne.aktivne) {
    const prikaz = primijeniNaMisiju(misija, pohrana.dodjele[misija.dodjelaId]);
    if (prikaz.status === 'dovrsena') danasDovrsene.unshift(prikaz);
    else aktivneDnevne.push(prikaz);
  }
  return {
    ...stanje,
    dnevne: {
      ...stanje.dnevne,
      aktivne: aktivneDnevne,
      danasDovrsene,
    },
    tjedne: {
      ...stanje.tjedne,
      misije: stanje.tjedne.misije.map((m) => primijeniNaMisiju(m, pohrana.dodjele[m.dodjelaId])),
    },
  };
}

export function primijeniMetrikeNaGostPohranu(
  pohrana: GostMisijePohranaV1,
  stanje: StanjeMisijaDto,
  sirove: Omit<MetrikeMisijaIgre, 'zavrsenoU'> & { zavrsenoU: string | Date },
): GostMisijePohranaV1 {
  const metrike = oziviMetrikeMisijaIgre(sirove);
  const kljuc = kljucIzvora(metrike);
  if (pohrana.obradjeniIzvori.includes(kljuc)) return pohrana;
  if (!smijePrimitiMisijskiNapredak(metrike)) {
    pohrana.obradjeniIzvori.push(kljuc);
    return pohrana;
  }

  for (const misija of aktivneDodjele(stanje)) {
    if (misija.status === 'dovrsena' && !pohrana.dodjele[misija.dodjelaId]) continue;
    if (new Date(misija.dostupnaOdIso).getTime() > metrike.zavrsenoU.getTime()) continue;
    if (misija.vrsta === 'tjedna') {
      if (misija.istjeceU && metrike.zavrsenoU.getTime() >= new Date(misija.istjeceU).getTime()) continue;
      if (metrike.zavrsenoU.getTime() < new Date(stanje.tjedne.pocetakIso).getTime()) continue;
    }
    const trenutni = pohrana.dodjele[misija.dodjelaId] ?? {
      predlozakId: misija.predlozakId,
      vrsta: misija.vrsta,
      napredak: 0,
      cilj: misija.cilj,
      podstanje: {},
      dovrsenaLokalno: false,
    };
    if (trenutni.dovrsenaLokalno) continue;
    const rezultat = primijeniMetrikuNaDodjelu({
      predlozakId: misija.predlozakId,
      snapshot: snapshotIzMisijeDto(misija),
      napredak: trenutni.napredak,
      podstanje: trenutni.podstanje,
      metrike,
    });
    trenutni.napredak = rezultat.noviNapredak;
    trenutni.podstanje = rezultat.novoPodstanje;
    trenutni.dovrsenaLokalno = rezultat.noviNapredak >= misija.cilj;
    pohrana.dodjele[misija.dodjelaId] = trenutni;
  }

  pohrana.obradjeniIzvori.push(kljuc);
  pohrana.azuriranoU = new Date().toISOString();
  return pohrana;
}
