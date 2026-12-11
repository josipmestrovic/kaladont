/**
 * Sadržaj i odabir primatelja obavijesti o izdanju.
 * Bez baze: slanje i evidencija su u CLI-ju.
 */

export interface ZapisIzdanja {
  objavljeno: string | null;
  nastavak?: number | null;
  naslov: string;
  stavke: string[];
}

export interface IzdanjeZaObavijest {
  oznaka: string;
  sidro: string;
  naslov: string;
  datumHr: string;
  stavke: string[];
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
      stavke: [...zapis.stavke],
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

export interface IzvjestajSlanjaIzdanja {
  poslano: number;
  odbijeno: number;
  preskoceno: number;
  suho: boolean;
}

export async function posaljiObavijestIzdanja(ulaz: {
  kandidati: readonly KandidatObavijesti[];
  suho: boolean;
  poslji: (email: string) => Promise<'poslano' | 'odbijeno'>;
  oznaciPoslano: (igracId: string) => Promise<void>;
  velicinaSerije?: number;
  pauzaMs?: number;
  cekaj?: (ms: number) => Promise<void>;
}): Promise<IzvjestajSlanjaIzdanja> {
  const velicina = ulaz.velicinaSerije ?? 20;
  const pauza = ulaz.pauzaMs ?? 0;
  const cekaj = ulaz.cekaj ?? (async () => {});
  const izvjestaj: IzvjestajSlanjaIzdanja = {
    poslano: 0,
    odbijeno: 0,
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
    } else {
      izvjestaj.odbijeno += 1;
    }
    if (pauza > 0 && (indeks + 1) % velicina === 0) await cekaj(pauza);
  }
  return izvjestaj;
}
