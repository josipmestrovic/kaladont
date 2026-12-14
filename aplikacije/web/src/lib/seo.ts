import { urlIzdanja, type Izdanje } from './izdanja.js';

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

export const FAQ_PITANJA: { pitanje: string; odgovor: string }[] = [
  {
    pitanje: 'Kako olakšati čitanje kod disleksije?',
    odgovor:
      'Uključi font za disleksiju i čitanje naglas na naslovnici ili u Postavkama. Za igru bez tajmera poteza otvori Trening ili privatnu sobu bez tajmera.',
  },
  {
    pitanje: 'Zašto čitanje zvuči engleski ili čudno?',
    odgovor:
      'Uređaj nema hrvatski glas, pa preglednik koristi engleski. Dodaj glas hr-HR prema uputama za pristupačnost i osvježi stranicu.',
  },
  {
    pitanje: 'Zašto se čitanje uopće ne čuje?',
    odgovor:
      'Provjeri glasnoću, da preglednik dopušta govor i da je glas instaliran. Zatim ponovno učitaj Kaladont.',
  },
  {
    pitanje: 'Zašto su kod „kralj” i „konj” istaknuta tri znaka?',
    odgovor:
      'lj, nj i dž jedno su slovo. Zadnja dva slova od „konj” su o + nj, dakle onj. Od „kralj” su a + lj, dakle alj.',
  },
  {
    pitanje: 'Kako igrati bez tajmera?',
    odgovor:
      'Trening nema tajmer poteza. U privatnoj sobi domaćin bira „Bez tajmera”. Javna Brza igra ima 30 sekundi po potezu.',
  },
  {
    pitanje: 'Vide li drugi moj font i čitanje naglas?',
    odgovor: 'Ne. Spremaju se na ovom uređaju i vrijede samo tebi.',
  },
  {
    pitanje: 'Zašto riječ nije prihvaćena?',
    odgovor:
      'Provjeri početna slova, kvačice, vrstu riječi i je li oblik već odigran. Pokušaj drugu dok vrijeme traje.',
  },
  {
    pitanje: 'Zašto drugi oblik iste riječi ne prolazi?',
    odgovor:
      'Povezani oblici troše se zajedno do kraja igre. Nakon „dobar” ne prolaze „dobra” ni „dobro”.',
  },
  {
    pitanje: 'Zašto sam odmah ispao?',
    odgovor:
      '„Ne znam”, istek vremena, mrtva slova, posebna riječ na „ka” (ispada sljedeći na redu), ili prekid veze dulji od 10 sekundi.',
  },
  {
    pitanje: 'Kako prijaviti riječ ili problem?',
    odgovor: 'Na kraju igre otvori poteze i uz spornu riječ odaberi Prijavi.',
  },
  {
    pitanje: 'Dobivam li u Treningu bodove i XP?',
    odgovor:
      'Bodove, rang, DNK, formu i ljestvicu ne. XP za prihvaćene riječi i pobjedu protiv botova (Početnik 20/30/40 · Iskusni 50/75/100 · Majstor 100/150/200 · Velemajstor 200/300/400 za 1/2/3 bota) da. Registriranima pobjeda broji i Zagrijan / Utrenirani.',
  },
  {
    pitanje: 'Zašto piše Piskaralo?',
    // HINT PR15: jedan rang + jedan DNK nakon 10 javnih ukupno (ne po formatu).
    odgovor:
      'Rang i Kaladont DNK stižu nakon 10 javnih igara ukupno (Dvoboj, Brza igra i Četveroboj zajedno). Do tada si Piskaralo.',
  },
  {
    pitanje: 'Zašto nisam na ljestvici?',
    // Javna ljestvica je samo Brza igra (tri_igraca). Niz pobjeda i brzina imaju uži prag.
    odgovor:
      'Dnevna ljestvica Brze igre traži 5 završenih javnih Brzih igara tog dana, a tjedna, mjesečna, godišnja i ukupna 10 u tom razdoblju. Niz pobjeda traži barem jednu završenu igru. Najbrži igrači dodatno traže 30 prihvaćenih poteza dnevno, inače 50. Igra pripada danu završetka, po hrvatskom vremenu.',
  },
  {
    pitanje: 'Kada dobivam zvjezdicu za Top 10?',
    odgovor:
      'Čim dosegneš mjesto od 1 do 10 na dnevnoj, tjednoj ili mjesečnoj ljestvici. Ne treba ostati do kraja razdoblja niti otvoriti ljestvice.',
  },
  {
    pitanje: 'Daje li privatna soba XP?',
    odgovor:
      'Da, za riječi, eliminacije i kaladont, ali ne ulazi u ljestvice Brze igre ni u rang, DNK, formu i bodove.',
  },
  {
    pitanje: 'Kako prenijeti napredak ili promijeniti avatar?',
    odgovor:
      'Gost ima napredak samo na ovom uređaju. Registracijom ga zadržavaš. Avatar i zvuk su u postavkama profila.',
  },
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
  'Zaigraj kaladont i pokušaj ostati zadnji za stolom! Testiraj svoje znanje jezika, osvajaj nagrade, rangiraj se na ljestvicama i još mnogo toga.';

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
    accessibilityFeature: [
      'displayTransformability',
      'synchronizedAudioText',
      'timingControl',
    ],
    playMode: 'MultiPlayer',
    gamePlatform: 'Web',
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
        inLanguage: 'hr',
        url: kanonskiUrl(urlIzdanja(izdanje)),
        articleBody: izdanje.stavke.join(' '),
      },
    })),
  };
}

/**
 * HINT PR15: indeksabilni HTML putovi — naslovnica, hub pravila i /novosti.
 * Tematske podstranice pravila i /o-igri ostaju noindex, follow.
 */
export function jeIndeksabilnaPutanja(pathname: string): boolean {
  return pathname === '/' || pathname === '/pravila-kaladonta' || pathname === '/novosti';
}
