/**
 * Sadržaj i odabir primatelja obavijesti o izdanju.
 * Bez baze: slanje i evidencija su u CLI-ju.
 */

export interface GrupaZapisaIzdanja {
  naslov: string;
  stavke: string[];
}

export interface ZapisIzdanja {
  objavljeno: string | null;
  nastavak?: number | null;
  naslov: string;
  /** Stariji ravni oblik; zanemari ako postoje grupe. */
  stavke?: string[];
  /** Tematske sekcije; prioritet nad ravnim stavkama. */
  grupe?: GrupaZapisaIzdanja[];
  /** Neobavezan sastav maila: vlastiti predmet, uvod, kurirane stavke i natpis gumba. */
  email?: {
    predmet: string;
    uvod: string;
    stavke: string[];
    gumb?: string;
  };
}

export interface IzdanjeZaObavijest {
  oznaka: string;
  sidro: string;
  naslov: string;
  datumHr: string;
  stavke: string[];
  email?: ZapisIzdanja['email'];
}

export function ravneStavkeIzdanja(zapis: ZapisIzdanja): string[] {
  if (Array.isArray(zapis.grupe) && zapis.grupe.length > 0) {
    return zapis.grupe.flatMap((grupa) => [...grupa.stavke]);
  }
  return [...(zapis.stavke ?? [])];
}

export interface KandidatObavijesti {
  id: string;
  email: string | null;
  vrsta: string;
  upravljac: string;
  emailPotvrdjen: boolean;
  obrisan: boolean;
  primaObavijesti: boolean;
  vecPoslano: boolean;
}

export function datumHr(isoDatum: string): string {
  const [godina, mjesec, dan] = isoDatum.split('-');
  if (!godina || !mjesec || !dan) return isoDatum;
  return `${Number(dan)}. ${Number(mjesec)}. ${godina}.`;
}

export function izdanjeZaOznaku(
  zapisi: readonly ZapisIzdanja[],
  oznaka: string,
): IzdanjeZaObavijest | null {
  for (const zapis of zapisi) {
    if (!zapis.objavljeno) continue;
    const nastavak = zapis.nastavak ?? 0;
    const id = nastavak === 0 ? zapis.objavljeno : `${zapis.objavljeno}-${nastavak}`;
    const izvedena = `v${zapis.objavljeno.split('-').join('.')}${nastavak === 0 ? '' : `.${nastavak}`}`;
    if (izvedena !== oznaka) continue;
    return {
      oznaka,
      sidro: `izdanje-${id}`,
      naslov: zapis.naslov,
      datumHr: datumHr(zapis.objavljeno),
      stavke: ravneStavkeIzdanja(zapis),
      ...(zapis.email ? { email: zapis.email } : {}),
    };
  }
  return null;
}

export function smijePrimitiObavijestIzdanja(kandidat: KandidatObavijesti): boolean {
  return (kandidat.vrsta === 'registriran' || kandidat.vrsta === 'admin')
    && kandidat.upravljac === 'covjek'
    && kandidat.emailPotvrdjen
    && Boolean(kandidat.email?.includes('@'))
    && !kandidat.obrisan
    && kandidat.primaObavijesti
    && !kandidat.vecPoslano;
}

export type IshodObavijestiIzdanja = 'poslano' | 'odbijeno' | 'nepotvrdeno';

export interface IzvjestajSlanjaIzdanja {
  poslano: number;
  odbijeno: number;
  nepotvrdeno: number;
  preskoceno: number;
  suho: boolean;
}

export async function posaljiObavijestIzdanja(ulaz: {
  kandidati: readonly KandidatObavijesti[];
  suho: boolean;
  poslji: (email: string) => Promise<IshodObavijestiIzdanja>;
  oznaciPoslano: (igracId: string) => Promise<void>;
  /** Razmak između pojedinačnih slanja. Resend zadano ~2 req/s. */
  razmakMs?: number;
  cekaj?: (ms: number) => Promise<void>;
}): Promise<IzvjestajSlanjaIzdanja> {
  const razmak = ulaz.razmakMs ?? 0;
  const cekaj = ulaz.cekaj ?? (async () => {});
  const izvjestaj: IzvjestajSlanjaIzdanja = {
    poslano: 0,
    odbijeno: 0,
    nepotvrdeno: 0,
    preskoceno: 0,
    suho: ulaz.suho,
  };
  const primatelji = ulaz.kandidati.filter(smijePrimitiObavijestIzdanja);
  izvjestaj.preskoceno = ulaz.kandidati.length - primatelji.length;
  for (let indeks = 0; indeks < primatelji.length; indeks += 1) {
    const kandidat = primatelji[indeks]!;
    if (ulaz.suho) {
      izvjestaj.poslano += 1;
      continue;
    }
    const ishod = await ulaz.poslji(kandidat.email!);
    if (ishod === 'poslano') {
      await ulaz.oznaciPoslano(kandidat.id);
      izvjestaj.poslano += 1;
    } else if (ishod === 'nepotvrdeno') {
      // Provider je možda već prihvatio poruku. Ne broji se kao odbijeno
      // i ne označava se poslano, pa ponovni prolaz smije pokušati opet
      // uz isti Idempotency-Key.
      izvjestaj.nepotvrdeno += 1;
    } else {
      izvjestaj.odbijeno += 1;
    }
    if (razmak > 0 && indeks < primatelji.length - 1) await cekaj(razmak);
  }
  return izvjestaj;
}
