import { NAJNOVIJE_IZDANJE, urlIzdanja, type Izdanje } from './izdanja.js';

/** Produkcijski kanonski origin — staging ionako šalje X-Robots-Tag: noindex. */
export const SEO_BAZA = 'https://kaladont.hr';

/** Javni profili istog projekta: repozitorij i forum. */
export const SEO_SAME_AS = [
  'https://github.com/josipmestrovic/kaladont',
  'https://forum.kaladont.hr',
] as const;

export const SEO_OG_SLIKA = `${SEO_BAZA}/slike/og-dijeljenje.png`;
export const SEO_OG_SIRINA = 1200;
export const SEO_OG_VISINA = 630;
export const SEO_OG_ALT = 'Kaladont — online hrvatska igra riječi';

/** Kvadratni favicon, 192×192. */
export const SEO_LOGO = `${SEO_BAZA}/favicon.png`;
export const SEO_LOGO_SIRINA = 192;
export const SEO_LOGO_VISINA = 192;

const SEO_GITHUB_PROFIL = 'https://github.com/josipmestrovic';
const SEO_OSOBA_ID = `${SEO_BAZA}/#josip-mestrovic`;
const SEO_ORGANIZACIJA_ID = `${SEO_BAZA}/#kaladont`;
const SEO_FORUM = SEO_SAME_AS[1];
const SEO_LICENCA = `${SEO_SAME_AS[0]}/blob/main/LICENSE.md`;

/** Načini igre i pristupačnost koji postoje u aplikaciji. */
const SEO_FUNKCIJE = [
  'Brza igra',
  'Izazovi',
  'Trening',
  'Privatne sobe',
  'Čitanje naglas',
  'Font OpenDyslexic',
] as const;

const SEO_PREGLEDNIK = 'Za igranje ti samo treba ažuriran internetski preglednik.';

function seoOgSlika() {
  return {
    '@type': 'ImageObject' as const,
    url: SEO_OG_SLIKA,
    width: SEO_OG_SIRINA,
    height: SEO_OG_VISINA,
  };
}

function seoOsoba() {
  return {
    '@type': 'Person' as const,
    '@id': SEO_OSOBA_ID,
    name: 'Josip Meštrović',
    sameAs: [SEO_GITHUB_PROFIL],
  };
}

function seoOrganizacija() {
  return {
    '@type': 'Organization' as const,
    '@id': SEO_ORGANIZACIJA_ID,
    name: 'Kaladont',
    url: `${SEO_BAZA}/`,
    logo: {
      '@type': 'ImageObject' as const,
      url: SEO_LOGO,
      width: SEO_LOGO_SIRINA,
      height: SEO_LOGO_VISINA,
    },
    email: 'info@kaladont.hr',
    sameAs: [...SEO_SAME_AS],
  };
}

export const PRAVILA_TEME = [
  'kako-igrati',
  'nacini',
  'bodovi',
  'napredak',
  'dnk',
  'pristupacnost',
  'pitanja',
] as const;

export type PravilaTema = (typeof PRAVILA_TEME)[number];

export const PRAVILA_TEME_META: {
  id: PravilaTema;
  naziv: string;
  title: string;
  description: string;
}[] = [
  {
    id: 'kako-igrati',
    naziv: 'Pravila igre',
    title: 'Pravila igre - Kaladont Online',
    description:
      'Pročitajte pravila igre kaladont koja se odnose na našu online multiplayer verziju. Kaladont možete besplatno igrati bez potrebe za registracijom.',
  },
  {
    id: 'nacini',
    naziv: 'Kako sve možeš igrati?',
    title: 'Načini igre Kaladont — Dvoboj, Brza igra, Četveroboj i sobe',
    description:
      'Usporedi načine igre Kaladonta: Dvoboj, Brza igra, Četveroboj, Zagrijavanje i privatne sobe.',
  },
  {
    id: 'bodovi',
    naziv: 'Bodovi i rangovi',
    title: 'Bodovi i rangovi u Kaladontu',
    description:
      'Saznaj kako funkcioniraju bodovi, pobjede, rangovi i ljestvice u online igri riječi Kaladont.',
  },
  {
    id: 'napredak',
    naziv: 'Iskustvo',
    title: 'Iskustvo u Kaladontu — XP, nizovi i ocjena igre',
    description:
      'Saznaj kako se u Kaladontu dobiva iskustvo (XP), kako se množi nizovima i kako se ocjenjuje igra.',
  },
  {
    id: 'dnk',
    naziv: 'Kaladont DNK',
    title: 'Kaladont DNK — što mjeri i kako ga razvijati',
    description:
      'Saznaj što mjeri šest osi Kaladont DNK-a i kako načinom igre — brzina, rječnik, rizik — utječeš na njih.',
  },
  {
    id: 'pristupacnost',
    naziv: 'Pristupačnost',
    title: 'Pristupačnost i čitanje naglas — Kaladont',
    description:
      'Font za disleksiju, čitanje naglas i igra bez tajmera: kako Kaladont olakšava čitanje i igranje svima.',
  },
  {
    id: 'pitanja',
    naziv: 'Pitanja i problemi',
    title: 'Pitanja i problemi — Kaladont',
    description:
      'Odgovori na najčešća pitanja o riječima, čitanju naglas, disleksiji, rangu i igranju Kaladonta online.',
  },
];

