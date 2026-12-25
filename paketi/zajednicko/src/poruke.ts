/**
 * Svi UI/serverski tekstovi na hrvatskom - jedno mjesto (konvencije.md).
 * Klijent ne izmišlja tekstove pravila; sve poruke dolaze odavde ili s poslužitelja.
 */

export const PORUKE = {
  rijecNePostoji: (rijec: string) => `${rijec} ne postoji u našoj bazi.`,
  vlastitoImeNijeDopusteno: () => 'Nema osobnih imena i naziva.',
  rijecIskoristena: 'Ta riječ je već iskorištena.',
  rijecIskoristenaOblik: (oblik: string) => `Već je iskorišten oblik te riječi: '${oblik}'.`,
  nedopustenaVrsta: 'Ta vrsta riječi nije dopuštena u ovoj privatnoj sobi.',
  nijeOsnovniOblik: 'U ovoj privatnoj sobi dopušteni su samo osnovni oblici (nominativ imenica, infinitiv glagola).',
  prekratkaRijec: (minGrafema: number) => `Riječ mora imati najmanje ${minGrafema} slova u ovoj sobi.`,
  krivaSlova: (dvaGrafema: string) => `Riječ mora početi na '${dvaGrafema}'.`,
  mrtvaSlovaBaza: (dvaGrafema: string) =>
    `Trenutno u bazi nemamo riječ na '${dvaGrafema}'.`,
  mrtvaSlovaIskoristeno: (dvaGrafema: string) =>
    `Sve riječi na '${dvaGrafema}' već su iskorištene u ovoj igri.`,
  nijeTvojPotez: 'Nisi na potezu.',
  sustavBiraRijec: 'Sustav bira novu riječ. Pričekaj trenutak.',
  prebrzo: 'Usporeni, molimo pričekaj trenutak.',
  vecURedu: 'Već si u redu čekanja.',
  nisiURedu: 'Nisi u redu čekanja.',
  popunaSamoUzJednog: 'Popuna odmah dostupna je samo kad si jedini igrač u redu.',
  popunaNedostupna: 'Popuna botovima trenutačno nije dostupna.',
  popunaUTijeku: 'Popuna botovima je već u tijeku.',
  tutorialNauci: 'Nauči kako se igra',
  tutorialKarticaNaslov: 'Tutorial',
  tutorialKarticaOpis: 'Otključaj ostatak igre tako što odigraš ovaj kratki tutorial!',
  tutorialIgrajOdmah: 'Nauči igrati',
  tutorialGateNaslov: 'KALADONT.HR',
  tutorialGatePrijavaPrije: 'Već imaš račun?',
  tutorialGatePrijavaLink: 'Prijavi se ovdje',
  tutorialGateRegistracija: 'Napravi račun',
  tutorialRazumijem: 'Razumijem',
  tutorialAvatar: 'Ovo si ti. Uvijek sjediš prvi s lijeve strane.',
  tutorialUnosMobitel: 'Upiši riječ koja počinje na zadnja dva slova prethodne riječi, zatim pošalji tipkom za slanje.',
  tutorialUnosDesktop: 'Upiši riječ koja počinje na zadnja dva slova prethodne riječi. Pošalji tipkom za slanje ili pritisni Enter.',
  tutorialPredaja: 'Ako ne znaš riječ, pritisni crvenu tipku X i predaj potez.',
  tutorialPredajaPrviPotez:
    'U ovom tutorialu moraš upisati barem jednu riječ. Na prvom potezu ne možeš predati. Probaj neku od ovih riječi na uh:',
  tutorialCestitka:
    'Čestitamo, naučio si sve što treba! Ispada onaj tko ne zna nastavak. Cilj je ostati zadnji. Sada odigraj samostalno do kraja i pokušaj pobijediti!',
  tutorialPrilika: (prethodna: string, predlozena: string) =>
    `Igrač prije tebe je rekao ${prethodna}. Pošto je tutorial, pomoći ćemo ti — ako napišeš ${predlozena}, izbacit ćeš ga!`,
  tutorialPrilikaDrugaRijec: (rijec: string) =>
    `Upravo imaš priliku izbaciti sljedećeg igrača. Pošalji ponuđenu riječ „${rijec}”.`,
  tutorialPauza: 'Pričekaj i klikni Razumijem.',
  tutorialIspadanje: 'Igra automatski izbacuje igrača kad nema nastavka.',
  tutorialZavrsetak: 'Tutorial je uspješno završen. Sada možeš igrati koliko hoćeš — spreman si za penjanje po ljestvicama.',
  tutorialZavrsetakPobjeda:
    'Čestitamo, pobijedio si u tutorialu! Spreman si za igru i penjanje po ljestvicama.',
  tutorialZavrsetakKraj: 'Prošao si tutorial. Sada si spreman za igranje.',
  tutorialVidiNacineIgranja: 'Vidi sve načine igranja',
  tutorialNedostupan: 'Tutorial trenutačno nije dostupan. Pokušaj ponovno.',
} as const;
