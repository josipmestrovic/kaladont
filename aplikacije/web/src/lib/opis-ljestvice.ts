import {
  MAKSIMALNO_NAJOPASNIJIH_RIJECI,
  PRAG_ELIMINACIJA_NAJOPASNIJIH,
  minimumIgaraZaMetriku,
  minimumPrihvacenihPotezaZaRazdoblje,
  type MetrikaLjestvice,
  type MetrikaVremenskaLjestvice,
  type RazdobljeLjestvice,
} from 'zajednicko';

export interface OpisLjestvice {
  sazetak: string[];
  uvjeti: string | null;
  detalji: string[];
}

const U_RAZDOBLJU: Record<RazdobljeLjestvice, string> = {
  dnevno: 'u tekućem danu',
  tjedno: 'u tekućem tjednu',
  mjesecno: 'u tekućem mjesecu',
  godisnje: 'u tekućoj godini',
  svih_vremena: 'od početka praćenja',
};

const JEDAN = 1;

function oblikPoBroju(broj: number, jedan: string, malo: string, puno: string): string {
  const zadnjeDvije = broj % 100;
  const zadnja = broj % 10;
  if (zadnja === 1 && zadnjeDvije !== 11) return jedan;
  if (zadnja >= 2 && zadnja <= 4 && (zadnjeDvije < 12 || zadnjeDvije > 14)) return malo;
  return puno;
}

function zavrsenihBrzihIgara(broj: number): string {
  return `${broj} ${oblikPoBroju(broj, 'završenu Brzu igru', 'završene Brze igre', 'završenih Brzih igara')}`;
}

function prihvacenihPoteza(broj: number): string {
  return `${broj} ${oblikPoBroju(broj, 'prihvaćen potez', 'prihvaćena poteza', 'prihvaćenih poteza')}`;
}

function uvjetiVremenski(
  metrika: MetrikaVremenskaLjestvice,
  razdoblje: RazdobljeLjestvice,
): string {
  const igre = minimumIgaraZaMetriku(metrika, razdoblje);
  const ulaz = `Za ulazak treba najmanje ${zavrsenihBrzihIgara(igre)}`;
  if (metrika === 'najbrzi_igraci') {
    const pragPoteza = minimumPrihvacenihPotezaZaRazdoblje(razdoblje);
    return `${ulaz}. Uz to treba najmanje ${prihvacenihPoteza(pragPoteza)}.`;
  }
  if (metrika === 'niz_pobjeda') return `${ulaz} i barem jednu pobjedu.`;
  return `${ulaz}.`;
}

function opisVremenski(
  sazetak: string,
  metrika: MetrikaVremenskaLjestvice,
  razdoblje: RazdobljeLjestvice,
): OpisLjestvice {
  return {
    sazetak: [sazetak],
    uvjeti: uvjetiVremenski(metrika, razdoblje),
    detalji: [],
  };
}

const OPISI_VREMENSKI: Record<
  MetrikaVremenskaLjestvice,
  (razdoblje: RazdobljeLjestvice) => OpisLjestvice
> = {
  prosjek_bodova: (razdoblje) =>
    opisVremenski(
      `Rangira se prosjek bodova po završenoj Brzoj igri ${U_RAZDOBLJU[razdoblje]}.`,
      'prosjek_bodova',
      razdoblje,
    ),
  niz_pobjeda: (razdoblje) =>
    opisVremenski(
      `Rangira se najdulji niz uzastopnih pobjeda ${U_RAZDOBLJU[razdoblje]}.`,
      'niz_pobjeda',
      razdoblje,
    ),
  najbrzi_igraci: (razdoblje) =>
    opisVremenski(
      `Rangira se prosječno vrijeme prihvaćenog poteza ${U_RAZDOBLJU[razdoblje]}.`,
      'najbrzi_igraci',
      razdoblje,
    ),
  niz_rijeci: (razdoblje) =>
    opisVremenski(
      `Rangira se najviše prihvaćenih riječi zaredom u jednoj igri ${U_RAZDOBLJU[razdoblje]}.`,
      'niz_rijeci',
      razdoblje,
    ),
};

export function opisLjestvice(
  metrika: MetrikaLjestvice,
  razdoblje: RazdobljeLjestvice,
): OpisLjestvice {
  if (
    metrika === 'prosjek_bodova' ||
    metrika === 'niz_pobjeda' ||
    metrika === 'najbrzi_igraci' ||
    metrika === 'niz_rijeci'
  ) {
    return OPISI_VREMENSKI[metrika](razdoblje);
  }
  if (metrika === 'iskustvo') {
    return {
      sazetak: ['Rangira se ukupni XP.'],
      uvjeti: `Nema posebnih uvjeta. Ostvari ${JEDAN} XP i pojavit ćeš se na listi.`,
      detalji: [],
    };
  }
  if (metrika === 'kolekcija') {
    return {
      sazetak: [
        'Rangira se broj različitih riječi u kolekciji. Oblici iste riječi broje se kao jedna, npr. kuća - kućom.',
      ],
      uvjeti: `Dodaj ${JEDAN} riječ u kolekciju i bit ćeš na ljestvici.`,
      detalji: [],
    };
  }
  if (metrika === 'izazovi') {
    return {
      sazetak: ['Rangira se broj različitih uspješno završenih izazova.'],
      uvjeti: `Dovoljno je pobjediti u ${JEDAN} izazovu.`,
      detalji: [],
    };
  }
  return {
    sazetak: ['Rangira se zbroj zvjezdica, ne broj otključanih dostignuća.'],
    uvjeti: null,
    detalji: [],
  };
}

export function opisNajopasnijihRijeci(): OpisLjestvice {
  return {
    sazetak: [
      'Riječi su poredane po broju potvrđenih eliminacija koje su izazvale. Svaka žrtva se broji.',
      `Na listi su aktivne riječi s najmanje ${PRAG_ELIMINACIJA_NAJOPASNIJIH} eliminacija. Više eliminacija je bolje, a pri jednakom broju ide abecedni red.`,
      `Prikaži sve proširuje popis do ${MAKSIMALNO_NAJOPASNIJIH_RIJECI} riječi.`,
    ],
    uvjeti: null,
    detalji: [
      'Broje se istek vremena, Ne znam, mrtva slova i kaladont kad je uzrok riječ koju je netko odigrao. Prekid veze dok igrač nije na potezu ne ulazi.',
      'Zbroj ne gleda vrstu igre ni razdoblje. Ulaze javne igre, privatne sobe, trening, izazovi i botovi, za cijelo vrijeme.',
    ],
  };
}
