import { describe, expect, it } from 'vitest';
import {
  KLJUC_POCETKA_TRENINGA,
  KLJUC_ZAVRSENOG_TRENINGA,
  izvuciNapredakTreningaIzDostignuca,
  jeNoviIgracTreninga,
  jePrijavljeniIgracTreninga,
  nazivSljedeceTezineTreninga,
  oznaciPocetakTreninga,
  oznaciZavrseniTrening,
  predodabraniProfilTreninga,
  sljedecaTezinaTreninga,
  tekstBonusaPobjedeTreninga,
  tekstNapretkaUtreniranog,
  tekstNapretkaZagrijana,
  trebaCekatiDostignucaZaPredodabir,
  smijePrimijenitiPredodabirTreninga,
  trebaPrikazatiHintPrvogTreninga,
  trebaPrikazatiPreporukuPocetnika,
  ucitajZastavicuPocetkaTreninga,
  ucitajZastavicuZavrsenogTreninga,
} from './trening-onboarding.js';
import { opisTezineTreninga } from './opisi-tezine-treninga.js';

describe('opisTezineTreninga', () => {
  it('ima kratki opis za svaku težinu', () => {
    expect(opisTezineTreninga('pocetnik')).toContain('Čuva te');
    expect(opisTezineTreninga('iskusni')).toContain('uravnoteženo');
    expect(opisTezineTreninga('majstor')).toContain('teške nastavke');
    expect(opisTezineTreninga('velemajstor')).toContain('rijetko predaje');
  });
});

describe('jePrijavljeniIgracTreninga', () => {
  it('čita vrstu iz snapshota, a sesiju samo dok vrsta nije poznata', () => {
    expect(jePrijavljeniIgracTreninga('registriran', false)).toBe(true);
    expect(jePrijavljeniIgracTreninga('admin', false)).toBe(true);
    expect(jePrijavljeniIgracTreninga('gost', true)).toBe(false);
    expect(jePrijavljeniIgracTreninga(null, true)).toBe(true);
    expect(jePrijavljeniIgracTreninga(null, false)).toBe(false);
  });
});

describe('jeNoviIgracTreninga', () => {
  it('gost bez postavki i starta je novi odmah', () => {
    expect(jeNoviIgracTreninga({
      imaSpremljenePostavke: false,
      treningPokrenut: false,
      prijavljen: false,
      dostignucaRijesena: false,
      zagrijanVrijednost: null,
    })).toBe(true);
  });

  it('prijavljeni bez postavki nije novi dok API nije riješen', () => {
    expect(jeNoviIgracTreninga({
      imaSpremljenePostavke: false,
      treningPokrenut: false,
      prijavljen: true,
      dostignucaRijesena: false,
      zagrijanVrijednost: null,
    })).toBe(false);
  });

  it('prijavljeni je novi samo uz Zagrijan 0 nakon API-ja', () => {
    expect(jeNoviIgracTreninga({
      imaSpremljenePostavke: false,
      treningPokrenut: false,
      prijavljen: true,
      dostignucaRijesena: true,
      zagrijanVrijednost: 0,
    })).toBe(true);
    expect(jeNoviIgracTreninga({
      imaSpremljenePostavke: false,
      treningPokrenut: false,
      prijavljen: true,
      dostignucaRijesena: true,
      zagrijanVrijednost: 2,
    })).toBe(false);
  });

  it('spremljene postavke ili start gase novi status', () => {
    expect(jeNoviIgracTreninga({
      imaSpremljenePostavke: true,
      treningPokrenut: false,
      prijavljen: false,
      dostignucaRijesena: true,
      zagrijanVrijednost: 0,
    })).toBe(false);
    expect(jeNoviIgracTreninga({
      imaSpremljenePostavke: false,
      treningPokrenut: true,
      prijavljen: false,
      dostignucaRijesena: true,
      zagrijanVrijednost: 0,
    })).toBe(false);
  });
});