export interface DioFaqOdgovora {
  tekst: string;
  href?: string;
  vanjski?: boolean;
}

export interface FaqPitanje {
  pitanje: string;
  /** Isti tekst koji Schema.org šalje, spojen iz dijelova. */
  odgovor: string;
  dijelovi: DioFaqOdgovora[];
}

function faq(pitanje: string, dijelovi: DioFaqOdgovora[]): FaqPitanje {
  return { pitanje, odgovor: dijelovi.map((dio) => dio.tekst).join(''), dijelovi };
}

export const FAQ_PITANJA: FaqPitanje[] = [
  faq('Da li je igra besplatna?', [
    { tekst: 'Da, igra je besplatna i otvorenog koda. Repozitorij igre možeš pronaći na ' },
    { tekst: 'GitHubu', href: 'https://github.com/josipmestrovic/kaladont', vanjski: true },
    { tekst: '.' },
  ]),
  faq('Mogu li igrati bez registracije?', [
    {
      tekst:
        'Da, svi načini igranja otključani su i gostu. Najveća mana je što nemaš trajno spremanje svog napretka.',
    },
  ]),
  faq('Kako prenijeti napredak gosta?', [
    {
      tekst:
        'Gost ima napredak samo na ovom uređaju. Registracijom ga zadržavaš i prenosiš sve što si osvojio.',
    },
  ]),
  faq('Koji su tehnički preduvjeti za igru?', [
    {
      tekst:
        'Trebaš ažuran preglednik. Igri pristupaš sa stolnog računala, laptopa, tableta ili mobitela.',
    },
  ]),
  faq('Ima li reklama u igri? Postoje li opcije plaćanja, pay to win i te sheme?', [
    { tekst: 'U igri nema reklama. Nema ni bilo kakvih oblika plaćanja ni prednosti koje se kupuju.' },
  ]),
  faq('Zašto si napravio ovu igru?', [
    {
      tekst:
        'Htio sam dati ljudima nešto što nije brain rot, nego malo potiče razmišljanje i kreativnost, širi vokabular i općenito je dobro za razvoj mozga.',
    },
  ]),
  faq('Kako olakšati čitanje kod disleksije?', [
    { tekst: 'Uključi font za disleksiju i čitanje naglas na naslovnici ili u Postavkama.' },
  ]),
  faq('Kad uključim font za disleksiju, neka slova izlaze iz svog elementa. Zašto?', [
    {
      tekst:
        'Font za disleksiju je u testnoj fazi i još nismo detaljno testirali ni pokrili sve povezano s njim.',
    },
  ]),
  faq('Zašto čitanje zvuči čudno?', [
    { tekst: 'Uređaj nema hrvatski glas, pa preglednik možda koristi engleski ili neki drugi. Dodaj glas hr-HR prema ' },
    { tekst: 'uputama za pristupačnost', href: '/pravila-kaladonta/pristupacnost' },
    { tekst: ' i osvježi stranicu.' },
  ]),
  faq('Zašto se čitanje uopće ne čuje?', [
    {
      tekst:
        'Provjeri glasnoću, da preglednik dopušta govor i da je glas instaliran. Zatim ponovno učitaj Kaladont.',
    },
  ]),
  faq('Zašto su kod „kralj” i „konj” istaknuta tri znaka?', [
    {
      tekst:
        'lj, nj i dž jedno su slovo. Zadnja dva slova od „konj” su o + nj, dakle onj. Od „kralj” su a + lj, dakle alj.',
    },
  ]),
  faq('Kako igrati bez tajmera?', [
    {
      tekst:
        'Za igru bez tajmera poteza otvori Trening ili privatnu sobu bez tajmera. Javna Brza igra ima 30 sekundi po potezu, a izazovi variraju, ali svi imaju tajmer.',
    },
  ]),
  faq('Zašto riječ nije prihvaćena?', [
    {
      tekst:
        'Provjeri početna slova, kvačice, vrstu riječi i je li oblik već odigran. Pokušaj drugu dok vrijeme traje. Ako misliš da je greška, prijavi riječ.',
    },
  ]),
  faq('Zašto drugi oblik iste riječi ne prolazi?', [
    {
      tekst:
        'Povezani oblici troše se zajedno do kraja igre. Nakon „dobar” ne prolaze „dobra” ni „dobro”.',
    },
  ]),
  faq('Zašto sam ispao?', [
    {
      tekst:
        '„Ne znam”, istek vremena, mrtva slova, posebna riječ na „ka” (ispada sljedeći na redu) ili prekid veze dulji od 10 sekundi. Ako protivnik kaže riječ koja nema nastavak (mrtva slova), automatski ispadaš.',
    },
  ]),
  faq('Kako prijaviti riječ ili problem?', [
    { tekst: 'Na kraju igre, na dnu, otvori poteze i uz spornu riječ odaberi Prijavi. Ili nam ostavi ' },
    { tekst: 'povratne informacije', href: '/povratne-informacije' },
    { tekst: '.' },
  ]),
  faq('Dobivam li u Treningu bodove i XP?', [
    {
      tekst:
        'XP za prihvaćene riječi i bonus za pobjedu protiv botova, ovisno o težini, dobiješ u treningu. Bodove, rang, DNK, formu i ljestvicu ne.',
    },
  ]),
  faq('Zašto piše Piskaralo?', [
    {
      tekst:
        'Rang stiže nakon 10 brzih igara ukupno. Do tada si Piskaralo, a potom ćeš dobiti rang ovisno o tome kako si odigrao tih 10. Potom rang pada i raste, ovisno da li gubiš ili pobjeđuješ.',
    },
  ]),
  faq('Zašto nisam na ljestvici?', [
    {
      tekst:
        'Dnevna ljestvica Brze igre traži 5 završenih javnih Brzih igara tog dana, a tjedna, mjesečna, godišnja i ukupna 10 u tom razdoblju. Niz pobjeda traži barem jednu završenu igru. Najbrži igrači dodatno traže 10 prihvaćenih poteza dnevno, inače 20. Igra pripada danu završetka, po hrvatskom vremenu.',
    },
  ]),
  faq('Kada dobivam zvjezdicu za Top 10?', [
    {
      tekst:
        'Čim dosegneš mjesto od 1 do 10 na dnevnoj, tjednoj ili mjesečnoj ljestvici. Ne treba ostati do kraja razdoblja niti otvoriti ljestvice.',
    },
  ]),
  faq('Daje li privatna soba XP?', [
    {
      tekst:
        'Da, za riječi, eliminacije i kaladont, ali ne ulazi u ljestvice Brze igre ni u rang, DNK, formu i bodove. Unutar jedne privatne sobe, dok traje, postoji lokalna ljestvica da možete pratiti tko je najbolji.',
    },
  ]),
  faq('Kako je napravljen rječnik?', [
    { tekst: 'Rječnik nije ručno prepisan. Krenuo je od leksikona ' },
    { tekst: 'hrLex 1.3', href: 'http://hdl.handle.net/11356/1232', vanjski: true },
    {
      tekst:
        ', koji je sastavio Nikola Ljubešić i objavio preko CLARIN.SI. To je velik popis hrvatskih oblika riječi iz korpusa, s oznakom vrste. Za igru je filtriran i dobio je parove slova i grupe povezanih oblika. Licenca je ',
    },
    { tekst: 'CC BY-SA 4.0', href: 'https://creativecommons.org/licenses/by-sa/4.0/deed.hr', vanjski: true },
    { tekst: '. Više piše na stranici ' },
    { tekst: 'O igri', href: '/o-igri' },
    { tekst: '.' },
  ]),
  faq('Što je ušlo u rječnik, a što nije?', [
    {
      tekst:
        'Ušli su oblici hrvatskih riječi: imenice, glagoli, pridjevi, prilozi i ostale vrste, bez praga koliko se često pojavljuju. Izbačena su vlastita imena, kratice, strane riječi, simboli i sve što nije od hrvatskih slova. Riječ od jednog slova, poput „i” ili „u”, ne može biti potez pa nije u igri.',
    },
  ]),
  faq('Zašto neka riječ fali ili izgleda kao greška?', [
    {
      tekst:
        'Izvor je velik korpus, pa zna ući i tipfeler, a neka prava riječ može izostati. Greške se ne brišu same. Ako vidiš riječ koja nije riječ, ili ti prava riječ ne prolazi, prijavi je na kraju igre. Time se rječnik čisti.',
    },
  ]),
];

