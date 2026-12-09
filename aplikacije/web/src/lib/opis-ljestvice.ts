import {
  BONUS_PRVO_MJESTO,
  BROJ_AKTIVNIH_IZAZOVA,
  ISKUSTVO_ELIMINACIJA,
  ISKUSTVO_KALADONT,
  ISKUSTVO_POBJEDA,
  MAKSIMALNI_BODOVI_TROBOJ,
  MAKSIMALNO_NAJOPASNIJIH_RIJECI,
  PRAG_ELIMINACIJA_NAJOPASNIJIH,
  iskustvoZaDuljinu,
  iskustvoZaPrihvacenuRijec,
  iskustvoZaRijetkost,
  izracunajBodove,
  javnaSjedalaZaMod,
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
  tjedno: 'u tekućem tjednu, od ponedjeljka do ponedjeljka',
  mjesecno: 'u tekućem mjesecu',
  godisnje: 'u tekućoj kalendarskoj godini',
  svih_vremena: 'od početka praćenja',
};

const BEZ_PRAGA = 'Nema vremenskog filtera ni minimalnog broja igara.';

const TKOGOD_ULAZI = 'Gosti ulaze u poredak. Botovi i obrisani računi ne ulaze.';

const GRANICE = 'Dan, tjedan, mjesec i godina režu se u ponoć po vremenu Europe/Zagreb. Tjedan ide od ponedjeljka do ponedjeljka. Igra pripada razdoblju u kojem je završila.';

const OBUHVAT_BRZE = 'U obzir ulaze samo završene javne Brze igre. Privatne sobe, trening i izazovi ne ulaze.';

function oblikPoBroju(broj: number, jedan: string, malo: string, puno: string): string {
  const zadnjeDvije = broj % 100;
  const zadnja = broj % 10;
  if (zadnja === 1 && zadnjeDvije !== 11) return jedan;
  if (zadnja >= 2 && zadnja <= 4 && (zadnjeDvije < 12 || zadnjeDvije > 14)) return malo;
  return puno;
}

function bodova(broj: number): string {
  return `${broj} ${oblikPoBroju(broj, 'bod', 'boda', 'bodova')}`;
}

function zavrsenihBrzihIgara(broj: number): string {
  return `${broj} ${oblikPoBroju(broj, 'završenu Brzu igru', 'završene Brze igre', 'završenih Brzih igara')}`;
}

function prihvacenihPoteza(broj: number): string {
  return `${broj} ${oblikPoBroju(broj, 'prihvaćen potez', 'prihvaćena poteza', 'prihvaćenih poteza')}`;
}

function trobojBodovi(): { prvo: number; drugo: number; trece: number; poEliminaciji: number } {
  const mod = 'tri_igraca' as const;
  const treceBez = izracunajBodove({ plasman: javnaSjedalaZaMod(mod), eliminacije: 0 }, mod);
  const treceSEliminacijom = izracunajBodove(
    { plasman: javnaSjedalaZaMod(mod), eliminacije: treceBez + 1 },
    mod,
  );
  return {
    prvo: izracunajBodove({ plasman: 1, eliminacije: 0 }, mod) - BONUS_PRVO_MJESTO,
    drugo: izracunajBodove({ plasman: 2, eliminacije: 0 }, mod),
    trece: treceBez,
    poEliminaciji: treceSEliminacijom - treceBez,
  };
}

function uvjetiVremenski(metrika: MetrikaVremenskaLjestvice, razdoblje: RazdobljeLjestvice): string {
  const igre = minimumIgaraZaMetriku(metrika, razdoblje);
  const ulaz = `Za ulazak treba najmanje ${zavrsenihBrzihIgara(igre)}.`;
  const godina = razdoblje === 'svih_vremena'
    ? ' Svih vremena otključava se nakon prve godine praćenja.'
    : '';
  if (metrika === 'najbrzi_igraci') {
    const pragPoteza = minimumPrihvacenihPotezaZaRazdoblje(razdoblje);
    return `${ulaz} Uz to treba najmanje ${prihvacenihPoteza(pragPoteza)}.${godina}`;
  }
  if (metrika === 'niz_pobjeda') {
    return `${ulaz} U poredak ulaziš tek s barem jednom pobjedom.${godina}`;
  }
  if (metrika === 'niz_rijeci') {
    return `${ulaz} Broji se samo niz dulji od nule.${godina}`;
  }
  return `${ulaz}${godina}`;
}