describe('predodabraniProfilTreninga', () => {
  it('ne gazi spremljeni ni ručni odabir', () => {
    expect(predodabraniProfilTreninga({
      spremljeniProfil: 'majstor',
      rucniOdabir: false,
      trenutniProfil: 'pocetnik',
      noviIgrac: true,
      cekaDostignuca: false,
    })).toBe('majstor');
    expect(predodabraniProfilTreninga({
      spremljeniProfil: null,
      rucniOdabir: true,
      trenutniProfil: 'velemajstor',
      noviIgrac: true,
      cekaDostignuca: false,
    })).toBe('velemajstor');
  });

  it('prijavljeni čeka neutralno Iskusni, novi dobiva Početnika', () => {
    expect(trebaCekatiDostignucaZaPredodabir({
      imaSpremljenePostavke: false,
      prijavljen: true,
      dostignucaRijesena: false,
    })).toBe(true);
    expect(predodabraniProfilTreninga({
      spremljeniProfil: null,
      rucniOdabir: false,
      trenutniProfil: 'iskusni',
      noviIgrac: false,
      cekaDostignuca: true,
    })).toBe('iskusni');
    expect(predodabraniProfilTreninga({
      spremljeniProfil: null,
      rucniOdabir: false,
      trenutniProfil: 'iskusni',
      noviIgrac: true,
      cekaDostignuca: false,
    })).toBe('pocetnik');
  });
});

describe('smijePrimijenitiPredodabirTreninga', () => {
  it('zamrzava predodabir nakon ručnog odabira, spremanja ili starta', () => {
    expect(smijePrimijenitiPredodabirTreninga({
      rucniOdabir: false,
      imaSpremljenePostavke: false,
      treningPokrenut: false,
      pokretanjeUTijeku: false,
    })).toBe(true);
    expect(smijePrimijenitiPredodabirTreninga({
      rucniOdabir: true,
      imaSpremljenePostavke: false,
      treningPokrenut: false,
      pokretanjeUTijeku: false,
    })).toBe(false);
    expect(smijePrimijenitiPredodabirTreninga({
      rucniOdabir: false,
      imaSpremljenePostavke: true,
      treningPokrenut: false,
      pokretanjeUTijeku: false,
    })).toBe(false);
    expect(smijePrimijenitiPredodabirTreninga({
      rucniOdabir: false,
      imaSpremljenePostavke: false,
      treningPokrenut: true,
      pokretanjeUTijeku: false,
    })).toBe(false);
    expect(smijePrimijenitiPredodabirTreninga({
      rucniOdabir: false,
      imaSpremljenePostavke: false,
      treningPokrenut: false,
      pokretanjeUTijeku: true,
    })).toBe(false);
  });
});

describe('hint i preporuka', () => {
  it('hint ostaje dok trening nije pokrenut', () => {
    expect(trebaPrikazatiHintPrvogTreninga(false)).toBe(true);
    expect(trebaPrikazatiHintPrvogTreninga(true)).toBe(false);
  });

  it('badge nestaje ako je igrač ručno odabrao drugu težinu', () => {
    expect(trebaPrikazatiPreporukuPocetnika({
      noviIgrac: true,
      rucniOdabir: false,
      profil: 'pocetnik',
    })).toBe(true);
    expect(trebaPrikazatiPreporukuPocetnika({
      noviIgrac: true,
      rucniOdabir: true,
      profil: 'iskusni',
    })).toBe(false);
    expect(trebaPrikazatiPreporukuPocetnika({
      noviIgrac: true,
      rucniOdabir: false,
      profil: 'iskusni',
    })).toBe(false);
  });
});

describe('sljedecaTezinaTreninga', () => {
  it('diže težinu do Velemajstora, zatim staje', () => {
    expect(sljedecaTezinaTreninga('pocetnik')).toBe('iskusni');
    expect(sljedecaTezinaTreninga('iskusni')).toBe('majstor');
    expect(sljedecaTezinaTreninga('majstor')).toBe('velemajstor');
    expect(sljedecaTezinaTreninga('velemajstor')).toBeNull();
    expect(nazivSljedeceTezineTreninga('majstor')).toBe('Velemajstor');
    expect(nazivSljedeceTezineTreninga('velemajstor')).toBeNull();
  });
});

