import { describe, expect, it } from 'vitest';
import { IZDANJA, NAJNOVIJE_IZDANJE } from './izdanja.js';
import {
  FAQ_PITANJA,
  NASLOVNICA_SEO_DESCRIPTION,
  SEO_OG_SLIKA,
  SEO_SAME_AS,
  blogObjavaJsonLd,
  faqPageJsonLd,
  jeIndeksabilnaPutanja,
  naslovnicaJsonLd,
  novostiJsonLd,
  oblikOcjena,
  robotsZaUrl,
  tekstProsjeka,
} from './seo.js';
import type { Izdanje } from './izdanja.js';

function izdanje(nadomjestak: Partial<Izdanje> & Pick<Izdanje, 'naslov' | 'objavljeno' | 'sidro'>): Izdanje {
  return {
    id: nadomjestak.objavljeno,
    nastavak: 0,
    grupe: [],
    stavke: ['Prva stavka'],
    oznaka: 'v0',
    datumHr: '1. 1. 2026.',
    ...nadomjestak,
  };
}

describe('naslovnicaJsonLd', () => {
  const [web, aplikacija] = naslovnicaJsonLd();

  it('zadržava WebSite i besplatni WebApplication', () => {
    expect(web).toMatchObject({
      '@type': 'WebSite',
      name: 'Kaladont',
      inLanguage: 'hr',
      url: 'https://kaladont.hr/',
      author: { '@id': 'https://kaladont.hr/#josip-mestrovic', name: 'Josip Meštrović' },
      publisher: { '@id': 'https://kaladont.hr/#kaladont', name: 'Kaladont' },
    });
    expect(aplikacija).toMatchObject({
      '@type': 'WebApplication',
      applicationCategory: 'GameApplication',
      operatingSystem: 'Web',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    });
  });

  it('dodaje odobrene Schema.org podatke o igri, pristupačnosti i dobi', () => {
    expect(aplikacija).toMatchObject({
      sameAs: [...SEO_SAME_AS],
      accessibilityFeature: ['displayTransformability', 'synchronizedAudioText', 'timingControl'],
      genre: 'Igra riječima',
      typicalAgeRange: '16-',
      author: {
        '@type': 'Person',
        '@id': 'https://kaladont.hr/#josip-mestrovic',
        name: 'Josip Meštrović',
        sameAs: ['https://github.com/josipmestrovic'],
      },
      publisher: {
        '@type': 'Organization',
        '@id': 'https://kaladont.hr/#kaladont',
        name: 'Kaladont',
        url: 'https://kaladont.hr/',
        email: 'info@kaladont.hr',
        logo: { '@type': 'ImageObject', url: 'https://kaladont.hr/favicon.png', width: 192, height: 192 },
        sameAs: [...SEO_SAME_AS],
      },
      image: { '@type': 'ImageObject', url: SEO_OG_SLIKA, width: 1200, height: 630 },
      screenshot: { '@type': 'ImageObject', url: SEO_OG_SLIKA },
      softwareVersion: NAJNOVIJE_IZDANJE?.oznaka,
      releaseNotes: 'https://kaladont.hr/novosti',
      discussionUrl: 'https://forum.kaladont.hr',
      license: 'https://github.com/josipmestrovic/kaladont/blob/main/LICENSE.md',
      featureList: [
        'Brza igra',
        'Izazovi',
        'Trening',
        'Privatne sobe',
        'Čitanje naglas',
        'Font OpenDyslexic',
      ],
      browserRequirements: 'Za igranje ti samo treba ažuriran internetski preglednik.',
    });
    expect(aplikacija).not.toHaveProperty('playMode');
    expect(aplikacija).not.toHaveProperty('gamePlatform');
    expect(NASLOVNICA_SEO_DESCRIPTION).toContain(
      (aplikacija as { browserRequirements: string }).browserRequirements,
    );
    expect(SEO_SAME_AS).toEqual([
      'https://github.com/josipmestrovic/kaladont',
      'https://forum.kaladont.hr',
    ]);
  });

  it('ne stavlja AggregateRating dok nema ocjena', () => {
    expect(aplikacija).not.toHaveProperty('aggregateRating');
  });

  it('u WebApplication stavlja isti prosjek i broj ocjena koji se vide na stranici', () => {
    const [, sOcjenom] = naslovnicaJsonLd({ prosjek: 4.3, brojOcjena: 26, brojRecenzija: 5 });
    expect(sOcjenom).toMatchObject({
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: 4.3,
        bestRating: 5,
        worstRating: 1,
        ratingCount: 26,
      },
    });
    expect(tekstProsjeka(4.3)).toBe('4,3');
    expect(oblikOcjena(1)).toBe('ocjena');
    expect(oblikOcjena(26)).toBe('ocjena');
    expect(oblikOcjena(3)).toBe('ocjene');
    expect(oblikOcjena(11)).toBe('ocjena');
  });
});