export function jePravilaTema(vrijednost: string): vrijednost is PravilaTema {
  return (PRAVILA_TEME as readonly string[]).includes(vrijednost);
}

/** Alias `pravila` i prazan ulaz mapiraju na `kako-igrati`. */
export function normalizirajTemu(ulaz: string | null | undefined): PravilaTema | null {
  if (!ulaz || ulaz === 'pravila') return 'kako-igrati';
  return jePravilaTema(ulaz) ? ulaz : null;
}

export function putanjaPravilaTeme(tema: PravilaTema): string {
  return tema === 'kako-igrati' ? '/pravila-kaladonta' : `/pravila-kaladonta/${tema}`;
}

export function kanonskiUrl(putanja: string): string {
  if (putanja.startsWith('http://') || putanja.startsWith('https://')) return putanja;
  const normalizirana = putanja.startsWith('/') ? putanja : `/${putanja}`;
  return `${SEO_BAZA}${normalizirana === '/' ? '/' : normalizirana}`;
}

export function metaPravilaTeme(tema: PravilaTema) {
  return PRAVILA_TEME_META.find((t) => t.id === tema)!;
}

export function jsonLdSkripta(podaci: Record<string, unknown> | Record<string, unknown>[]): string {
  return JSON.stringify(podaci);
}

