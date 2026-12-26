# Protokol poruka (Socket.IO)

Svi nazivi događaja i polja su hrvatski bez dijakritika. Tipovi payloada definirani su u `paketi/zajednicko` i dijele ih klijent i poslužitelj — protokol je **jedini ugovor** između njih.

## Autentikacija veze

Pri uspostavi veze klijent u handshake šalje:

```ts
interface PodaciVeze {
  /** Opaque guest token iz localStoragea ILI sesijski token registriranog igrača */
  token: string;
}
```

Poslužitelj razrješava identitet (ili stvara novog gosta) i veže socket uz `igracId`. Po identitetu je dopuštena **jedna aktivna veza** — nova zamjenjuje staru (RS-18).

Klijentski singleton `dohvatiSocket()` otvara Socket.IO vezu WebSocket-first (`transports: ['websocket', 'polling']`, `tryAllTransports: true`). Polling ostaje uključen kao fallback ako WebSocket transport ne uspije. Timeout pokušaja spajanja nije zadan u klijentu i ostaje Socket.IO zadanih **20 s**. Aplikacijske auth greške (`SESIJA_ISTEKLA`, `NEVALJAN_TOKEN`, `DRUGA_KARTICA`) nisu razlog za promjenu transporta. Na `socket.io-client@4.8.3` brzi pad WebSocketa odmah prelazi na polling preko `tryAllTransports`, dok WebSocket koji tiho visi bez odgovora pogađa zadani 20 s Manager timeout bez prelaska na polling; zato je transport commit samostalno revertabilan nakon staging QA-a.

## Događaji: klijent → poslužitelj

| Događaj | Payload | Opis |
|---|---|---|
| `red:udji` | `{}` | Ulazak u red čekanja |
| `trening:zapocni` | opcionalni `{ pravila?, brojRacunala?, profileId? }` + ack | Pokreće Trening (Klasični + 1–3 bota); napušta javni red, odbija se uz aktivnu partiju ili sobu |
| `trening:nastavi` | `{}` | Izričito nastavlja aktivni vlastiti trening i resetira ljudsku neaktivnost; ne utječe na redni timer poteza |
| `tutorial:zapocni` | ack | Pokreće onboarding tutorial (Troboj, 2 Početnik bota, početna `suh`, bez timera) |
| `tutorial:nastavi` | `{}` | Nastavlja pauziranu tutorial partiju nakon što igrač klikne Razumijem. Prvo ispadanje u tutorialu stiže tek nakon ove potvrde; do tada je odigrana riječ i dalje zadnja riječ stola. |
| `red:izadji` | `{}` | Dobrovoljni izlazak iz reda |
| `red:popuni-botove` | `{}` + ack | Odmah popuni javni red botovima; samo kad je u redu točno jedan čovjek |
| `partija:stanje` | `{}` | Zahtjev za trenutačnim stanjem partije nakon ponovnog spajanja |
| `potez:rijec` | `{ rijec: string, turnToken?: string }` | Pokušaj poteza vezan uz trenutačni potez |
| `potez:ne-znam` | `{ turnToken?: string }` | Predaja poteza (klijent traži potvrdu prije slanja) |
| `reakcija:posalji` | `{ poruka: BrzaPoruka }` | Predefinirana brza poruka (rate limit 1/2 s) |
| `soba:izbaci` | `{ igracId: string }` | Vlasnik izbacuje člana iz privatne čekaonice; izbačeni ostaje blokiran za taj kod sobe |

```ts
type BrzaPoruka = "pozdrav" | "sorry" | "dobro-odigrano" | "najjaci" | "cao" | "hej" | "oprosi" | "svaka-cast";
// Ljudski `reakcija:posalji` prihvaća samo prve četiri; botovi smiju i micro-flavour kodove.
// UI prikaz: 👋 Pozdrav! • 😅 Sorry! • 👏 Dobro odigrano! • 😎 Hvala
```

## Događaji: poslužitelj → klijent