describe('faqPageJsonLd', () => {
  it('prenosi sva pitanja kao FAQPage', () => {
    const faq = faqPageJsonLd();
    expect(faq['@type']).toBe('FAQPage');
    expect(faq.mainEntity).toHaveLength(FAQ_PITANJA.length);
    expect(faq.mainEntity[0]).toMatchObject({
      '@type': 'Question',
      name: FAQ_PITANJA[0]?.pitanje,
      acceptedAnswer: { '@type': 'Answer', text: FAQ_PITANJA[0]?.odgovor },
    });
  });

  it('javni tajmer i ljestvica prate trenutnu Brzu igru', () => {
    const tajmer = FAQ_PITANJA.find((stavka) => stavka.pitanje === 'Kako igrati bez tajmera?');
    const ljestvica = FAQ_PITANJA.find((stavka) => stavka.pitanje === 'Zašto nisam na ljestvici?');
    expect(tajmer?.odgovor).toContain('privatnu sobu bez tajmera');
    expect(tajmer?.odgovor).toContain('Javna Brza igra ima 30 sekundi');
    expect(tajmer?.odgovor).toContain('izazovi variraju');
    expect(tajmer?.odgovor).not.toContain('Četveroboj');
    expect(ljestvica?.odgovor).toContain('Mjesečna ljestvica Brze igre');
    expect(ljestvica?.odgovor).toContain('ljestvica svih vremena');
    expect(ljestvica?.odgovor).toContain('10 završenih javnih Brzih igara');
    expect(ljestvica?.odgovor).toContain('20 prihvaćenih poteza');
    expect(ljestvica?.odgovor).not.toContain('Dnevna ljestvica');
    expect(ljestvica?.odgovor).not.toContain('5 završenih');
  });

  it('na kraju objašnjava kako je rječnik napravljen', () => {
    const zadnja = FAQ_PITANJA.slice(-3).map((stavka) => stavka.pitanje);
    expect(zadnja).toEqual([
      'Kako je napravljen rječnik?',
      'Što je ušlo u rječnik, a što nije?',
      'Zašto neka riječ fali ili izgleda kao greška?',
    ]);
    const izvor = FAQ_PITANJA.find((stavka) => stavka.pitanje === 'Kako je napravljen rječnik?');
    expect(izvor?.odgovor).toContain('hrLex 1.3');
    expect(izvor?.odgovor).toContain('Nikola Ljubešić');
    expect(izvor?.odgovor).toContain('CC BY-SA 4.0');
    expect(faqPageJsonLd().mainEntity.at(-1)).toMatchObject({
      name: 'Zašto neka riječ fali ili izgleda kao greška?',
      acceptedAnswer: { text: FAQ_PITANJA.at(-1)?.odgovor },
    });
  });

  it('indeksira blog, a drugu stranicu popisa ne', () => {
    expect(jeIndeksabilnaPutanja('/blog')).toBe(true);
    expect(jeIndeksabilnaPutanja('/blog/disleksija')).toBe(true);
    expect(jeIndeksabilnaPutanja('/blog/nije/objava')).toBe(false);
    expect(robotsZaUrl(new URL('https://kaladont.hr/blog'))).toBe('index, follow');
    expect(robotsZaUrl(new URL('https://kaladont.hr/blog?stranica=2'))).toBe('noindex, follow');
    expect(robotsZaUrl(new URL('https://kaladont.hr/blog/disleksija'))).toBe('index, follow');
  });

  it('kolekcija i dostignuća ostaju noindex, follow', () => {
    expect(jeIndeksabilnaPutanja('/kolekcija')).toBe(false);
    expect(jeIndeksabilnaPutanja('/dostignuca')).toBe(false);
    expect(robotsZaUrl(new URL('https://kaladont.hr/kolekcija'))).toBe('noindex, follow');
    expect(robotsZaUrl(new URL('https://kaladont.hr/dostignuca'))).toBe('noindex, follow');
  });
});