describe('tekstovi napretka', () => {
  it('sklanja pobjede i zatvara max razinu', () => {
    expect(tekstNapretkaZagrijana({ vrijednost: 1, sljedeciPrag: 5 })).toBe('Zagrijan: 1/5 pobjeda');
    expect(tekstNapretkaZagrijana({ vrijednost: 3, sljedeciPrag: 5 })).toBe('Zagrijan: 3/5 pobjeda');
    expect(tekstNapretkaZagrijana({ vrijednost: 2, sljedeciPrag: 5 })).toBe('Zagrijan: 2/5 pobjeda');
    expect(tekstNapretkaZagrijana({ vrijednost: 100, sljedeciPrag: null })).toBe(
      'Zagrijan: sve razine (100 pobjeda)',
    );
    expect(tekstNapretkaUtreniranog(2)).toBe('Utrenirani: 2/4 težine');
    expect(tekstNapretkaUtreniranog(4)).toBe('Utrenirani: sve težine (4/4)');
  });
});

describe('izvuciNapredakTreningaIzDostignuca', () => {
  it('čita Zagrijan i Utrenirani, a nepotpun odgovor odbija', () => {
    expect(izvuciNapredakTreningaIzDostignuca({
      dostignuca: [
        { id: 'zagrijan', vrijednost: 3, razina: 1, sljedeciPrag: 5 },
        { id: 'utrenirani', vrijednost: 2, razina: 2, sljedeciPrag: 3 },
      ],
    })).toEqual({
      zagrijan: { id: 'zagrijan', vrijednost: 3, razina: 1, sljedeciPrag: 5 },
      utrenirani: { id: 'utrenirani', vrijednost: 2, razina: 2, sljedeciPrag: 3 },
    });
    expect(izvuciNapredakTreningaIzDostignuca({ dostignuca: [] })).toBeNull();
    expect(izvuciNapredakTreningaIzDostignuca(null)).toBeNull();
  });
});

describe('pohrana starta i bonus tekst', () => {
  it('zastavica starta preživljava kvotu i čita se natrag', () => {
    const mem = new Map<string, string>();
    const pohrana = {
      getItem: (kljuc: string) => mem.get(kljuc) ?? null,
      setItem: (kljuc: string, vrijednost: string) => {
        mem.set(kljuc, vrijednost);
      },
    };
    expect(ucitajZastavicuPocetkaTreninga(pohrana)).toBe(false);
    oznaciPocetakTreninga(pohrana);
    expect(mem.get(KLJUC_POCETKA_TRENINGA)).toBe('1');
    expect(ucitajZastavicuPocetkaTreninga(pohrana)).toBe(true);
    expect(() => oznaciPocetakTreninga({
      setItem: () => {
        throw new Error('quota');
      },
    })).not.toThrow();
  });

  it('zastavica završenog treninga preživljava kvotu i čita se natrag', () => {
    const mem = new Map<string, string>();
    const pohrana = {
      getItem: (kljuc: string) => mem.get(kljuc) ?? null,
      setItem: (kljuc: string, vrijednost: string) => {
        mem.set(kljuc, vrijednost);
      },
    };
    expect(ucitajZastavicuZavrsenogTreninga(pohrana)).toBe(false);
    oznaciZavrseniTrening(pohrana);
    expect(mem.get(KLJUC_ZAVRSENOG_TRENINGA)).toBe('1');
    expect(ucitajZastavicuZavrsenogTreninga(pohrana)).toBe(true);
    expect(() => oznaciZavrseniTrening({
      setItem: () => {
        throw new Error('quota');
      },
    })).not.toThrow();
  });

  it('bonus tekst razlikuje pobjedu i poraz', () => {
    expect(tekstBonusaPobjedeTreninga({ pobjeda: true, bonusXp: 50 })).toBe(
      'Pobjeda protiv botova: +50 XP',
    );
    expect(tekstBonusaPobjedeTreninga({ pobjeda: false, bonusXp: 50 })).toBe(
      'Bonus za pobjedu protiv botova nije dodijeljen.',
    );
  });
});