| Događaj | Payload | Opis |
|---|---|---|
| `red:stanje` | `StanjeReda` | Real-time popunjenost mjesta; šalje se svima u redu pri svakoj promjeni. Aditivno nosi `brojLjudiURedu`, `smijePopunitiBotovima`, `popunaBotovimaOmogucena`, `najstarijiUsaoUIso`, `sljedeciBotUlazIso`, `cekaSlobodnogBota`, `serverVrijemeIso` i `onlineLjudi` |
| `online:stanje` | `{ onlineLjudi: number }` | Jedinstveni spojeni ljudi (bez botova); samo socketima u javnom redu |
| `partija:pocetak` | `PocetakPartije` | Stol popunjen, partija kreće |
| `partija:stanje` | `StanjePartije` | Potpuno stanje — šalje se pri ulasku/za resinkronizaciju |
| `potez:prihvacen` | `PrihvacenPotez` | Valjan potez; svi za stolom |
| `potez:odbijen` | `OdbijenPotez` | Samo igraču koji je pokušao |
| `partija:eliminacija` | `Eliminacija` | Netko je ispao; svi za stolom |
| `dokaz:zatrazen` | `DokazZatrazen` | PR05: u `dokazi_nastavak` otvoren dokaz autoru; Bruno koji je samo rekao „Ne znam” još nije ispao. Stari klijent ignorira nepoznati događaj. |
| `partija:sustav-bira-rijec` | `SustavBiraRijec` | Jedan prijelaz od 8 s nakon eliminacije ili Kaladont-efekta; nitko ne može igrati, rok je `istekIzboraIso`, bez zasebnog splash ekrana |
| `partija:runda-otvorena` | `RundaOtvorena` | Sustav je otkrio odabranu riječ; red ide na sljedećeg aktivnog igrača nakon napadača |
| `partija:spremanje-rezultata` | `SpremanjeRezultataPartije` | Igra je završila, ali se konačni rezultat još pokušava spremiti; šalje se pri svakom ponovnom pokušaju/reconnectu |
| `partija:ponistena` | `PonistenaPartija` | Partija je prekinuta restartom ili kontroliranim gašenjem; rezultat nije dodijeljen |
| `partija:kraj` | `KrajPartije` | Konačni plasmani, bodovi i privatni XP obračun primatelja; opcionalni `prikazRezultataOdIso` je zajednički rok prikaza detalja — 8 s (`ODGODA_PRIKAZA_REZULTATA_MS`) ili 3 s u Treningu (`ODGODA_PRIKAZA_REZULTATA_TRENING_MS`); ne mijenja se pri reconnectu. Za izazov `izazovSettlement` nosi XP, `novoOtkljucaniIds` i `milestone`. |
| `trening:neaktivnost` | `{ upozorenje: boolean, upozorenjeIso: string, zatvaraIso: string }` | Samo aktivnom ljudskom sudioniku treninga; apsolutni rok upozorenja i tehničkog zatvaranja, obnovljiv je kroz `StanjePartije` |
| `iskustvo:obracun` | `ObracunIskustvaTijekomPartije` | Privatni XP obračun eliminiranog igrača |
| `sanducic:promjena` | `{ razlog: 'nova' \| 'stanje' }` | Privatni signal vlasniku pretinca; bez sadržaja poruke — klijent dohvaća `GET /api/sanducic/sazetak` |
| `reakcija:nova` | `{ igracId: string, poruka: BrzaPoruka }` | |
| `soba:izbacen` | `{ kod: string }` | Ciljanom igraču: vlasnik ga je izbacio iz privatne sobe |
| `greska` | `{ kod: KodGreske, poruka: string }` | Općenite greške (npr. `PREBRZO`, `IZBACEN_IZ_SOBE`) |

## Validacija ulaznih događaja