function detaljiBrzeIgre(): string[] {
  return [OBUHVAT_BRZE, GRANICE, TKOGOD_ULAZI];
}

function opisProsjeka(razdoblje: RazdobljeLjestvice): OpisLjestvice {
  const bodovi = trobojBodovi();
  return {
    sazetak: [
      `Rangira se prosjek bodova po završenoj Brzoj igri ${U_RAZDOBLJU[razdoblje]}. Veći prosjek je bolji, a nula je valjan rezultat.`,
      'Prosjek je zbroj bodova podijeljen brojem igara, ne ukupan zbroj.',
    ],
    uvjeti: uvjetiVremenski('prosjek_bodova', razdoblje),
    detalji: [
      `U jednoj igri prvo mjesto donosi ${bodova(bodovi.prvo)} i još ${bodova(BONUS_PRVO_MJESTO)} za pobjedu. Drugo mjesto donosi ${bodova(bodovi.drugo)}, treće ${bodova(bodovi.trece)}. Svaka izazvana eliminacija dodaje ${bodova(bodovi.poEliminaciji)}. Najviše u igri je ${bodova(MAKSIMALNI_BODOVI_TROBOJ)}.`,
      'Pri jednakom prosjeku prolazi tko ima više igara, zatim tko je ranije završio zadnju igru.',
      ...detaljiBrzeIgre(),
    ],
  };
}

function opisNizaPobjeda(razdoblje: RazdobljeLjestvice): OpisLjestvice {
  return {
    sazetak: [
      `Rangira se najdulji niz uzastopnih pobjeda ${U_RAZDOBLJU[razdoblje]}, ne ukupan broj pobjeda.`,
      'Drugo ili treće mjesto prekida niz. Niz se ne prenosi iz prethodnog razdoblja.',
    ],
    uvjeti: uvjetiVremenski('niz_pobjeda', razdoblje),
    detalji: [
      'Pri jednakom nizu prolazi tko ima više igara, zatim tko je niz ostvario ranije.',
      ...detaljiBrzeIgre(),
    ],
  };
}

function opisNajbrzih(razdoblje: RazdobljeLjestvice): OpisLjestvice {
  return {
    sazetak: [
      `Rangira se prosječno vrijeme prihvaćenog poteza ${U_RAZDOBLJU[razdoblje]}. Kraće vrijeme je bolje.`,
      'Računa se ukupno vrijeme svih prihvaćenih poteza podijeljeno njihovim brojem, ne prosjek prosjeka pojedinih igara.',
    ],
    uvjeti: uvjetiVremenski('najbrzi_igraci', razdoblje),
    detalji: [
      'U obzir ulaze samo igre u kojima je vrijeme poteza pouzdano izmjereno.',
      'Pri jednakom vremenu prolazi tko ima više prihvaćenih poteza, zatim više igara.',
      ...detaljiBrzeIgre(),
    ],
  };
}

function opisNizaRijeci(razdoblje: RazdobljeLjestvice): OpisLjestvice {
  return {
    sazetak: [
      `Rangira se najviše prihvaćenih riječi zaredom u jednoj igri ${U_RAZDOBLJU[razdoblje]}. Broji se najbolja igra, ne zbroj svih nizova.`,
      'Odbijena riječ vraća trenutni niz na nulu, a nova igra kreće ispočetka.',
      'Istek, Ne znam i ispadanje ne brišu najdulji niz koji si u toj igri već postigao.',
    ],
    uvjeti: uvjetiVremenski('niz_rijeci', razdoblje),
    detalji: [
      'Pri jednakom nizu prolazi tko ima više igara, zatim tko je taj niz ostvario ranije.',
      ...detaljiBrzeIgre(),
    ],
  };
}