export function breadcrumbPravila(tema: PravilaTema) {
  const meta = metaPravilaTeme(tema);
  const itemListElement: {
    '@type': 'ListItem';
    position: number;
    name: string;
    item: string;
  }[] = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Naslovnica',
      item: kanonskiUrl('/'),
    },
    {
      '@type': 'ListItem',
      position: 2,
      name: 'Pravila Kaladonta',
      item: kanonskiUrl('/pravila-kaladonta'),
    },
  ];
  // Hub (`kako-igrati`) je `/pravila-kaladonta` — ne dupliciraj isti URL kao treću stavku.
  if (tema !== 'kako-igrati') {
    itemListElement.push({
      '@type': 'ListItem',
      position: 3,
      name: meta.naziv,
      item: kanonskiUrl(putanjaPravilaTeme(tema)),
    });
  }
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement,
  };
}

export function faqPageJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: FAQ_PITANJA.map((stavka) => ({
      '@type': 'Question',
      name: stavka.pitanje,
      acceptedAnswer: {
        '@type': 'Answer',
        text: stavka.odgovor,
      },
    })),
  };
}

export interface JavnaOcjena {
  /** Prosjek svih zvjezdica, jedna decimala. */
  prosjek: number;
  brojOcjena: number;
  brojRecenzija: number;
}

export function tekstProsjeka(prosjek: number): string {
  return prosjek.toFixed(1).replace('.', ',');
}

export function oblikOcjena(broj: number): string {
  const zadnja = broj % 10;
  const zadnjeDvije = broj % 100;
  if (zadnja === 1 && zadnjeDvije !== 11) return 'ocjena';
  if (zadnja >= 2 && zadnja <= 4 && (zadnjeDvije < 12 || zadnjeDvije > 14)) return 'ocjene';
  return 'ocjena';
}

export const NASLOVNICA_SEO_TITLE = 'Kaladont Online - Multiplayer igra riječi';
export const NASLOVNICA_SEO_DESCRIPTION =
  'Zaigraj kaladont, potpuno besplatno i bez reklama niti potrebe za registracijom. Za igranje ti samo treba ažuriran internetski preglednik.';