Tipovi klijenta nisu validacija mrežnih podataka. Poslužitelj svaki ulazni payload provjerava u runtimeu prije izmjene stanja; nevaljani payload, dodatni argumenti i callback koji nije funkcija odbijaju se bez mutacije. Odbijanje payload-a šalje `greska` s kodom `NEVALJAN_PAYLOAD`; neočekivana interna pogreška vraća samo generičku poruku s kodom `INTERNA`, zapisuje događaj, ID veze i tip pogreške bez tokena ili payloada te zatvara pogođenu vezu kako se ona ne bi nastavila koristiti nakon mogućeg djelomičnog neuspjeha.

Ack za `red:udji` je opcionalan: poziv bez callbacka podržan je za fire-and-forget klijente. Ako je callback poslan, mora biti funkcija; poslužitelj ga poziva najviše jednom s `StanjeReda` ili `null`. Klijent koji želi zadani mod uz ack šalje `{}` kao payload; ne šalje eksplicitni `undefined` jer se na žici serijalizira kao `null`. `red:popuni-botove` također prima opcionalni ack: `{ ok: true }` ili `{ ok: false, kod, poruka }`. Kodovi odbijanja: `NEVALJAN_PAYLOAD`, `PREBRZO`, `NISI_U_REDU`, `POPUNA_SAMO_UZ_JEDNOG` (≥2 čovjeka), `POPUNA_NEDOSTUPNA`, `POPUNA_U_TIJEKU`. Broj ljudi čita se neposredno prije odluke; kritični dio do pokretanja stola nema `await`. Svi ostali događaji su jednosmjerni i ne prihvaćaju dodatni callback.

`trening:zapocni` prihvaća stari oblik (samo opcionalni ack) i `{ pravila?, brojRacunala?, profileId? }` pa ack. **ADR-019:** poslužitelj uvijek pokreće `klasicni`; izostanak / `ka_zna` / `dokazi_nastavak` normalizira se na `klasicni`. Izostanak `brojRacunala` = 1; izostanak `profileId` = Iskusni. Nepoznate vrijednosti i dalje = `NEVALJAN_PAYLOAD`. Ack prima `{ pokrenut: true }` ili `{ pokrenut: false, kod, poruka }` (kodovi `VEC_U_PARTIJI`, `VEC_U_SOBI`, `PREVISE_PARTIJA`, `TRENING_NEDOSTUPAN`, `INTERNA`, `NEVALJAN_PAYLOAD`). Sama partija kreće redovnim `partija:pocetak`.

`red:udji` / `red:stanje`: izostanak `pravila` = `ka_zna`; nepoznat pravilnik ili `mod: 'tri_igraca'` (do PR06) = `NEVALJAN_PAYLOAD` — Troboj se **nikad** ne preusmjerava u Četveroboj.

`PocetakPartije`, `StanjePartije` i `KrajPartije` nose `kontekst: 'javna' | 'privatna' | 'trening'`; klijent ga ne može promijeniti. Aditivno nose `pravila` i `spojeniDvoboj`. Trening daje XP za riječi, eliminacije, kaladont i pobjedu protiv botova te otključava kolekciju, ali ne ulazi u formu, niz pobjeda Brze igre, DNK ni bodove. Rezultat može nositi dostignuće Zagrijan za registriranog pobjednika. `rijec:otkljucana` i `iskustvo:obracun` šalju se kad politika daje napredak. Rezervirani botovi u čekaonici pojavljuju se u `red:stanje` kao sudionici koji čekaju; rokove popune određuje isključivo poslužitelj. Privatna soba s tri člana nije javni Troboj.

Neaktivnost treninga: `trening:neaktivnost` šalje rokove upozorenja (4 min) i tehničkog zatvaranja (5 min). `StanjePartije.treningNeaktivnost` sadrži iste apsolutne rokove za reconnect. Samo prihvaćen ljudski potez ili valjan `trening:nastavi` resetira ih; heartbeat i potez botova ne resetiraju. Zatvaranje šalje `partija:ponistena` i ne bilježi pobjedu/poraz.

