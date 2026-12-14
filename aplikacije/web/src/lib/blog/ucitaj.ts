import { formatirajDatumHr } from '../izdanja.js';
import { blokoviMarkdowna, type MarkdownBlok } from './markdown.js';

export const MAKS_OPISA = 140;
export const PO_STRANICI = 10;
export const MAKS_ISTAKNUTIH = 3;
export const MAKS_SLICNIH = 4;

const UZORAK_SLUGA = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface BlogObjava {
  slug: string;
  title: string;
  description: string;
  date: string;
  datumHr: string;
  tags: string[];
  featured: boolean;
  blokovi: MarkdownBlok[];
}

export interface BlogKartica {
  slug: string;
  title: string;
  description: string;
  date: string;
  datumHr: string;
}

export interface StranicaBloga {
  objave: BlogObjava[];
  trenutna: number;
  brojStranica: number;
  imaPrije: boolean;
  imaDalje: boolean;
}

function tekstPolja(vrijednost: string, naziv: string, slug: string): string {
  const tekst = vrijednost.trim();
  if (!tekst || /[\r\n]/.test(tekst)) {
    throw new Error(`Objava „${slug}”: ${naziv} mora biti neprazan tekst u jednom retku.`);
  }
  return tekst;
}

function oznake(vrijednost: string | undefined, slug: string): string[] {
  if (!vrijednost || vrijednost.trim() === '[]') return [];
  const podudaranje = vrijednost.trim().match(/^\[(.*)\]$/);
  if (!podudaranje) {
    throw new Error(`Objava „${slug}”: tags mora biti popis u uglatim zagradama.`);
  }
  const unutra = podudaranje[1]?.trim() ?? '';
  if (!unutra) return [];
  return unutra.split(',').map((oznaka) => {
    const cista = oznaka.trim().replace(/^["']|["']$/g, '');
    if (!cista || /\s/.test(cista)) {
      throw new Error(`Objava „${slug}”: oznaka „${oznaka.trim()}” nije valjana.`);
    }
    return cista;
  });
}

function istaknuta(vrijednost: string | undefined, slug: string): boolean {
  if (vrijednost === undefined || vrijednost.trim() === 'false') return false;
  if (vrijednost.trim() === 'true') return true;
  throw new Error(`Objava „${slug}”: featured mora biti true ili false.`);
}

/** Rastavlja frontmatter i tijelo. Baca ako obavezno polje nedostaje ili je opis predugačak. */
export function parsirajObjavu(slug: string, izvor: string): BlogObjava {
  if (!UZORAK_SLUGA.test(slug)) {
    throw new Error(`Slug „${slug}” smije imati samo mala slova, brojke i crtice.`);
  }
  const normaliziran = izvor.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  if (!normaliziran.startsWith('---\n')) {
    throw new Error(`Objava „${slug}” nema frontmatter.`);
  }
  const kraj = normaliziran.indexOf('\n---\n', 4);
  if (kraj === -1) {
    throw new Error(`Objava „${slug}” nema zatvoren frontmatter.`);
  }
  const polja = new Map<string, string>();
  for (const red of normaliziran.slice(4, kraj).split('\n')) {
    if (!red.trim()) continue;
    const razdvajanje = red.indexOf(':');
    if (razdvajanje === -1) throw new Error(`Objava „${slug}”: red „${red}” nije polje.`);
    polja.set(red.slice(0, razdvajanje).trim(), red.slice(razdvajanje + 1).trim());
  }
  const title = tekstPolja(polja.get('title') ?? '', 'title', slug);
  const description = tekstPolja(polja.get('description') ?? '', 'description', slug);
  if (description.length > MAKS_OPISA) {
    throw new Error(`Objava „${slug}”: description ima ${description.length} znakova, a smije najviše ${MAKS_OPISA}.`);
  }
  const date = tekstPolja(polja.get('date') ?? '', 'date', slug);
  const datumHr = formatirajDatumHr(date);
  const tags = oznake(polja.get('tags'), slug);
  const featured = istaknuta(polja.get('featured'), slug);
  const tijelo = normaliziran.slice(kraj + '\n---\n'.length).trim();
  return { slug, title, description, date, datumHr, tags, featured, blokovi: blokoviMarkdowna(tijelo) };
}

export function sortirajObjave(objave: readonly BlogObjava[]): BlogObjava[] {
  return [...objave].sort((lijevo, desno) => {
    const poDatumu = desno.date.localeCompare(lijevo.date);
    return poDatumu === 0 ? lijevo.slug.localeCompare(desno.slug) : poDatumu;
  });
}

export function istaknute(objave: readonly BlogObjava[], najvise = MAKS_ISTAKNUTIH): BlogObjava[] {
  return sortirajObjave(objave).filter((objava) => objava.featured).slice(0, najvise);
}

export function slicne(
  objave: readonly BlogObjava[],
  slug: string,
  najvise = MAKS_SLICNIH,
): BlogObjava[] {
  const poredane = sortirajObjave(objave);
  const trenutna = poredane.find((objava) => objava.slug === slug);
  const ostale = poredane.filter((objava) => objava.slug !== slug);
  if (!trenutna || trenutna.tags.length === 0) return ostale.slice(0, najvise);
  const sOznakom = ostale.filter((objava) => objava.tags.some((oznaka) => trenutna.tags.includes(oznaka)));
  return (sOznakom.length > 0 ? sOznakom : ostale).slice(0, najvise);
}

export function stranicaPopisa(
  objave: readonly BlogObjava[],
  stranica: number,
  poStranici = PO_STRANICI,
): StranicaBloga {
  const poredane = sortirajObjave(objave);
  const brojStranica = Math.max(1, Math.ceil(poredane.length / poStranici));
  const trazena = Number.isInteger(stranica) && stranica >= 1 ? stranica : 1;
  const trenutna = Math.min(trazena, brojStranica);
  const od = (trenutna - 1) * poStranici;
  return {
    objave: poredane.slice(od, od + poStranici),
    trenutna,
    brojStranica,
    imaPrije: trenutna > 1,
    imaDalje: trenutna < brojStranica,
  };
}

export function kartica(objava: BlogObjava): BlogKartica {
  return {
    slug: objava.slug,
    title: objava.title,
    description: objava.description,
    date: objava.date,
    datumHr: objava.datumHr,
  };
}

const datoteke = import.meta.glob('./objave/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function sveIzDatoteka(): BlogObjava[] {
  const objave = Object.entries(datoteke).map(([putanja, izvor]) => {
    const ime = putanja.split('/').pop() ?? '';
    return parsirajObjavu(ime.replace(/\.md$/, ''), izvor);
  });
  const slugovi = new Set<string>();
  for (const objava of objave) {
    if (slugovi.has(objava.slug)) throw new Error(`Dvije objave imaju slug „${objava.slug}”.`);
    slugovi.add(objava.slug);
  }
  return sortirajObjave(objave);
}

let predmemorija: BlogObjava[] | null = null;

export function sveObjave(): BlogObjava[] {
  predmemorija ??= sveIzDatoteka();
  return predmemorija;
}

export function objavaPoSlugu(slug: string): BlogObjava | undefined {
  return sveObjave().find((objava) => objava.slug === slug);
}

/** Indeks i svaka objava, za sitemap. */
export function putanjeBloga(): string[] {
  return ['/blog', ...sveObjave().map((objava) => `/blog/${objava.slug}`)];
}
