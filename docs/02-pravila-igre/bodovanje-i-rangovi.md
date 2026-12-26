# Bodovanje, rangovi i napredak

Ova stranica opisuje što igrač dobiva za rezultat, kako se računaju javni rangovi i kako napreduju XP, forma, nizovi i dostignuća. **Bodovi, rang, XP, ocjena partije, forma i nizovi različiti su sustavi**: bonus u jednom sustavu ne mijenja izravno ostale.

## Bodovi po partiji

### Četveroboj (4 igrača)

| Rezultat | Bodovi za plasman |
|---|---:|
| 1. mjesto | 3 |
| 2. mjesto | 2 |
| 3. mjesto | 1 |
| 4. mjesto | 0 |

Uz bodove za plasman:

- Igrač čija riječ izazove eliminaciju dobiva **1 bod za tu eliminaciju**.
- Pobjednik dobiva dodatni **1 bod za prvo mjesto**.
- Maksimum je **7 bodova**: 3 za prvo mjesto, 1 bonus za pobjedu i najviše 3 za eliminacije.
- Prekid veze izvan igračeva poteza samoeliminira igrača i ne daje nikome eliminacijski bod. Prekid na potezu može donijeti bod igraču koji je otvorio traženi nastavak; pogledaj [Pravila igre](pravila-igre.md#ispadanje).

### Troboj (3 igrača)

| Rezultat | Bodovi za plasman |
|---|---:|
| 1. mjesto | 2 |
| 2. mjesto | 1 |
| 3. mjesto | 0 |

Uz bodove za plasman:

- Igrač čija riječ izazove eliminaciju dobiva **1 bod za tu eliminaciju**.
- Pobjednik dobiva dodatni **1 bod za prvo mjesto**.
- Maksimum je **5 bodova**: 2 za prvo mjesto, 1 bonus za pobjedu i najviše 2 za eliminacije.
- Prelazak s tri na dva aktivna igrača ne mijenja početni format ni bodovanje.

### Dvoboj (2 igrača)

- Pobjednik dobiva **1 bod**, a poraženi **0 bodova**.
- Bodovanje je fiksno: plasman i eliminacije ne dodaju Dvoboju bodova.

### Privatna soba

- Pobjednik dobiva **2 boda** na privremenoj ljestvici sobe.
- Vlasnik bira želi li dodijeliti dodatni **1 bod za svaku izazvanu eliminaciju**. Ta je opcija pri stvaranju sobe zadano uključena.
- Bodovi i pobjede iz privatne sobe vide se samo na privremenoj ljestvici sobe. Ne mijenjaju javne bodove, rang ni javnu ljestvicu.
- Kod jednakog broja bodova prednost ima igrač s više pobjeda. Rezultat nestaje zatvaranjem sobe.

## Javne statistike i ljestvice

Javni formati (Dvoboj, Troboj, Četveroboj) imaju zaseban broj partija, pobjeda i eliminacija, prosjek bodova, formu i niz pobjeda po veličini stola. Pravilnici se spajaju unutar istog formata. Rezultat jednog formata ne prenosi se u drugi. Rang i Kaladont DNK su zajednički i računaju se iz ponderiranog postotka pobjeda. XP i trajni napredak u dostignućima zajednički su prema politici konteksta.

Stari ukupni poredak (`GET /api/ljestvica`, najmanje **5 završenih javnih partija u odabranom formatu**) ostaje privremeno radi kompatibilnosti; stranica ga više ne prikazuje.

### Ljestvice igrača

Stranica `/ljestvice` (tab **Igrači**) ima dvije grupe metrika. Tab **Najopasnije riječi** ostaje zaseban.

#### Brza igra (vremenske)

Javni Dvoboj i Troboj po metrici, formatu i razdoblju. Stranica nudi filter **Dvoboj | Troboj** (zadano Dvoboj). Privatne, trening i izazov partije ne ulaze.

- **Metrike:** **Prosjek bodova**, **Niz pobjeda**, **Najbrži igrači**, **Niz riječi**.
- **Javna razdoblja:** Mjesečna i Svih vremena. Granice mjeseca su ponoći po zoni `Europe/Zagreb`, interval `[početak, kraj)`. Stari queryji `dnevno`, `tjedno` i `godisnje` padaju na mjesečnu ljestvicu.
- **Pripadnost:** cijela igra pripada razdoblju u kojem je **završila** (`partije.kraj`). Ulaze samo završene javne igre; privatne (`obracuni_partija.vrsta = privatna_gamifikacija`), aktivne i poništene ne.
- **Minimum:** **10** igara za mjesečnu i svih vremena. Za **Najbrže igrače** dodatno **20** prihvaćenih poteza (samo pouzdani agregati `metrike_verzija = 1`). Dnevni i tjedni pragovi ostaju samo za interna Top 10 dostignuća.
- **Prosjek bodova:** zbroj bodova / broj igara, veći je bolji; prosjek 0 je valjan rezultat.
- **Niz pobjeda:** najduži niz uzastopnih pobjeda (plasman 1) unutar razdoblja; svaki drugi plasman ga prekida. Igre se slažu redom **ulaska** (`partije.pocetak`, zatim ID).
- **Najbrži igrači:** ponderirani prosjek `SUM(trajanje_prihvacenih_ms) / SUM(prihvacene_rijeci)`; kraće je bolje. Ne računa se aritmetički prosjek prosjeka partija.
- **Niz riječi:** `MAX(najduzi_niz_rijeci)` unutar jedne kvalificirane javne partije u razdoblju; pozitivna vrijednost za rangiranje.
- **Izjednačenje:** postojeće metrike zadržavaju dosadašnji tie-break; brzina i niz riječi koriste determinističke sekundarne ključeve (potezi/igre, vrijeme, ID). Mjesta su jedinstvena.
- **Početak praćenja:** `LJESTVICE_POCETAK` (obavezno u produkciji). Svih vremena je otključana odmah; za ulazak i dalje treba najmanje 10 igara.
- Obrisani igrači i botovi ne ulaze. Gosti ulaze bez javnog profila.
- Igra s nepotpunim zapisom (bez plasmana) označava rezultat kao nepotpun. Nepoznata `metrike_verzija` nije nula.

#### Ukupni napredak (kumulativne)

Bez vremenskog filtera, countdowna i minimuma Troboja. Rangiraju se samo pozitivne vrijednosti; izvor je isti kao na profilu.

- **Iskustvo (XP):** `igraci.iskustvo_ukupno` (ne razina).
- **Kolekcionari:** broj jedinstvenih kolekcijskih jedinica (`kolekcijskiKljucGrupe`).
- **Izazivači:** broj jedinstvenih završenih aktivnih izazova / veličina kataloga.
- **Dostignuća:** zbroj vidljivih zvjezdica (ista formula kao profil).

Top 10 dostignuća i dalje koriste samo Prosjek bodova i Niz pobjeda.

## Rangovi

Rang je **prikazni status** izračunat iz rezultata javnih partija. Ne utječe na prihvaćanje riječi, odabir protivnika ni ishod partije; može rasti ili padati s novim rezultatima.

**Jedan zajednički rang** vrijedi za sve javne formate (Dvoboj, Troboj, Četveroboj) i sva tri pravilnika. Privatne, trening i poništene partije ne ulaze. Rang ne utječe na matchmaking. Ljestvice Dvoboja i Troboja ostaju odvojene.

Dok igrač ne završi **10 javnih partija ukupno** (sirovi N = N2+N3+N4), status je **Piskaralo**. Nakon desete partije rang odgovara ponderiranom postotku pobjeda. Na vlastitom profilu i na završnom ekranu javne partije, dok je odigrano manje od 10, prikazuje se „Sada si Piskaralo, fali ti još N igara da otključaš titulu” (1 igra, 2–4 igre, 5–10 igara). Broj je isti N2+N3+N4 kao za rang i DNK; trening, privatne sobe, izazovi i tutorial ne ulaze.

### Ponderirani postotak pobjeda

Pobjeda je samo **1. mjesto**. Partije protiv botova u javnom redu ulaze.

- težine: Dvoboj `1.0`, Troboj `1.5`, Četveroboj `1.0`
- Bayesian prior: `α = 5` na 50 %
- `W_w = 1.0·W2 + 1.5·W3 + 1.0·W4`
- `N_w = 1.0·N2 + 1.5·N3 + 1.0·N4`
- `p = (W_w + 2.5) / (N_w + 5.0)`
- prikazni učinak = `100 · p`

Kalibracija Piskarala koristi sirovi `N`, ne ponderirani `N_w`. PR09 rang-jedinice i dalje se pišu na `sudionici_partije` i `igraci` radi kompatibilnosti i čistog `git revert`; prikazni rang dolazi iz formule iznad.

### Pragovi ponderiranog učinka (`100 · p`)

| Rang | Minimalni učinak |
|---|---:|
| Prvopisac | 0 |
| Riječarac | 30 |
| Jezičar | 40 |
| Lektor | 47 |
| Književnik | 50 |
| Jezikoslovac | 55 |
| Doktor riječi | 60 |
| Jezični maestro | 67 |
| Gospodar rječnika | 74 |
| Kaladont | 80 |

Deset Dvoboja s pet pobjeda daje `p = 0.5` → **Književnik**. Deset pobjeda u deset Dvoboja daje posterior iznad 80 % → **Kaladont**.

## XP i razine

XP je trajni napredak, ali nije rezultat partije i ne mijenja izravno rang. Dodjeljuje se za završene javne partije i za privatne sobe. Privatna soba daje XP za riječi, eliminacije i kaladont, ali ne ulazi u ljestvice Brze igre ni u rang, DNK, formu i bodove Brze igre. Razina se računa iz ukupnog XP-a igrača. Maksimalna je razina **100**, a nakon nje dodatni XP više ne povećava razinu.

### Izvori XP-a

| Događaj | XP |
|---|---:|
| Prihvaćena riječ | +1 XP po grafemu (nj/lj/dž = 1) |
| Duga riječ, 10–11 slova | dodatnih +10 |
| Srednje duga riječ, 12–14 slova | dodatnih +20 |
| Jako duga riječ, najmanje 15 slova | dodatnih +35 |
| Rijetka riječ, frekvencija 10–99 | dodatnih +15 |
| Srednje rijetka riječ, frekvencija 1–9 | dodatnih +30 |
| Jako rijetka riječ, frekvencija 0 i najmanje 4 slova | dodatnih +50 |
| Izazvana eliminacija | +25 |
| Pobjeda u javnoj partiji | +50 |
| Pobjeda protiv botova (Trening/Izazov) | Početnik 20/30/40 · Iskusni 50/75/100 · Majstor 100/150/200 · Velemajstor 200/300/400 (dvoboj/troboj/četveroboj); ne množi se drugim multiplikatorima |
| Kaladont / kalodont | zasebnih +100 |

Povećanja za duljinu i rijetkost mogu se dobiti za istu riječ uz osnovni XP za prihvaćenu riječ. Osnovni XP i duljina računaju se grafemima: `nj`, `lj` i `dž` svaki su jedno slovo (npr. `konj` = 3 XP, `njegovatelj` = 9 XP). Rijetkost ovisi o frekvenciji u rječniku. Kaladont donosi fiksnih +100 XP umjesto redovnog osnovnog XP-a i dodataka za duljinu ili rijetkost.

XP za dugu ili rijetku riječ dobiva se pri njezinu prihvaćanju, neovisno o tome je li igrač ranije otključao leksemsku grupu. Trajna kolekcija riječi i dostignuća su zaseban napredak.

### Niz prihvaćenih riječi tijekom partije

Ovaj se niz broji **tijekom jedne partije**. Svaka uzastopna prihvaćena riječ povećava niz, a odbijena riječ vraća ga na nulu. Najdulji niz u partiji određuje bonus iskustva:

| Najdulji niz prihvaćenih riječi u partiji | Bonus iskustva |
|---:|---:|
| 0–2 | +0 % |
| 3 | +10 % |
| 4 | +25 % |
| 5 | +40 % |
| 6 | +60 % |
| 7 | +75 % |
| 8 | +90 % |
| 9 ili više | +100 % |

Bonus se računa na zbroj osnovnih XP stavki u toj partiji. To nije isto što i niz pobjeda kroz više partija.

### Niz pobjeda kroz partije

Niz pobjeda čine uzastopne **javne pobjede** u istom modu. Niz za Četveroboj i niz za Dvoboj odvojeni su. Poraz prekida niz u tom modu. Privatne partije ne povećavaju i ne prekidaju javni niz.

Bonus niza pobjeda dodaje se samo XP-u za osvojenu javnu partiju. Počinje od druge uzastopne pobjede; jedna pobjeda sama po sebi ne donosi bonus.

| Uzastopne pobjede u modu | Četveroboj | Dvoboj |
|---:|---:|---:|
| 1 | +0 % | +0 % |
| 2 | +10 % | +5 % |
| 3 | +20 % | +10 % |
| 4 | +30 % | +15 % |
| 5 | +40 % | +20 % |
| 6 | +50 % | +25 % |
| 7 | +60 % | +30 % |
| 8 | +70 % | +35 % |
| 9 | +80 % | +40 % |
| 10 | +90 % | +45 % |
| 11 | +100 % | +50 % |
| 12 | +100 % | +55 % |
| 13 | +100 % | +60 % |
| 14 | +100 % | +65 % |
| 15 | +100 % | +70 % |
| 16 | +100 % | +75 % |
| 17 | +100 % | +80 % |
| 18 | +100 % | +85 % |
| 19 | +100 % | +90 % |
| 20 | +100 % | +95 % |
| 21 ili više | +100 % | +100 % |

Formula je `min(100 %, (broj uzastopnih pobjeda − 1) × 10 %)` za Četveroboj, odnosno `min(100 %, (broj uzastopnih pobjeda − 1) × 5 %)` za Dvoboj. Primjerice, treća uzastopna pobjeda u Četveroboju donosi +20 %, a treća pobjeda u Dvoboju +10 % dodatnog XP-a prije bonusa ocjene partije.

### Ocjena partije i njezin XP-bonus

Javna partija s dodijeljenim osnovnim XP-om većim od nule dobiva ocjenu od 2 do 5 zvjezdica. Partija bez XP-a dobiva 0 zvjezdica, uključujući i pobjedu. Više nije potreban minimalan broj prihvaćenih poteza. Privatne partije ne dobivaju ocjenu.

Za svaku os računa se razlika između vrijednosti nakon i prije partije, a zatim prosjek tih razlika. Osnovna ocjena je zaokruženi rezultat `(prosječna promjena + 20) / 10`, ograničen na raspon 0–4. Ako je dodijeljen XP, osnovna ocjena ne može biti manja od 2. Pobjedniku se dodaju dvije zvjezdice, a konačna je ocjena ograničena na 5. Ako nakon partije nema nijedne osi, osnovna ocjena je 0; uz dodijeljen XP partija zato dobiva 2 zvjezdice, odnosno pobjeda 4.

| Ocjena partije | XP-bonus |
|---:|---:|
| 0 ili 1 zvjezdica | +0 % |
| 2 zvjezdice | +5 % |
| 3 zvjezdice | +10 % |
| 4 zvjezdice | +15 % |
| 5 zvjezdica | +20 % |

Ocjena ne mijenja bodove ni rang. Njezin XP-bonus dodaje se nakon ostalih XP bonusa.

Postojeće spremljene ocjene ne preračunavaju se. Prosjek igrača zato može sadržavati ocjene izračunate po ranijem i novom pravilu.

### Redoslijed obračuna XP-a i primjer

1. Zbrajaju se XP stavke za prihvaćene riječi, njihovu duljinu i rijetkost, eliminacije, pobjedu i Kaladont.
2. Na zbroj osnovnih XP stavki dodaje se bonus niza prihvaćenih riječi u toj partiji.
3. Ako je igrač osvojio javnu partiju, dodaje se bonus njegova niza pobjeda.
4. Ako je igrač dobio ocjenu partije, dodaje se ocjeni pripadajući XP-bonus.
5. Na kraju se primjenjuje ograničenje razine 100. Zato stvarno dodijeljeni XP može biti manji od obračunate sume.

Primjer: osnovne XP stavke iznose 200 XP, bonus niza prihvaćenih riječi je +0 %, riječ je o trećoj uzastopnoj pobjedi u Četveroboju (+20 %), a ocjena partije je pet zvjezdica (+20 %). Niz pobjeda dodaje 40 XP. Bonus ocjene zatim se računa na 240 XP i dodaje 48 XP. Prije ograničenja razine, igra ukupno donosi 288 XP.

Odbijena riječ prekida niz prihvaćenih riječi unutar partije; poraz prekida javni niz pobjeda u tom modu. To su različiti nizovi, a oba su odvojena od ocjene partije. Igrač koji dobrovoljno napusti partiju ili se ne vrati nakon prekida veze ne dobiva XP za tu partiju.

## Forma i vizualni prikaz niza pobjeda

Forma opisuje najviše posljednjih 10 završenih javnih partija u odabranom modu. U Četveroboju mjeri prosjek bodova, a u Dvoboju udio pobjeda. Modovi se ne miješaju.

- S manje od 5 partija prikazuje se prikupljanje podataka, bez naziva forme.
- Nakon 5–9 partija prikazuje se početna procjena na temelju dostupnih rezultata.
- Nakon 10 partija procjena se temelji na punom uzorku od 10 partija.
- Kada postoji 20 rezultata, zadnjih 10 uspoređuje se s prethodnih 10 radi prikaza trenda.

Svaka razina forme određena je pragovima u tablici. U Dvoboju se broj pobjeda dijeli brojem partija; u Četveroboju zbroj osvojenih bodova dijeli se brojem partija. Primjerice, 5 pobjeda u 10 igara Dvoboja daje 50 % i formu **Odlična**. Prosjek od 2,50 boda u zadnjih 10 igara Četveroboja također je **Odlična**.

| Forma | Udio pobjeda u Dvoboju | Prosjek bodova u Četveroboju |
|---|---:|---:|
| Loša | manje od 10 % | manje od 0,75 |
| Slaba | 10–manje od 20 % | 0,75–manje od 1,25 |
| Prolazna | 20–manje od 30 % | 1,25–manje od 1,75 |
| Dobra | 30–manje od 50 % | 1,75–manje od 2,50 |
| Odlična | 50–manje od 70 % | 2,50–manje od 3,25 |
| Izvanredna | 70–manje od 80 % | 3,25–manje od 4,00 |
| Sjajna | 80–manje od 90 % | 4,00–manje od 5,00 |
| Top forma | 90 % ili više | 5,00 ili više |

Vatra ovisi o trenutačnom javnom nizu pobjeda, a ne o formi. U Četveroboju razine vatre 1/2/3 počinju na 3/5/8 uzastopnih pobjeda; u Dvoboju na 4/8/14 pobjeda. Vatra i obrub ranga samo su vizualni prikazi: ne mijenjaju bodove i ne dodaju poseban XP-bonus.

## Dostignuća

Registrirani igrač otključava dostignuća po razinama. Većina ih ima pet razina; **Utrenirani** ima četiri (1–4 različite težine Treninga). Razina raste kada napredak dosegne sljedeći prag; u jednoj partiji može se prijeći više pragova.

| Dostignuće | Što se broji | Pragovi za razine 1–5 |
|---|---|---|
| Iskusnjara | Dosegnuta razina XP-a | 10, 20, 40, 70, 100 |
| Rijetkolovac | Otkrivene rijetke leksemske grupe | 1, 5, 15, 40, 100 |
| Dugometraš | Odigrane duge riječi | 1, 10, 30, 75, 150 |
| Jezik u plamenu | Najdulji niz prihvaćenih riječi u partiji | 3, 5, 7, 10, 15 |
| Kaladont! | Izvedeni Kaladonti | 1, 3, 10, 25, 50 |
| KA-zna | Ispadanja zbog Kaladonta | 1, 5, 15, 25, 50 |
| Lovac na glave | Izazvane eliminacije | 1, 10, 30, 75, 150 |
| Slijepa ulica | Eliminacije izazvane mrtvim slovima | 1, 5, 15, 40, 100 |
| Završna riječ | Pobjede u javnim partijama | 1, 5, 20, 50, 100 |
| Glas zajednice | Poslane povratne informacije | 1, 2, 3, 4, 5 |
| Zagrijan | Pobjede u Zagrijavanju protiv Računala, samo za registriranog igrača | 1, 5, 20, 50, 100 |
| Utrenirani | Broj različitih težina Treninga s barem jednom pobjedom | 1, 2, 3, 4 |

Privatnim partijama mogu napredovati i otključati se samo **Rijetkolovac**, **Dugometraš** i **Jezik u plamenu**. **Zagrijan** i **Utrenirani** napreduju samo pobjedom u Treningu. Ostala dostignuća zahtijevaju javnu partiju ili javno stečenu razinu XP-a. Dostignuća ne mijenjaju bodove ni rang. Setup `/trening` čita taj napredak preko `GET /api/dostignuca`.

## Gosti i prijenos napretka na račun

Gosti igraju po istim pravilima riječi i bodovanja, ali nemaju javni rang ni javni profil. Njihova statistika povezana je s gostujućim identitetom na tom uređaju; registracijom se taj identitet i napredak pretvaraju u račun. Registrirani igrač može otvoriti profil i statistiku na drugim uređajima.

Detalji pravila riječi i tijeka partije nalaze se u [Pravila igre](pravila-igre.md). Jezični primjeri i iznimke slova nalaze se u [Digrafi i slova](digrafi-i-grafemi.md).