Socket.IO ograničava pojedinačnu ulaznu poruku na najviše **16 KiB**. Valjane sheme i najveći dopušteni avatar/room payload moraju ostati ispod te granice; povećanje limita zahtijeva mjerenje i odgovarajuću promjenu dokumentacije.

## Tipovi payloada

```ts
/** Format stola. */
type ModPartije = 'dva_igraca' | 'tri_igraca' | 'cetiri_igraca';
/** Pravilnik; izostanak na starom payloadu = ka_zna. */
type PravilnikPartije = 'klasicni' | 'ka_zna' | 'dokazi_nastavak';

interface PayloadUdjiURed {
  mod?: ModPartije;
  pravila?: PravilnikPartije;
}

interface StanjeReda {
  mojIgracId: string;
  mod: ModPartije;
  pravila?: PravilnikPartije;
  /** 2/3/4 mjesta; null = prazno. Igrači vide tko sjeda u real-timeu, s punom statistikom. */
  mjesta: ({
    igracId: string;
    nadimak: string;
    jeGost: boolean;
    jeBot: boolean;
    avatarId: number;
    rang: string | null;      // null dok je Piskaralo (< 10 partija)
    razina: number;
    odigrane: number;
    prosjekBodova: number;
    postotakPobjeda: number;
    odabranaPravila?: PravilnikPartije;
  } | null)[];
  /** Prosjek čekanja zadnjih 100 partija, u sekundama; čekaonica ga više ne prikazuje. */
  prosjekCekanjaSek: number;
  /** Samo ljudi u ovom redu, bez botova. */
  brojLjudiURedu?: number;
  /** true samo kad je u redu točno jedan čovjek i popuna odmah smije krenuti. */
  smijePopunitiBotovima?: boolean;
  /** true dok je popuna botovima uključena i stol još čeka. */
  popunaBotovimaOmogucena?: boolean;
  najstarijiUsaoUIso?: string | null;
  /** Apsolutni rok sljedećeg bota iz iste epizode pragova kao stvarna popuna. */
  sljedeciBotUlazIso?: string | null;
  /** true kad je prag prošao, a fond nema slobodnog bota. */
  cekaSlobodnogBota?: boolean;
  serverVrijemeIso?: string;
  /** Jedinstveni spojeni ljudi (bez botova); samo za čekaonicu. */
  onlineLjudi?: number;
}

interface PostavkePrivatneSobe {
  trajanjePotezaSek: number;
  dopusteneVrste: VrstaRijeci[];
  eliminacijskiBodovi: boolean;
  pravila?: PravilnikPartije; // izostanak = ka_zna
}

interface PocetakPartije {
  partijaId: string;
  mojIgracId: string; // identitet primatelja; poruka se šalje pojedinačno svakom socketu
  sjedala: { igracId: string; nadimak: string; avatarId: number; avatarConfig: AvatarConfigV1 | null; avatarRevision: number; rang: string | null; razina: number; trenutniNiz: number; razinaVatre: 0 | 1 | 2 | 3; odabranaPravila?: PravilnikPartije }[]; // kanonski redom, sjedala 0..N-1; javno N=2/3/4, privatno N=2..8
  mod?: ModPartije;
  pravila?: PravilnikPartije;
  spojeniDvoboj?: boolean; // PR01 uvijek false; true tek u PR06
  // naPotezuId/istekPotezaIso više se ne šalju ovdje - dolaze tek u RundaOtvorena, nakon
  // što sustav odabere prvu riječ (vidi partija:sustav-bira-rijec / partija:runda-otvorena)
}

/** PR05: eksplicitna faza poteza; izostanak = stari klijent izvodi iz sustavBiraRijec. */
type FazaPoteza = "obican_potez" | "dokaz_nastavka" | "sustav_bira" | "zavrsena";

interface SnimkaDokaza {
  izazovId: string;
  izvornaRijec: string;
  trazenaSlova: string;
  autorId: string;
  cekateljId: string;
  razlogOtvaranja: "ne_znam" | "istek" | "prekid_na_potezu";
  cekateljVecIspao: boolean; // true samo nakon napusti/konačnog prekida Brunе
  pocetakIso: string;
  istekPotezaIso: string;
}

interface StanjePartije {
  partijaId: string;
  mojIgracId: string;
  sjedala: { igracId: string; nadimak: string; avatarId: number; rang: string | null }[];
  turnToken: string;                         // jedinstveni identifikator ove instance poteza
  naPotezuId: string;
  trazenaSlova: string | null;
  istekPotezaIso: string;
  runda: number;
  brojIskoristenih: number;
  eliminacije: Eliminacija[];
  sustavBiraRijec: boolean;
  istekIzboraIso: string | null;
  zadnjaRijec: string | null;             // autoritativna zadnja riječ za obnovu prikaza
  zadnjaRijecIgracId: string | null;      // null za sustavsku riječ
  zadnjaRijecVrsta: "rijec" | "sustav_rijec" | null;
  zavrsena: boolean;                      // završena partija nije aktivna za nove poteze
  statusSpremanja: "nije_zavrsena" | "spremanje_rezultata" | "rezultati_spremljeni";
  faza?: FazaPoteza;                      // PR05 aditivno
  dokaz?: SnimkaDokaza | null;            // PR05: samo tijekom dokaz_nastavka
}

/** PR05: odvojeno od eliminacije — otvoren dokaz, Bruno može još biti aktivan. */
interface DokazZatrazen {
  partijaId: string;
  izazovId: string;
  autorId: string;
  cekateljId: string;
  izvornaRijec: string;
  trazenaSlova: string;
  razlogOtvaranja: "ne_znam" | "istek" | "prekid_na_potezu";
  cekateljVecIspao: boolean;
  turnToken: string;
  istekPotezaIso: string;
  serverVrijemeIso: string;
  naPotezuId: string;
}

/** Sustav je počeo birati riječ za otvaranje runde. */
interface SustavBiraRijec {
  istekIzboraIso: string;      // apsolutno vrijeme kad se riječ otkriva (server je sat)
}

// Timer poteza
// `serverVrijemeIso` je trenutak servera u kojem je poruka sastavljena. Klijent
// koristi razliku prema vlastitom satu samo za vizualno odbrojavanje; server
// i dalje donosi konačnu odluku o isteku.

/** Sustav je otkrio nasumično odabranu riječ; igrač na potezu na nju odgovara kao na normalan nastavak. */
interface RundaOtvorena {
  rijec: string;
  trazenaSlova: string;
  naPotezuId: string;
  turnToken: string;                          // isti token vrijedi do promjene poteza
  istekPotezaIso: string;      // apsolutno vrijeme isteka 30s timera (server je sat)
  serverVrijemeIso: string;
  runda: number;
}

interface PrihvacenPotez {
  igracId: string;
  rijec: string;
  trazenaSlova: string;        // dva grafema za sljedećeg
  sljedeciId: string;
  turnToken: string;                          // token novog poteza
  istekPotezaIso: string;
  brojIskoristenih: number;    // za prikaz napretka partije
  nagrada: NagradaZaRijec | null; // jedan efekt; null za običnu riječ
}

interface KrajPartije {
  // Polje je personalizirano po primatelju; nikad ne sadrži tuđe XP stavke.
  mojeIskustvo: ObracunIskustva | null; // null za privatnu sobu
}

interface SpremanjeRezultataPartije {
  partijaId: string;
  poruka: string;
}

interface PonistenaPartija {
  partijaId: string;
  poruka: string;
}

interface NagradaZaRijec {
  intenzitet: "mali" | "srednji" | "veliki";
  rijetkost: "rijetka" | "srednje_rijetka" | "jako_rijetka" | null;
  duljina: "duga" | "srednje_duga" | "jako_duga" | null;
  tekst: string; // npr. „Pogođena je jako rijetka i srednje duga riječ!"
  streak: number; // trenutni streak autora nakon prihvaćenog poteza
}

interface OdbijenPotez {
  kod: "RIJEC_NE_POSTOJI" | "KRIVA_SLOVA" | "RIJEC_ISKORISTENA" | "NIJE_TVOJ_POTEZ" | "STARI_TURN_TOKEN" | "SUSTAV_BIRA_RIJEC";
  poruka: string;              // spreman UI tekst na hrvatskom
}

interface Eliminacija {
  igracId: string;
  plasman: 2 | 3 | 4;
  razlog: "ne_znam" | "istek" | "mrtva_slova_baza" | "mrtva_slova_iskoristeno" | "prekid" | "kaladont";
  /** Tko dobiva bod; null kod samoeliminacije prekidom izvan poteza */
  bodZa: string | null;
  /** Uz razlog mrtva_slova_*: slova koja su ostala bez odgovora */
  slova: string | null;
}

interface KrajPartije {
  partijaId: string;
  plasmani: {
    igracId: string;
    plasman: 1 | 2 | 3 | 4;
    bodovi: number;            // plasman + eliminacije + bonus
    eliminacije: number;
  }[];
  /** Samo za primatelja: novi prosjek i rang (null dok je Piskaralo) */
  mojNoviProsjek: number;
  mojRang: string | null;
}

type KodGreske =
  | "PREBRZO" | "NISI_U_PARTIJI" | "VEC_U_REDU" | "EMAIL_NIJE_POTVRDEN" | "INTERNA"
  | "NISI_U_REDU" | "POPUNA_SAMO_UZ_JEDNOG" | "POPUNA_NEDOSTUPNA" | "POPUNA_U_TIJEKU";
```