describe('blogObjavaJsonLd', () => {
  it('daje članku autora, izdavača, sliku i datum izmjene', () => {
    const objava = blogObjavaJsonLd({
      slug: 'disleksija',
      title: 'Kako čitati za stolom',
      description: 'Font i čitanje naglas olakšavaju igru.',
      date: '2026-12-14',
    });
    expect(objava).toMatchObject({
      '@type': 'BlogPosting',
      headline: 'Kako čitati za stolom',
      datePublished: '2026-12-14',
      dateModified: '2026-12-14',
      url: 'https://kaladont.hr/blog/disleksija',
      image: { '@type': 'ImageObject', url: SEO_OG_SLIKA },
      author: { '@type': 'Person', name: 'Josip Meštrović', sameAs: ['https://github.com/josipmestrovic'] },
      publisher: {
        '@type': 'Organization',
        name: 'Kaladont',
        logo: { url: 'https://kaladont.hr/favicon.png' },
      },
    });
  });
});

describe('novostiJsonLd', () => {
  it('slaže BlogPosting zapise redom predanog popisa', () => {
    const starije = izdanje({
      naslov: 'Starije',
      objavljeno: '2026-01-01',
      sidro: 'izdanje-2026-01-01',
      stavke: ['Prva', 'Druga'],
    });
    const novije = izdanje({
      naslov: 'Novije',
      objavljeno: '2026-06-01',
      sidro: 'izdanje-2026-06-01',
      stavke: ['Samo ovo'],
    });
    const popis = novostiJsonLd([novije, starije]);

    expect(popis).toMatchObject({
      '@type': 'ItemList',
      itemListOrder: 'https://schema.org/ItemListOrderDescending',
      numberOfItems: 2,
      url: 'https://kaladont.hr/novosti',
    });
    expect(popis.itemListElement[0]).toMatchObject({
      position: 1,
      item: {
        '@type': 'BlogPosting',
        headline: 'Novije',
        datePublished: '2026-06-01',
        url: 'https://kaladont.hr/novosti#izdanje-2026-06-01',
        articleBody: 'Samo ovo',
        author: { '@type': 'Person', name: 'Josip Meštrović' },
        publisher: { '@type': 'Organization', name: 'Kaladont', email: 'info@kaladont.hr' },
      },
    });
    expect(popis.itemListElement[1]?.item).toMatchObject({
      headline: 'Starije',
      articleBody: 'Prva Druga',
      url: 'https://kaladont.hr/novosti#izdanje-2026-01-01',
    });
  });

  it('stvarna izdanja počinju najnovijim zapisom', () => {
    const popis = novostiJsonLd(IZDANJA);
    expect(popis.numberOfItems).toBe(IZDANJA.length);
    expect(popis.itemListElement[0]?.item).toMatchObject({
      headline: IZDANJA[0]?.naslov,
      datePublished: IZDANJA[0]?.objavljeno,
    });
  });
});