export function naslovnicaJsonLd(ocjena: JavnaOcjena | null = null) {
  const aplikacija: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: 'Kaladont',
    url: kanonskiUrl('/'),
    applicationCategory: 'GameApplication',
    operatingSystem: 'Web',
    inLanguage: 'hr',
    isAccessibleForFree: true,
    description: NASLOVNICA_SEO_DESCRIPTION,
    sameAs: [...SEO_SAME_AS],
    author: seoOsoba(),
    publisher: seoOrganizacija(),
    image: seoOgSlika(),
    screenshot: seoOgSlika(),
    ...(NAJNOVIJE_IZDANJE ? { softwareVersion: NAJNOVIJE_IZDANJE.oznaka } : {}),
    releaseNotes: kanonskiUrl('/novosti'),
    discussionUrl: SEO_FORUM,
    license: SEO_LICENCA,
    featureList: [...SEO_FUNKCIJE],
    browserRequirements: SEO_PREGLEDNIK,
    accessibilityFeature: [
      'displayTransformability',
      'synchronizedAudioText',
      'timingControl',
    ],
    genre: 'Igra riječima',
    typicalAgeRange: '16-',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'EUR',
    },
  };
  if (ocjena && ocjena.brojOcjena > 0) {
    aplikacija.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: ocjena.prosjek,
      bestRating: 5,
      worstRating: 1,
      ratingCount: ocjena.brojOcjena,
    };
  }
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Kaladont',
      url: kanonskiUrl('/'),
      inLanguage: 'hr',
      description: NASLOVNICA_SEO_DESCRIPTION,
      author: seoOsoba(),
      publisher: seoOrganizacija(),
    },
    aplikacija,
  ];
}

/** Novosti: popis objavljenih izdanja, najnovije prvo, kao BlogPosting unutar ItemList. */
export function novostiJsonLd(izdanja: readonly Izdanje[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Novosti',
    description: 'Novosti i bilješke izdanja Kaladonta.',
    url: kanonskiUrl('/novosti'),
    inLanguage: 'hr',
    itemListOrder: 'https://schema.org/ItemListOrderDescending',
    numberOfItems: izdanja.length,
    itemListElement: izdanja.map((izdanje, indeks) => ({
      '@type': 'ListItem',
      position: indeks + 1,
      item: {
        '@type': 'BlogPosting',
        headline: izdanje.naslov,
        datePublished: izdanje.objavljeno,
        author: seoOsoba(),
        publisher: seoOrganizacija(),
        inLanguage: 'hr',
        url: kanonskiUrl(urlIzdanja(izdanje)),
        articleBody: izdanje.stavke.join(' '),
      },
    })),
  };
}

export interface BlogZapisLd {
  slug: string;
  title: string;
  description: string;
  date: string;
}

/** Jedna blog objava. */
export function blogObjavaJsonLd(objava: BlogZapisLd) {
  const url = kanonskiUrl(`/blog/${objava.slug}`);
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: objava.title,
    description: objava.description,
    datePublished: objava.date,
    dateModified: objava.date,
    author: seoOsoba(),
    publisher: seoOrganizacija(),
    image: seoOgSlika(),
    inLanguage: 'hr',
    url,
    mainEntityOfPage: url,
  };
}

/** Popis objava na /blog. */
export function blogPopisJsonLd(objave: readonly Pick<BlogZapisLd, 'slug' | 'title'>[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Blog',
    description: 'Edukativni tekstovi o Kaladontu i disleksiji.',
    url: kanonskiUrl('/blog'),
    inLanguage: 'hr',
    itemListOrder: 'https://schema.org/ItemListOrderDescending',
    numberOfItems: objave.length,
    itemListElement: objave.map((objava, indeks) => ({
      '@type': 'ListItem',
      position: indeks + 1,
      name: objava.title,
      url: kanonskiUrl(`/blog/${objava.slug}`),
    })),
  };
}

/**
 * HINT PR15: indeksabilni HTML putovi — naslovnica, hub pravila, /novosti i blog.
 * Tematske podstranice pravila i /o-igri ostaju noindex, follow.
 * Druga i daljnje stranice popisa bloga (`?stranica=`) također ostaju noindex.
 */
export function jeIndeksabilnaPutanja(pathname: string): boolean {
  return (
    pathname === '/' ||
    pathname === '/pravila-kaladonta' ||
    pathname === '/novosti' ||
    pathname === '/blog' ||
    /^\/blog\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pathname)
  );
}

export function robotsZaUrl(url: Pick<URL, 'pathname' | 'searchParams'>): 'index, follow' | 'noindex, follow' {
  if (!jeIndeksabilnaPutanja(url.pathname)) return 'noindex, follow';
  if (url.pathname !== '/blog') return 'index, follow';
  const stranica = url.searchParams.get('stranica');
  if (stranica !== null && stranica !== '1') return 'noindex, follow';
  return 'index, follow';
}