## Pravila protokola

1. **Server je sat.** Klijent prikazuje odbrojavanje prema `istekPotezaIso`, ali presudu donosi isključivo server (RS-14).
2. **Token poteza:** `turnToken` se mijenja pri svakoj promjeni instance poteza. Timer i klijentske akcije vezani su uz token; zakašnjeli timer ili payload sa starim tokenom ne smije promijeniti stanje i dobiva `STARI_TURN_TOKEN`.
3. **Resinkronizacija:** nakon ponovnog spajanja istim identitetom poslužitelj vraća vezu u sobu aktivne partije i šalje `partija:stanje`; timer poteza nastavlja teći prema izvornom `istekPotezaIso`. U redu čekanja nema 10-sekundne tolerancije: svaki prekid odmah oslobađa mjesto, a klijent na `/red` nakon povratka ponovno šalje `red:udji` i ulazi na kraj reda. UI aktivne partije uvijek se može obnoviti iz jedne poruke.
4. **Promatrači** (eliminirani igrači) primaju sve događaje stola i smiju slati `reakcija:posalji`.
5. **Idempotentnost:** ponovljeni `red:udji` dok je igrač već u redu ponovno šalje `red:stanje` bez promjene položaja.
6. **Potvrda emaila:** nepotvrđeni registrirani račun dobiva `EMAIL_NIJE_POTVRDEN` pri ulasku u javni red i stvaranju, ulasku ili pokretanju privatne sobe. Gost i račun s potvrđenim aktivnim emailom (i emailom na čekanju) mogu igrati.
7. Svaka poruka poslužitelja nosi spreman hrvatski tekst (`poruka`) — klijent ne sastavlja poruke pravila sam.
8. `nagrada` se izračunava isključivo na poslužitelju nakon prihvaćene riječi igrača. Početne i druge sustavske riječi, kao i odbijeni potezi, nemaju nagradu.
9. Ako riječ istovremeno zadovoljava kriterij rijetkosti i duljine, šalje se jedan `NagradaZaRijec` s oba razloga. Klijent ne pušta dva zvuka i ne stvara dva odvojena efekta.
10. Nagrada se može prikazati svim klijentima u sobi, ali se ista leksemska grupa nagrađuje najviše jednom u jednoj partiji.