function opisIskustva(): OpisLjestvice {
  const slovo = iskustvoZaPrihvacenuRijec('a');
  return {
    sazetak: [
      'Rangira se ukupni XP, ne razina. Više iskustva je bolje.',
      'XP donose prihvaćene riječi, eliminacije, kaladont i pobjeda u javnoj Brzoj igri.',
      'Privatna soba daje XP za riječi, eliminacije i kaladont, ali ne ulazi u ljestvice Brze igre ni u rang, DNK, formu i bodove Brze igre.',
    ],
    uvjeti: BEZ_PRAGA,
    detalji: [
      `Prihvaćena riječ donosi ${bodova(slovo)} po slovu. Dulja riječ dodaje još ${bodova(iskustvoZaDuljinu('duga'))}, ${bodova(iskustvoZaDuljinu('srednje_duga'))} ili ${bodova(iskustvoZaDuljinu('jako_duga'))}. Rjeđa riječ dodaje ${bodova(iskustvoZaRijetkost('rijetka'))}, ${bodova(iskustvoZaRijetkost('srednje_rijetka'))} ili ${bodova(iskustvoZaRijetkost('jako_rijetka'))}.`,
      `Eliminacija donosi ${bodova(ISKUSTVO_ELIMINACIJA)}, pobjeda u javnoj igri ${bodova(ISKUSTVO_POBJEDA)}, a kaladont ${bodova(ISKUSTVO_KALADONT)}.`,
      TKOGOD_ULAZI,
    ],
  };
}

function opisKolekcije(): OpisLjestvice {
  return {
    sazetak: [
      'Rangira se broj različitih osnovnih riječi u kolekciji. Oblici iste riječi broje se kao jedna.',
      'Riječ se može otključati u Brzoj igri, privatnoj sobi, treningu i izazovu.',
    ],
    uvjeti: BEZ_PRAGA,
    detalji: [TKOGOD_ULAZI],
  };
}

function opisIzazivaca(): OpisLjestvice {
  return {
    sazetak: [
      `Rangira se broj različitih uspješno završenih izazova, od ukupno ${BROJ_AKTIVNIH_IZAZOVA}.`,
      'Ponovljeni uspjeh istog izazova ne broji se dvaput.',
    ],
    uvjeti: BEZ_PRAGA,
    detalji: [
      'Pri jednakom broju prolazi tko je ranije završio zadnji od tih izazova.',
      TKOGOD_ULAZI,
    ],
  };
}

function opisDostignuca(): OpisLjestvice {
  return {
    sazetak: [
      'Rangira se zbroj zvjezdica, ne broj otključanih dostignuća.',
      'Dva dostignuća po tri zvjezdice vrijede kao šest zvjezdica.',
    ],
    uvjeti: BEZ_PRAGA,
    detalji: [
      'Pri jednakom zbroju prolazi tko ima više otključanih dostignuća.',
      TKOGOD_ULAZI,
    ],
  };
}

const OPISI_VREMENSKI: Record<
  MetrikaVremenskaLjestvice,
  (razdoblje: RazdobljeLjestvice) => OpisLjestvice
> = {
  prosjek_bodova: opisProsjeka,
  niz_pobjeda: opisNizaPobjeda,
  najbrzi_igraci: opisNajbrzih,
  niz_rijeci: opisNizaRijeci,
};

export function opisLjestvice(metrika: MetrikaLjestvice, razdoblje: RazdobljeLjestvice): OpisLjestvice {
  if (metrika === 'prosjek_bodova' || metrika === 'niz_pobjeda' || metrika === 'najbrzi_igraci' || metrika === 'niz_rijeci') {
    return OPISI_VREMENSKI[metrika](razdoblje);
  }
  if (metrika === 'iskustvo') return opisIskustva();
  if (metrika === 'kolekcija') return opisKolekcije();
  if (metrika === 'izazovi') return opisIzazivaca();
  return opisDostignuca();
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
