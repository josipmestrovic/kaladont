# Admin nadzor poslužitelja

Čekaonice Dvoboja i Četveroboja tijekom odbrojavanja prikazuju konačna sjedala iz `partija:pocetak`, uključujući botove koji su upravo popunili zadnja mjesta. Zadnja poruka reda ne smije isprazniti puna sjedala nakon najave početka. Identitet bota ostaje neoznačen običnom igraču.

Admin ima zaseban odjeljak za CPU jedne jezgre aplikacijskog procesa, RSS/heap, event-loop p95, HTTP p95 i 4xx/5xx, Socket.IO pokušaje/odbijanja/autorizaciju, partije/treninge i bazu. Brojači spajanja i botova vrijede od pokretanja; HTTP metrike pokrivaju petosekundni prozor. Prikazuje se vrijeme uzorka, zastarjelost nakon 15 s, izdanje i ograničena povijest CPU/RAM od 15 minuta. Povijest se briše restartom. Na uskom zaslonu vrijednosti i trendovi slažu se u jedan stupac, bez horizontalnog pomicanja.

Automatsko osvježavanje radi samo u vidljivoj kartici i ne preklapa zahtjeve. Greška dohvaćanja ne skriva posljednji uzorak. Alarm prikazuje aktivnost, zadnji uspješan prihvat emaila i grešku slanja; probnu obavijest pokreće samo izričit admin klik i dostupna je samo kada su email alarmi uključeni. Nema javne rute za ove podatke niti tipke za reset brojača.
# Specifikacija ekrana

Svi ekrani dizajniraju se **mobile-first (portret)**. Većina desktop prikaza centrira isti sadržaj unutar `max-width: 1000px` kontejnera; naslovnica je namjerna iznimka s dvije kolone na desktopu i jednom kolonom na mobitelu. Ovdje je funkcionalna specifikacija — vizualni jezik definira [vizualni-identitet.md](vizualni-identitet.md).

## 0. Header / navigacija (trajna traka)

**Svrha:** brz pristup povratku i profilu. Jedna `Header` komponenta: na naslovnici (`/`) samo desni blok (sandučic + avatar, overlay), na ostalim app rutama puni chrome. Ne prikazuje se u čekaonici (`/red`) ni na cijeloj ruti partije (`/partija/*`) kao globalni layout header.

- Traka je potpuno transparentna, bez donjeg obruba i bez sjene, tako da se vizualno stapa s pozadinom stranice.
- **Naslovnica:** Header u načinu „samo desno” (bez Nazad/Početna/Naprijed i bez admin navigacije); isti box model desnog bloka kao na `/profil`.
- **Lijevo na svim drugim stranicama s headerom:** klikabilna narančasta povratna strelica „Nazad” (`history.back()`). Ako prethodna ruta nije root `/` ili nije poznata, uz nju se prikazuje „Početna” (`/`). Nakon povratka kroz povijest može se pojaviti „Naprijed” (`history.forward()`).
- **Desno:** avatar korisnika ili gosta (gost: zeleni krug s tekstom „Gost”); klik vodi na `/profil`. Uz avatar je Lucide zvono s crvenom točkicom dok ima nepročitanih poruka; klik vodi na `/obavijesti`.
- **Admin:** ispod glavnog headera (ne na naslovnici) vidi dodatnu navigaciju: **Nadzor**, **Analitika**, **Prijave**, **Rječnik** i **Mišljenja korisnika**. Ta navigacija je samo pogodnost; server zasebno štiti svaku admin rutu.

## Sandučic (mailbox)

- Ulaz je isključivo ikona u Headeru (naslovnica i app rute); nema stavke u glavnoj navigaciji ni bannera.
- Nakon #311 nema tosta „Imaš N novih obavijesti”. Header zvono i badge prate nepročitane. Registrirani na naslovnici vide pager nepročitanih. Na završnom ekranu rezultata ostaje diskretan klikabilan sažetak.
- Pročitano ≠ najavljeno: potvrda najave na završnom sažetku ne čita poruku; badge prati nepročitane.
- Viewer `/obavijesti` je jedan feed najnovijih obavijesti (max 20 po igraču), bez filtera i bez „Označi sve”. Tijekom prvog pregleda oznake nepročitanih ostaju vidljive; trajno označavanje (i nestanak badgea u headeru) događa se pri izlasku s `doAt` = trenutak ulaska, tako da poruke pristigle tijekom posjeta ostanu nepročitane. Jedina skupna akcija je „Obriši sve obavijesti” (s potvrdom; onemogućena kad je prazno). LVL i nazivi dostignuća/kolekcionarskih razina ističu se boldom u stilu igre.
- Potpuni katalog kanala: [inventar-obavijesti.md](inventar-obavijesti.md).

## Globalne obavijesti

- Status veze, potvrda uspješne akcije i upozorenje o čitanju naglas prikazuju se kao plutajuće kartice u zajedničkom stupcu, jedna ispod druge.
- Dok je čitanje naglas uključeno, obavijest objašnjava da govor ovisi o glasovima koje preglednik izlaže, prikazuje procijenjenu platformu te jezike preglednika i glasova, i vodi na temu **Pristupačnost** u `/pravila-kaladonta/pristupacnost`. Jezik preglednika nije nužno jezik operacijskog sustava. Ti se podaci koriste samo u pregledniku i ne šalju poslužitelju.
- **Razumijem** skriva govornu obavijest i potvrdu čuva lokalno dok je čitanje uključeno. Isključivanje čitanja briše potvrdu; iduće uključivanje ponovno prikazuje obavijest. Nedostupan hrvatski glas upozorava, ali ne blokira prekidač.

## 1. Landing (`/`)

**Svrha:** jedan pogled → odabir glavne akcije ili informativne stranice.

- Ilustracija Kaladonta nije prikazana ni na desktopu ni na mobitelu. Naslov i navigacija centrirani su u jednoj koloni po sredini ekrana.
- H1 prikazuje „KALADONT online”; na desktopu su riječi u istom retku, a na mobitelu u dva retka. Oznaka **DEMO** i H1 dijele isti lijevi rub i poravnati su s lijevim rubom glavne navigacije. Oznaka verzije nije prikazana.
- Animirane padajuće riječi u pozadini montiraju se samo na viewportu **od 1280 px naviše**; na užim ekranima se ne pokreću. Uz `prefers-reduced-motion` animacija je isključena i na desktopu.
- Pozadina koristi statički fond od oko 1 100–1 500 učestalih hrvatskih riječi bez slijepih ulica te zaseban pool mrtvih završetaka iz bot Poola 1. Lijeva i desna kolona su neovisni simulatori. Partija završava samo riječju `kaladont` ili mrtvom riječi; obje su narančaste, a samo `kaladont` ima veći font i puls. Kad kartica ode u pozadinu, animacija i spawn se pauziraju; povratak ne slaže riječi jednu preko druge.
- Uža glavna navigacija ima osnovne retke **Igraj**, **Pravila**, **Ljestvica** i **Moja statistika**. „Moja statistika” vodi na zadani statistički prikaz `/profil#statistika`. Sekundarne stavke imaju tamni standardni tekst i ikone, zelenu strelicu te tekst lijevo poravnat uz ikonu.
- Glavna navigacija koristi vlastite SVG assete: `GiToothbrush` za Igraj, `GiSpellBook` za Pravila, `GiHoleLadder` za Ljestvicu, `GiGamepad` za Moju statistiku, `GiAutoRepair` za Postavke, `GiExitDoor` za Odjavu te `GiTwoShadows` za Prijavu i Registraciju. Modal igre koristi ikone formata (uključujući Troboj) i privatne sobe.
- Svi korisnici vide **Postavke** (`/postavke`, uz preusmjeravanje na `/profil?tab=postavke#postavke`); promjena teme dostupna je isključivo ondje. Registrirani korisnik dodatno vidi blago narančastu akciju **Odjavi se**. Gost vidi **Prijavi se** i **Registriraj se**. Editor avatara (`/profil/avatar`) dostupan je i gostima.
- <!-- HINT: Brza igra = popup Dvoboj/Troboj; Trening = /trening (ADR-019). -->
- Glavna navigacija: **Brza igra**, **Izazovi**, **Trening**, **Privatna soba**. **Brza igra** otvara popup s dva jednaka gumba: **2 igrača (Dvoboj)** i **3 igrača (Troboj)**, bez predodabira. U popupu je live brojač „Trenutno X igrača online”. `?igraj=1` otvara isti popup. **Trening** vodi na `/trening`: težina bota → broj botova (Klasični pravilnik fiksan; URL pokretanja `/zagrijavanje`). Četveroboj nije u popupu.
- **Pravila** vode na `/pravila-kaladonta`, a **Ljestvice** na `/ljestvice`. Kratki SEO uvod ispod H1 vodi na hub pravila; na niskim ekranima ostaje u DOM-u (vizualno skriven) radi SEO-a. Vertikalni scroll na naslovnici je dopušten.
- Tipografija na naslovnici: labele glavne navigacije **20px** (mobitel) / **24px** (desktop); prekidači **Font za disleksiju** i **Čitanje naglas** **16px** / **18px**. Ako labele prekidača ne stanu u jedan red, prelaze u drugi (bez truncatea).
- Footer na dnu naslovnice sadrži **Povratne informacije** (`/povratne-informacije`), **Uvjeti** (`/uvjeti`) i **Privatnost** (`/privatnost`). CTA **pridruži zajednici** (forum) je u SEO uvodu, ne u footeru. Desktop: navigacija lijevo, copyright desno; mobitel: copyright ispod navigacije.
- Neposredno iznad footera stoji redak **Zadnje ažuriranje: 23. 11. 2026. · Vidi što je novo**. Datum je datum najnovijeg objavljenog izdanja iz `aplikacije/web/src/lib/izdanja.json` ([ADR-018](../03-arhitektura/odluke/018-calver-izdanja-i-tiha-azuriranja.md)) i prikazuje se kao običan `<time>` (nije poveznica); samo „Vidi što je novo” vodi na `/novosti`. Tiha ažuriranja ne mijenjaju datum. Redak ne prikazuje oznaku verzije ni commit, a bez objavljenog izdanja se ne prikazuje. Desktop: lijevo iznad navigacije footera, izvan toka stranice, pa ne povećava njezinu visinu; mobitel: centrirano iznad footera. Na zaslonima užim od 380 px i uz font za disleksiju „Vidi što je novo” prelazi u vlastiti redak, bez razdjelnika.
- Font za disleksiju i čitanje naglas nalaze se u **Postavkama** za goste i registrirane korisnike. Font mijenja tipografiju cijelog sučelja; čitanje naglas izgovara novu riječ na stolu Web Speech API-jem uz `hr-HR`. Postavke se spremaju lokalno u pregledniku. Uključeno čitanje naglas prikazuje globalnu obavijest koju korisnik može potvrditi.
- Pravila (`/pravila-kaladonta/pristupacnost`) objašnjavaju govornu mogućnost i vode na upute za Android, iPhone/iPad, Windows, Mac i Linux. Ista tema opisuje disleksiju i moguću vrijednost jezične igre bez terapijskih tvrdnji.
- Zaseban red poveznica Prijavi se / Registriraj se ispod navigacije ne prikazuje se; te su akcije dio jedinstvene navigacije gosta.
- Gost s **0–3** završene javne partije (Dvoboj + Troboj + Četveroboj; bez tutoriala, treninga, privatnih soba i izazova) na punoj naslovnici **nema** glavni registracijski CTA ni uvod s linkom **registrirati**. Diskretni **Prijavi se** / **Registriraj se** u header izborniku i **Prijavi se ovdje** / **Napravi račun** na tutorial gateu ostaju. Gost s 0 XP i dalje može otvoriti accordion **Pravila**.
- Gost s **4–5** javnih partija vidi blagi CTA: naslov **Sačuvaj napredak**, tekst „Već imaš nekoliko partija. Registracijom napredak ostaje i na drugim uređajima.” i gumb **Registriraj se**.
- Gost s **6+** javnih partija vidi jaki CTA **Sačuvaj svoj napredak** s **Nastavi s Googleom** i **Registriraj se e-mailom**. „Nakon 5. partije” znači 6+, bez preklapanja na 5.
- Prečaci **Misije**, **Kolekcija** i **Dostignuća** za gosta, dok bi inače pisala suha nula, pokazuju teaser: „Odigraj prvu partiju”, „Odigraj prvu partiju i započni kolekciju”, „Odigraj prvu partiju i skupljaj zvjezdice”.

## 2. Red čekanja (`/red?mod=tri_igraca&pravila=klasicni`)

- Javna čekaonica je **Brza igra · Klasična pravila**: Dvoboj (2 mjesta) ili Troboj (3 mjesta). `/red?mod=dva_igraca` bez pravilnika ide na Klasični Dvoboj.
- Čim se skupi pun stol, countdown (6 s u stagingu/produkciji) i partija kreće.
- Popuna botovima: Dvoboj **30 s**, Troboj fiksno **10 s / 20 s** bez jittera ([botovi.md](../02-pravila-igre/botovi.md)). Timer poteza ostaje **30 s**.
- Kad je `popunaBotovimaOmogucena`, čekaonica piše točno: „Ako nema dovoljno igrača, botovi popunjavaju slobodna mjesta.” Prikazuje live countdown `Botovi ulaze za {n} s` sa serverskog roka (ili „Čekamo slobodnog bota.”) i `Online igrača: N` (samo ovdje, ne na naslovnici). Nema teksta „Prosječno čekanje: 15–20 s”. Kad je popuna isključena, copy o botovima i gumb se ne prikazuju.
- Gumb **Popuni odmah botovima** vidi se odmah samo kad je igrač sam u redu. Kad čekaju ≥2 čovjeka, gumb je skriven uz objašnjenje „Popuna odmah dostupna je samo kad si jedini igrač u redu.”; poslužitelj isti zahtjev odbija. Nakon uspješne popune gumb ostaje zaključan do početka partije.
- Gosti idu ravno u čekaonicu bez prompta za ime. Nema izbora „ljudi vs botovi” prije ulaska u red.

## 2d. Trening (`/trening` → `/zagrijavanje`)

- Setup na `/trening`: igrač bira **težinu** (zadano Iskusni) i **broj botova** (1–3). Pravilnik je uvijek Klasični ([ADR-019](../03-arhitektura/odluke/019-trening-samo-klasicni.md)); nema odabira KA-zna / Dokaži nastavak.
- `/zagrijavanje` odmah šalje `trening:zapocni` s `pravila=klasicni`, prikazuje pripremu s težinom, napomenu o treningu i gumb **Odustani**. Nakon `partija:pocetak` vodi na `/partija/:id`.
- Greška (zauzet poslužitelj, isključen trening, aktivna partija ili soba) prikazuje poruku i **Pokušaj ponovno**; igrač koji već ima partiju preusmjerava se na nju.
- Protivnici su privremeni botovi po odabranom profilu (fiksna imena/avatari). Nema timera poteza; natjecateljski XP/rang/forma nisu dio treninga (kolekcija/XP riječi i Zagrijan po postojećim pravilima).

## 2b. Povratne informacije (`/povratne-informacije` i `/zahvala-za-informacije`)

- Stranica je dostupna samo registriranim korisnicima. Sadrži jednu obaveznu poruku s najmanje 20 znakova i gumb **Pošalji**.
- Pri prvom uspješnom slanju prikazuje se početno označen checkbox **Želim ocijeniti igru i time pomoći u daljnjem razvoju**. Dok je označen, svih šest ocjena od 1 do 5 zvjezdica je obavezno: Pravila, Rječnik, Vrijeme za potez, Snalaženje u aplikaciji, Brzina učitavanja i Gamifikacija.
- Korisnik može odznačiti checkbox i poslati samo poruku. Nakon prvog uspješnog obrasca, bez obzira na odabir checkboxa, detaljna anketa se više ne prikazuje; sljedeća slanja imaju samo poruku.
- Uspješno slanje vodi na `/zahvala-za-informacije` s porukom zahvale za aktivno sudjelovanje u poboljšanju igre.
- Svako uspješno slanje povećava dostignuće **Glas zajednice**; pet brzih razina otključava se na 1, 2, 3, 4 i 5 obrazaca.

## 2c. Mišljenja korisnika (`/misljenja-korisnika`)

- Dostupno samo administratoru. Prikazuje najnovija mišljenja, filtere `sve`/`nova`/`pregledana`/`arhivirana`, detalj poruke i dostupne ocjene.
- Admin vidi nadimak, email i vrijeme slanja te može označiti mišljenje pregledanim ili arhiviranim.

## 2a. Privatna soba (`/soba/kreiraj` i `/soba/[kod]`)

- Konfiguracija: najviše 8 igrača, tajmer poteza (15s, 30s, 60s ili Bez tajmera), bodovi za eliminacije te vrste riječi. Imenice su uvijek uključene i prikazane označenim, onemogućenim checkboxom s objašnjenjem. Svih devet ostalih vrsta ostaje odmah vidljivo, opcionalno i zadano uključeno; odabir nije skriven u harmoniku.
- Uz izraz „skup sigurnih riječi” prikazuje se pojašnjenje na klik ili dodir: „Zbirka riječi koja uvijek ima nastavak te njihov nastavak isto ima nastavak.” Uz svaki korisniku vidljiv izraz „mrtva slova” prikazuje se pojašnjenje: „Riječi koje nemaju nastavka. Sustav automatski izbacuje sljedećeg igrača u slučaju takvih riječi.”
- Generira se kod sobe i pozivni link. Gosti i registrirani mogu ući kao gosti ili igrači.
- U čekaonici vlasnik može **Izbaci** ostale igrače; izbačeni više ne mogu ući na isti link dok soba postoji.
- Soba živi u memoriji poslužitelja bez spremanja u bazu. Nakon „Započni igru” slijedi isto numeričko odbrojavanje kao u javnoj čekaonici (6 s u stagingu/produkciji), zatim partija; po završetku soba ostaje aktivna 5 minuta za novu partiju s istim postavkama.
- Iznad pravila sobe prikazuje se njezina kumulativna ljestvica: poredana je po osvojenim bodovima, zatim po pobjedama, a vodeći igrač dobiva krunu. Ti rezultati ne mijenjaju globalne ljestvice ni agregate igrača.
- Na sjedalima se igračima prikazuje **viši rang** (između 4p i 1v1 ranga).

## 3. Stol (`/partija/:id`) — srce igre

Raspored (portret):

- **Vrh:** sjedala u mreži (protivnici) — krug, ime, značka ranga; eliminirani su posivljeni (grayscale avatara, mirna podloga bez crvene kartice) uz kratku oznaku „Ispao” na sjedalu. Detaljan razlog ispadanja ostaje u sažetku zone igre. Vlastito sjedalo, uključujući avatar, ime i status ispod njega, jedna je klikabilna cjelina koja otvara izbornik brzih poruka; protivnička sjedala nisu interaktivna.
- **Stabilan lokalni red:** sjedala se prikazuju u kanonskom kružnom redoslijedu partije, zakrenutom tako da lokalni igrač uvijek bude prvi. Red se računa iz sjedala i lokalnog ID-a, nikada iz igrača na potezu. Dok identitet ili sjedala nisu stigli, mjesta se ne prikazuju; nakon spremnog prikaza promjene poteza, timeri i eliminacije ne mijenjaju red ni položaj kartica. Eliminirani ostaju na svojem mjestu.
- **Čitanje riječi:** ako je uključeno, preglednik izgovara početnu riječ, svaku novu prihvaćenu riječ te sistemsku riječ na početku nove runde. Ne čita poruke sučelja ni ponovljena stanja; isključivanje ili napuštanje partije prekida govor. Dostupnost i glas ovise o pregledniku i instaliranim glasovima uređaja.
- **Aktivni igrač:** cijelo sjedalo (avatar, ime i status) dobiva debeli zeleni zaobljeni okvir, ime je zeleno. U aktivnoj fazi (`aktivna`, dok gameplay nije završen) lokalno aktivno sjedalo na desktopu nosi label **„TI SI NA REDU”**; tuđe ljudsko aktivno sjedalo zadržava **„Na redu!”**; aktivno bot sjedalo piše **„Bot razmišlja…”**. Sva sjedala rezerviraju isti prostor za label kako se raspored ne bi pomicao; dulji natpis smije se prelomiti. Na kompaktnom mobilnom stolu tuđa sjedala nemaju „Na redu!”; lokalno aktivno sjedalo prikazuje **„TI SI NA REDU”**, a aktivni bot **„Bot razmišlja…”**. Sva zauzeta mobilna sjedala rezerviraju jednu liniju za taj status kako se visina i poravnanje imena ne bi mijenjali kad se labela pojavi ili nestane. Natpis ostaje u jednom retku i smanjuje se da stane u usko sjedalo. Tutorial spotlight ponovno mjeri sjedalo ako se visina ipak promijeni. Mobilni overlay unosa u zaglavlju također piše **„TI SI NA REDU”**. Čitač i dalje najavljuje „Na tebi je red.” Oko avatara ide **zeleni prsten koji se prazni** sinkrono sa stvarnim trajanjem poteza (15, 30 ili 60 sekundi u privatnoj sobi; SVG stroke, rok `istekPotezaIso`, serverov clock anchor `serverVrijemeIso`), s brojem preostalih sekundi u sredini. Kad je lokalni igrač na redu, prsten na njegovom avataru je deblji i kontrastniji. Prsten napravi jedan jači vizualni puls kada igrač dobije red, uključujući prvi potez partije. Zadnjih 5 s prsten pulsira, a zadnje 3 s avatar se vrlo blago pomiče lijevo-desno. Na kompaktnom mobilnom stolu bot i dalje nema brojčani timer, samo statički prsten. Tijekom sustavskog odabira riječi nema aktivnog okvira ni labela. **Slojevi oko avatara, redom od avatara prema van: avatar → timer prsten → rang-border prsten.** Timer prsten mora biti vizualno ispred (iznad) rang-bordera, ne iza njega — mora se vidjeti neovisno o rangu igrača. Ovi natpisi i pojačani timer vrijede samo u aktivnoj fazi; 5-sekundni sažetak i završni ekran ostaju nepromijenjeni.
- **First-time hint:** samo u prvoj javnoj Brzoj igri (`kontekst === 'javna'` i `odigraneJavne === 0` nakon uspješnog dohvata profila) prikazuje se miran red: **„Zadnja 2 slova su {XX}. Upiši riječ koja počinje na {XX}.”** Tutorial, trening, privatna soba i izazov hint ne dobivaju. Ako profil nije spreman i potpun nakon osvježenja za tu partiju, ili `odigraneJavne` nije eksplicitna 0, hint se ne prikazuje. Kasniji sažetak naslovnice sam po sebi ne otvara hint. Nema gumba za zatvaranje: hint nestaje nakon prve prihvaćene lokalne riječi ili nakon kraja prvog vlastitog poteza bez prihvaćene riječi. Odbijena riječ hint ne gasi.
- **Glavna zona igre:** kompaktna zona traženih slova, unosa i statusnih poruka nalazi se ispod zone sjedala. Na desktopu (`min-width: 1000px`) red sjedala ostaje sticky na vrhu tijekom skrola; na mobitelu se sjedala skrolaju zajedno s ostatkom stranice i ne prekrivaju zonu igre ni povijest. Promjene poteza, eliminacija, obračun XP-a, promatranje i spremanje rezultata ne mijenjaju redoslijed avatara ni visinu njihovih sjedala na istom zaslonu. Na mobitelu Dvoboj je jedan redak, Troboj i Četveroboj koriste mrežu 2 stupca, a privatna soba s osam igrača stabilnih **2 × 4** bez vodoravnog pomicanja. Detaljni rezultati mogu imati zaseban raspored.
- **Obavijesti tijekom partije:** nagrada za riječ, XP i dodavanje riječi u kolekciju prikazuju se zajedno u jednoj privremenoj obavijesti. Otključano dostignuće više nema zaseban toast tijekom partije; popis ostaje na završnom ekranu. Na desktopu toast nagrade stoji na vrhu; na mobitelu su retci riječi ugašeni (C07), a eliminacija i pobjeda ostaju na vrhu. Donja 2 px crta odbrojava jednako kao stvarni rok obavijesti i nakon povratka iz pauze nastavlja s preostalim vremenom. Jednokratni klijentski mikro-toastovi (prvi potez, tri riječi zaredom, prva eliminacija, prva pobjeda, pet javnih partija, drugi dan zaredom) idu zasebnim kanalom, pamte se samo u `localStorage` i čekaju dok su vidljivi first-time hint, toast nagrade, mobilni fokus, greška poteza ili 5-sekundni klijentski signal `dostignuce:otkljucano`. Tutorial ih ne prikazuje. Katalog: [inventar-obavijesti.md](inventar-obavijesti.md).
- **Otvaranje runde:** nakon eliminacije i Kaladont-efekta ispod avatara prikazuje se jedno kompaktno objašnjenje uzroka i boda te „Nova runda za: 5…1”. Nema cjelozaslonskog ekrana. Po serverskom roku dodjeljuje se nova riječ i počinje timer poteza. Prva riječ ne dobiva dodatnu petsekundnu pauzu. Nakon završetka avatari ostaju vidljivi uz posljednju eliminaciju, pobjednika i osamsekundno odbrojavanje do detaljnih rezultata; ako baza još sprema, prikazuje se kratka poruka bez pomicanja avatara.
- **Razlog ispadanja:** na sjedalu stoji kratka oznaka „Ispao” (isti font size kao „Na redu!”: 18 px desktop / 16 px mobitel), sekundarne boje; avatar je posivljen. Detaljan razlog („Kaladont”, istek vremena, nema nastavka, sve iskorišteno, izgubljena veza, Ne znam) ostaje u sažetku zone igre. Pobjednik ima oznaku „Pobjednik”. Na uskom sjedalu label smije se prelomiti, bez elipse. Imena svih igrača su centrirana, 20 px na desktopu i 18 px na mobitelu; rang i LVL su 18/16 px. Oznaka „TI” stoji odmah uz lokalno ime. Sjedala imaju automatsku visinu, a razmak iznad avatara je 36 px. Trenutna riječ stoji sama u tamnoj zaobljenoj kartici, s fiksnim svijetlim tekstom i žutim podcrtanim nastavkom iz autoritativnog `trazenaSlova` te `letter-spacing: 0.12em`. Ako riječ ne završava na serverom poslanim slovima, ništa se ne ističe. Na desktopu je 27 px; na mobitelu je 25 px i s većim okomitim razmakom centrirana između prostora sjedala i unosa. Autor i zasebna uputa „Nastavi riječ na” ne prikazuju se. Font se smanjuje samo kad riječ ne stane.
- **Niz bez greške:** u zoni igre centriran je (ikone vatre + broj), neposredno iznad unosa na desktopu; broj stoji točno ispod vatri. Broj vatri prati razine dostignuća „Jezik u plamenu” (pragovi 3, 5, 7, 10, 15): svaka dosegnuta razina dodaje jednu vatru, uz najmanje jednu ikonu. Pri streaku 0 vatra ima sivi overlay. Na desktopu, pri povećanju niza, broj klizi ulazom a vatre kratko zumiraju; na mobitelu nema tih animacija. Mobilni kontekst iznad tipkovnice sadrži „Trenutna riječ:” lijevo i isti prikaz niza (vatre + broj u retku) desno, s tekstom od 16 px i riječju od 18 px. Dugački sadržaj smije se prelomiti kako ne bi prekrio drugu vrijednost; autor, timer i „Na redu si” ne ponavljaju se u toj zoni.
- **Soft feedback na mrtva slova:** samo u prve 3 javne partije (`kontekst === 'javna'` i `odigraneJavne` 0, 1 ili 2 nakon potpunog osvježenja profila za tu partiju), kad lokalni igrač ispadne zbog mrtvih slova, uz postojeći osobni razlog prikazuje se miran tekst: **„Ova riječ nema nastavak u rječniku.”** (ili **„Nema dostupnog nastavka u rječniku.”** ako nema uzročne riječi), **„U redu je — to se dogodi i nije tvoja greška.”** i **„Ako misliš da nastavak ipak postoji, prijavi riječ.”** Gumb **Prijavi riječ** odmah otvara postojeći panel prijave. Tutorial, trening, privatna soba, izazov, 4. i kasnija javna partija te završni ekran taj blok nemaju. Završni panel **Prijavi riječ** ostaje nepromijenjen.
- **Promatranje:** eliminirani igrač vidi „Promatraš igru.” i gumb „Izađi”, uključujući prijelaz nove runde i čekanje rezultata. Objašnjenje ispod navodi da može slobodno izaći; „Sve je spremljeno” prikazuje se tek kad server potvrdi spremanje, a trening ne obećava zapis rezultata. Sažetak mrtvih slova prikazuje trenutnu riječ i „Nema nastavka na XY” (u Dokaži nastavak to pokriva i „kaladont” jer pada kao mrtva slova). Sažetak Kaladonta ovisi o pravilniku: u **KA-zna** ime igrača koji je omogućio Kaladont; u **Klasičnom** da žrtva ispada jer je prethodni rekao „kaladont”.
- **Kontrast rezultata:** XP, nova razina, maksimalna razina, DNK i ostali završni podaci koriste semantičke boje teksta za odabranu temu, ne dekorativnu zelenu na zelenoj pozadini. Običan tekst mora imati kontrast najmanje 4,5:1, a veliki tekst najmanje 3:1.
- **Boja DNK:** ispunjeno područje, obrub i točke DNK grafa koriste `--boja-akcent-tekst`; područje zadržava prozirnu ispunu kako bi mreža ostala vidljiva.
- **Zanimljivosti u čekaonici:** oba javna načina igre prikazuju 23 kratka teksta o hrvatskom jeziku prilagođena djeci. Prvi tekst bira se nasumično pri ulasku; strelice, tipkovnica i povlačenje mijenjaju karticu. Nema automatskog listanja, a visina prostora ostaje stabilna.
- **Dno (zona na potezu):** polje za upis (hrvatska tipkovnica, najviše 31 znak) i gumb pošalji. Desktop koristi široku Enter-ikonu, a mobitel kompaktnu mobilnu varijantu veću od gumba X; oba niza vatre koriste iste pragove 3, 6, 9 i 12. Na desktopu je zona poteza dodatno pomaknuta 32 px prema dolje. X je 48 px i njegov vidljivi centar stoji točno između desnog ruba inputa i lijevog ruba vidljivog Entera; input i vidljivi Enter imaju 56 px visine te svi elementi dijele istu vodoravnu os. Enter asset se zato vizualno skalira preko unutarnjih prozirnih rubova. Na mobitelu su X i Enter u zajedničkom spremniku poravnatom desno, s manjim razmakom među njima nego između spremnika i inputa. Kad drugi čovjek ima aktivan potez, jedini sadržaj u unosu na desktopu je „Čekaš red”, a na mobitelu „Čekaš svoj red”, s tri točke koje se redom pojavljuju i nestaju; kad je na potezu bot, isti prostor piše **„Bot razmišlja…”** bez dodatnih točkica. X i Enter nisu prikazani i tipkovnica je zatvorena. Kad lokalni igrač dođe na red, aplikacija ponovno postavlja DOM fokus i pokušava otvoriti tipkovnicu; DOM fokus nije dokaz otvorene softverske tipkovnice jer konačna odluka ostaje OS-u. Focus i blur događaji razlikuju programski pokušaj od korisničkog zatvaranja, a reconnect flicker čuva draft. Fizičko otvaranje tipkovnice mora proći staging QA na iPhoneu i Androidu. Tijekom početnog „Igra počinje za…”, međurunde s tekstom, stanja bez aktivnog igrača i nakon ispadanja unos nije prikazan, a tipkovnica ostaje zatvorena; nakon ispadanja se u zoni prikazuje centrirano „Ispao si”. Sljedeća razina vatre učitava se mirno u pozadini tek nakon ulaska u igru, a promjena se prikazuje bez vidljivog trzaja s 240 ms crossfade prijelazom (isključen uz `prefers-reduced-motion`). Na širini od 500 px naviše unos i gumb stoje u istom retku (70 % / 30 %); na užim zaslonima gumb je ispod unosa pune širine. Gumb „Ne znam” je sekundaran i prije predaje poteza otvara potvrdu unutar aplikacije.
- **Mobilna tipkovnica:** fokusirana zona poteza prati vidljivi dio zaslona preko `visualViewport`, s umetkom 8 px, i **pokriva cijeli vidljivi viewport** iznad tipkovnice (avatari ostaju u DOM-u, ali se ne vide iza forme; sjedala se ne preslaguju). Unutar pokrova su posljednja riječ, prefiks i akcije, poravnati prema dnu. Prefiks je dio jedinstvene vrijednosti inputa i ne može se obrisati; paste, select-all, backspace, replacement prijedloga i IME obrađuju se prema istoj odluci: promjena unutar prefiksa vraća zadnju valjanu vrijednost, dok se legitimna cijela zamjena tretira kao nastavak. Cijelu riječ prepoznaje spellcheck. Automatska kapitalizacija i zamjena riječi isključene su, ali su tipkovnički prijedlozi dostupni kada ih podržava uređaj. Desktopni i mobilni input koriste `letter-spacing: 0.12em` jednako za prefiks i nastavak. Unos zadržava tekst, fokus i kursor; nastavak se pretvara u mala hrvatska slova bez gubitka dijakritika i bez prekidanja IME unosa. Rezervirani prostor za kratku grešku zadržava položaj inputa, a tekst mobilne obavijesti „Riječ ne postoji” prikazuje se centrirano, bez završne točke.
- **Način igre i mobilne obavijesti:** izazov prikazuje oznaku „Izazov:” pa zadane uvjete; bez njih prikazuje „Izazov: bez posebnih uvjeta”. Trening prikazuje centriranu oznaku „Način igre: Trening”. Oznake su prozirne i dijele stalni rezervirani prostor s obavijestima. Mobilna obavijest greške je sticky, full-width izvan parentovog scroll-ograničenja, s ravnim donjim rubovima i progress-crtom od ruba do ruba; smije prekriti oznaku načina igre, ali ograničena visina i rezervirani slot čuvaju sjedala avatara. Countdown trči i uz `prefers-reduced-motion`.
- **Širina oblačića:** oblačić prati širinu teksta, a najviše koristi cijelu unutarnju širinu sjedala. Font se smanjuje tek kad stvarna širina riječi premaši raspoloživi prostor, do 12 px; potom se riječ može prelomiti u dva retka. Nema elipse ni uklanjanja slova. Prostor za dva retka unaprijed je rezerviran iznad avatara.
- **Zadnja riječ i izbornik brzih poruka:** zadnja prihvaćena riječ igrača prikazuje se kao jedan stabilan word bubble neposredno iznad avatara autora, s većim tekstom i narančasto istaknuta zadnja dva grafema. Bubble nestaje ili se premješta kada server prihvati novu riječ; riječ sustava ostaje samo u glavnoj zoni igre. Eliminacija autora ne skriva njegov bubble: uzročni potez ostaje čitljiv tijekom prijelaza i čekanja rezultata. Duga riječ dobiva manji font na mobitelu kako bi layout ostao stabilan. Klik, Enter ili Space na **vlastitom sjedalu** otvara mali animirani izbornik s četiri predefinirane poruke (tekst + emoji, ne slobodan upis — izbjegava moderaciju): 👋 „Bok!", 😅 „Nemoj zamjerit", 👏 „Bravo!", 😎 „Hvala". Reakcija se prikazuje ispod imena igrača, može biti vidljiva istodobno s word bubbleom i zatim nestane (1 po 2 s); rate limit je 1 poruka / 2 s.
- **Povijest poteza:** u prvoj izvedbi dostupna je nakon završetka partije, kako se tijekom brzog tijeka poteza ne bi prekidalo praćenje stola. Bočna ploha tijekom aktivne partije ostaje planirana nadogradnja.

| ---------------- | ------------------------------------------------------------------------------------------------------------------- |
| Odbijena riječ   | Polje se pri svakom odbijanju zatrese i dobije crveni rub i podlogu. Desktop iznad unosa piše „**riječ** ne postoji u našem rječniku” ili „**riječ** je već bila.”, a gumb za slanje pocrveni i pokaže „Odbijeno”, „Riječ ne postoji” ili „Riječ već bila”. Mobitel prikazuje sticky obavijest 4 s („Riječ ne postoji”, „Riječ je već bila.” i ostali jezični razlozi) uz isto crvenilo i potres unosa. Vrijeme i dalje teče. |
| Prihvaćena riječ | Riječ „odleti" na sredinu stola; red prelazi dalje                                                                  |
| Eliminacija      | Preko stola kratka kartica: „Ana je ispala — nema riječi na 'onj'!" + tko dobiva bod                                |
| Nova runda       | „Boris otvara novu rundu" + prsten na Borisu                                                                        |
| Ja eliminiran    | Kartica s razlogom; prelazim u promatranje                                                                          |
| Promatram        | Traka „Promatraš partiju"; poruke i povijest i dalje rade                                                          |

Odabir „Ne znam” otvara kratku potvrdu s naslovom „Predati potez?” i bez dodatnog objašnjavajućeg odlomka. Akcije su „Da” kao crveni destruktivni gumb i „Ne” kao prozirni gumb sa zelenim tekstom i obrubom.

## 4. Kraj partije (`/partija/:id/kraj`)

- Redoslijed 1.– 4. s bodovima razloženim na plasman + eliminacije + bonus (npr. „3 + 2 + 1 = 6").
- Za mene: „Novi prosjek: 2,8 → **Lektor**" (registrirani). Gost na javnoj partiji vidi poruku „Ova statistika je spremljena lokalno u ovom pregledniku. Registriraj se da je zadržiš zauvijek!" tek od **4.** završene javne partije. Tutorial, trening i privatna soba taj poziv ne prikazuju. Za 0–3 javne partije gost CTA na završnom ekranu je skriven.
- Iznad plasmana je osobni XP obračun: `LVL`, dodijeljeni XP, grupirane stavke, streak bonus i traka do sljedeće razine. Sve stavke prikazuju se odmah, bez animacije. Eliminirani promatrač dobiva samo svoj obračun i može napustiti partiju dok se trajni upis dovršava pri kraju.
- Ocjena igre (1–5) u javnoj partiji računa se iz učinka te partije (riječi, bodovi, eliminacije, XP); pobjeda ili jak učinak daje 5. Privatne sobe i trening nemaju ocjenu.
- Tijekom partije nema plutajuće najave upravo otključanog dostignuća. Poslužitelj i dalje šalje `dostignuce:otkljucano`, a klijent taj signal 5 s koristi samo kao blokadu efemernih toastova. Nova dostignuća prikazuju se na završnom ekranu. Privatne sobe daju XP za riječi, eliminacije i kaladont i mogu dodijeliti dostignuća koja su dopuštena u privatnom modu; ne ulaze u ljestvice Brze igre.
- Završni redoslijed je: **Završni poredak**, osobna ocjena igre, XP obračun, partijske pohvale (ako postoje), nova dostignuća, forma/niz pobjeda, Kaladont DNK, napredak titule Piskaralo (samo javna partija dok je odigrano manje od 10), kolekcija riječi (modal s 0–2 oznake duljine/rijetkosti uz odigrani oblik), akcije (Igraj opet / povratak / Podijeli rezultat), gost CTA, zatim **Prijavi riječ** i na dnu **Prijavi igrača**.
- Desetsekundni sažetak prije završnog poretka prikazuje se samo prvi put. Ako igrač nakon prikazanih rezultata ode na drugu stranicu i vrati se browser poviješću, ista partija odmah prikazuje završni poredak bez ponovnog odbrojavanja i zvuka završetka.
- Prijava riječi je zatvoreni accordion; nakon otvaranja prikazuju se odigrane riječi i gumb „Prijavi riječ”.
- Tipke: **Igraj opet** (u red), **Povratak**, **Podijeli rezultat**, a gostu od 4. javne partije i registracija za trajno čuvanje statistike.
- **Podijeli rezultat** stoji uz završne akcije Brze igre, privatne sobe i Treninga. Tutorial nema taj gumb. Tekst je bezrodan (`Kaladont — pobjeda`, broj vlastitih riječi, `Izazovi me!`, `https://kaladont.hr`). Privatna soba ne dijeli kod sobe. Ako popis poteza još nije učitan nakon refresha, gumb je kratko onemogućen; ako `igracId` i dalje nedostaje, broj riječi se izostavlja. Povratna informacija (`Kopirano!` / `Podijeljeno!` / `Nije uspjelo`) ostaje na gumbu oko 2 s, bez toasta.
- **Kraj treninga** (kontekst `trening`): naslov „Kraj treninga”, obavijest da trening nije natjecateljska partija (bez bodova, ranga, forme, DNK-a). Registrirani vide XP obračun (riječi + pobjeda protiv botova po matrici težina×format) i nova dostignuća (Zagrijan / Utrenirani). Poredak ima oznaku Pobjeda/Poraz bez bodova; nema ocjene igre ni forme. Tipke: **Igraj novi trening** (`/zagrijavanje`), **Povratak na odabir igre** i **Podijeli rezultat**.

## 5. Prijava riječi (`/partija/:id/povijest`)

- Prikaz odigranih riječi iz završene javne ili privatne partije.
- Uz svaku riječ gumb **„Prijavi riječ"**; prijava se šalje bez dodatnog teksta i može se poslati najviše tri puta po sudioniku i partiji.
- U prvoj izvedbi dostupno trajno nakon završetka partije. Bočna ploha tijekom aktivne partije planirana je za kasniju nadogradnju.

## 6. Registracija / Prijava (`/registracija` i `/prijava`)

- `/registracija` najprije čita javne auth capabilityje s poslužitelja. Kada je novi tok uključen, ekran je centrirani stupac (puna širina na mobitelu, najviše 440 px na desktopu): uvod, puni gumb **Nastavi s Googleom**, razdjelnik **ili e-mailom**, pa email i **Registriraj se**. Na ovom koraku nema kvačice. Dob (16+) i prihvat Uvjeta skupljaju se na zadnjem koraku `/dovrsi-registraciju`, uz lozinku i nadimak nakon potvrde emaila. Google pokrenut s prijave, bez spremljenog prihvata, na istom završnom ekranu traži kvačice. Legacy tok bez zastavice ostaje nadimak-prvo i kvačice drži na tom obrascu.
- `/potvrda-registracije?token=…` samo objašnjava korak. Otvaranje stranice ne mijenja račun; eksplicitni gumb potvrđuje token POST zahtjevom. Email mora koristiti isti preglednik koji je započeo postupak.
- `/potvrdi-email` prikazuje samo poslužiteljski maskirani email, cooldown ponovnog slanja i mogućnost restartanja toka. Podržava i postojeće nepotvrđene legacy račune i Google adrese kojima treba dodatna email potvrda.
- `/prijava` nudi Google gumb samo kada je capability uključen i zadržava postojeću email/lozinka prijavu. Google email konflikt nikad se ne tumači kao automatsko povezivanje računa.
- `/autentikacija/google` je privremeni callback ekran. Handoff je jednokratni HttpOnly cookie bez bearera u URL-u; završava prijavu, vodi na finish, vodi na potvrdu emaila ili prikazuje kontroliranu grešku/konflikt. Povratni put mora biti na lokalnoj allowlisti.
- Završetak email ili Google registracije primjenjuje novu sesiju kroz zajednički auth helper i vraća korisnika na naslovnicu. Avatar se ne bira tijekom registracije, a Google ime i fotografija ne koriste se. Umami tada šalje `registracija-uspjesna` samo ako je račun stvarno kreiran; prijava postojećeg računa taj događaj ne šalje.
- Dok je feature flag isključen, UI zadržava rollback legacy registraciju, ali poslužitelj odbija `POST /api/racuni/registracija` čim je novi email onboarding uključen.

## 7. Profil (`/profil`) — vlastiti i javni

- Stil igre prikazuje se odmah ispod XP-trake u bloku identiteta, na desktopu i mobitelu. Stil je „agresivan” iznad prosjeka 0,8 eliminacije po partiji, „uravnotežen” od 0,2 do uključivo 0,8, a „dobrica” ispod 0,2; bez partija je „neodređen”. Agresivan igrač traži priliku odigrati riječ koja će eliminirati sljedećeg igrača; uravnotežen nekad eliminira druge, ali mu to nije glavni prioritet; dobrica ne voli kad drugi ispadaju zbog njegove riječi. Stil „agresivan” je crven, „uravnotežen” neutralan, a „dobrica” zelen. Klik na podcrtani naziv stila ili gumb s upitnikom otvara objašnjenje iznad naziva; gumb X, klik izvan objašnjenja, pomicanje stranice ili Escape zatvaraju ga. **Prosječna ocjena igre** prikazuje se u statističkoj kartici „Ostalo” za oba načina.
- Zaglavlje profila prikazuje avatar, nadimak, rang, razinu i XP. Dok je igrač Piskaralo (manje od 10 javnih partija), vlastiti profil ispod ranga piše „Sada si Piskaralo, fali ti još N igara da otključaš titulu” s hrvatskom deklinacijom (1 igra, 2–4 igre, 5–10 igara). Javni profil tuđeg igrača tu rečenicu ne prikazuje. Istaknuta dostignuća nisu u zaglavlju; kartice su u tabu Dostignuća.
- Gostu se prikazuju iste dostupne statistike, rekordi, dostignuća i kolekcija kao registriranom igraču; zaseban poziv na registraciju ostaje ispod zaglavlja. Gostu se ne prikazuje registracijski staž i javni profil gosta ne postoji. Na mobitelu istaknuta dostignuća ostaju uz avatar, a ime, XP i stil igre prikazuju se ispod gornjeg reda. Prosječna ocjena dostupna je u „Ostalo” statistike. Vlastiti profil ne ponavlja akcije Postavke i Odjavi se.
- Vlastiti profil prvo otvara karticu **Općenito** (jedan DNK radar, ukupne i po-format brojke), zatim **Statistika** s tabovima **Četveroboj / Troboj / Dvoboj**. Sažetak formata: `Odigrane`, `Pobjede`, `Porazi`. Tab **Aktivnost** / povijest partija samo administratoru.
- Odjeljak „Riječi i streak” zajednički je za javne formate; privatne sobe se ne računaju.
- Registrirani imaju javni profil `/profil/javni/:igracId` (bez emaila). Gosti nemaju javni profil.
- <!-- HINT PR15: jedan DNK (PR10), ne zasebni naslovi po formatu. -->
- Kaladont DNK je **jedan radar**; otključava se nakon 10 javnih ukupno. U „Ostalo” statistike ostaju po formatu.
  - `Otkriveno jako rijetkih riječi` — frekvencija `0`;
  - `Otkriveno srednje rijetkih riječi` — frekvencija `1–9`;
  - `Otkriveno rijetkih riječi` — frekvencija `10–99`;
  - `Upisano dugih riječi (10–11 grafema)`;
  - `Upisano srednje dugih riječi (12–14 grafema)`;
  - `Upisano jako dugih riječi (15+ grafema)`.
- Pragovi u tim nazivima dolaze iz centralne konfiguracije i moraju se prikazati stvarnim vrijednostima ako se kasnije promijene.
- Najduža riječ je ona s najviše grafema; kod izjednačenja ostaje prva. Najrjeđa riječ je zadnja odigrana riječ iz najboljeg dosegnutog frekvencijskog tiera; riječ iz slabijeg tiera ne prepisuje je. Obje se prikazuju kao običan tekst ispod statističkih kartica, a ne kao kartice, kako duge riječi ne bi probile okvir.
- Prikazuje paginiranu povijest partija (prvih 10 partija + gumb "Učitaj još").
- Gosti vide žuto/krem upozorenje s pozivom/CTA gumbom za registraciju kako bi sačuvali statistiku. Registrirani korisnici ovaj okvir ne vide.

## 7a. Postavke (`/postavke`)

- Zvučne kontrole (`AudioKontrola`) dostupne su svim korisnicima.
- Zajednička grupa **Pristupačnost** sadrži prekidače **Font za disleksiju** i **Čitanje naglas**. Prvi primjenjuje OpenDyslexic kroz cijelu aplikaciju, drugi govori samo novu riječ na stolu; obje postavke dostupne su gostima i registriranima te se pamte lokalno u pregledniku, ne na računu.
- Registrirani igrači vide izbor avatara, izmjenu email adrese i lozinke.
- Gosti vide obavijest da su napredne postavke rezervirane za registrirane korisnike uz gumb za registraciju.

## 8. Ljestvice (`/ljestvice?kategorija&metrika&razdoblje`)

Jedna stranica s odabirima u URL-u. Pravila: [bodovanje-i-rangovi.md](../02-pravila-igre/bodovanje-i-rangovi.md). Stara `/ljestvica` preusmjerava ovamo. Zadano: **Brza igra → Dvoboj → Mjesečna → Top 10**.
- Redoslijed: kategorija **Brza igra | Ukupni napredak | Najopasnije riječi**, metrika, filter **Dvoboj | Troboj**, razdoblja **Mjesečna | Svih vremena**. Gosti i registrirani ulaze pod istim pravilima. Ukupni napredak i Najopasnije riječi ostaju globalni.
- <!-- HINT PR15: ulaz 5 dnevno / 10 dulje (PR11). -->
- Osobna kartica: mjesto i vrijednost, ili progress do poretka. Kad je igrač rangiran (gost ili registrirani), kartica ima gumb **Podijeli** s točnim mjestom, metrikom, razdobljem i formatom te poveznicom `https://kaladont.hr/ljestvice`. Zaključano **Svih vremena**: „Ljestvica svih vremena stiže {godina}.”
- Tablica: # · Igrač (avatar) · metrika · Igre; Top 10; vlastiti redak ispod ako je mjesto > 10. Proširivo **Kako funkcioniraju ljestvice?**. CTA registracije rangiranom gostu.
- Naslovnica: dinamički status (najbolje mjesto ili broj Troboja do ulaska) preko `GET /ljestvice/sazetak`.
- Greška učitavanja prikazuje poruku i gumb „Pokušaj ponovno”, nikad „nije odigrano”.
- Na mobitelu tablica u retke s `data-label` oznakama bez vodoravnog pomicanja.
- **Najopasnije riječi**: univerzalna lista riječi s ≥ 3 potvrđene eliminacije iz svih konteksta; Top 10 + **Prikaži sve** do 100; filter aktivnog rječnika; zadnja dva grafema istaknuta. Stari `/rijeci/top` (učestalost) ostaje u API-ju radi kompatibilnosti.
- Nadimak vodi na javni profil samo za registrirane igrače; gost nema link.

## 8a. Izazovi (`/izazovi`)

- Katalog 60 izazova s ukupnim napretkom `X / 60`. Kad je završeno barem jedan izazov, uz napredak stoji gumb **Podijeli** s tekstom `Završeno X/60 izazova na Kaladontu` i poveznicom `https://kaladont.hr/izazovi`.
- Nakon uspješno riješenog izazova završni ekran ima **Podijeli rezultat** (`Riješen izazov: razina · format · varijanta`). Neuspješan ili prekinut pokušaj nema share gumb.

## 9. Admin (`/admin`) — zaštićena uloga

- **Prijave:** tablica s filtrima po statusu; klik otvara povijest partije s označenim spornim potezom; akcije: dodaj riječ / deaktiviraj riječ / dodaj iznimku digrafa / odbij — sve uz obaveznu napomenu.
- **Rječnik:** pretraga riječi, stanje (aktivna/neaktivna), povijest izmjena.
- **Statistika čekanja i botova** (`GET /admin/statistike/cekanje?dani=1|7|30|90`): živo stanje zastavica, fonda botova (slobodni/rezervirani/u partiji/iscrpljenja), brojači bota i treninga od pokretanja; tablica po danu i modu s prosjekom, medijanom i P95 čekanja ljudi te raspodjelom partija po broju botova (0/1/2/3); pobjede ljudi po sastavu stola; načini ispadanja botova. Tablice koriste `tablica-mobilni-retci` s hrvatskim `data-label`. Javni profil bota administratoru vraća `jeBot: true`; običan korisnik tu oznaku ne dobiva.

## 10. Statične stranice

- `/pravila-kaladonta` i `/pravila-kaladonta/{tema}` — hub i teme; BreadcrumbList i FAQPage JSON-LD. Stari `?tema=`, `/pravila`, `/pomoc` → 308. Indeksabilni: `/`, `/pravila-kaladonta`, `/novosti`. `/o-igri` i teme pravila: `noindex, follow`. Sitemap: `/`, `/pravila-kaladonta`, `/novosti`.
- **O igri** (`/o-igri`) — overview, licence/hrLex, statistika rječnika, CTA foruma; link na **Novosti**. Nije SEO target (`noindex`).
- `/privatnost`, `/uvjeti` — pravni minimum.
- `/zahvala` — nakon registracije.
- **`/novosti`** — javni dnevnik izdanja, najnovije prvo; podaci dolaze iz `aplikacije/web/src/lib/izdanja.json`. Svaki zapis ima hrvatski datum kao naslov (`23. 11. 2026.`), kratak naslov izdanja i popis promjena. Sidro zapisa je `#izdanje-YYYY-MM-DD`, uz `-N` za N-ti nastavak istoga dana. Nacrti (`"objavljeno": null`) se ne prikazuju, a stranica ne prikazuje oznake verzija.

## Responzivnost

- **Mobile-first** je jedini dizajnirani layout — sve komponente/ekrani grade se za portret mobilni zaslon.
- Svi širinski prijelazi koriste jedinstveni prag: `max-width: 999px` za mobilni prikaz i `min-width: 1000px` za desktop prikaz.
- **Desktop nije zaseban dizajn.** Cijeli sadržaj se centrira unutar kontejnera `max-width: 1000px; margin: 0 auto` — isti raspored, iste komponente, samo više praznog prostora lijevo/desno na širim ekranima. Ne graditi alternativne desktop-specifične rasporede (npr. sidebar, višestupčani grid) u v1.

### HTML tablice na mobitelu

- Svaka tablica zadržava stvarne elemente `<table>`, `<thead>`, `<tbody>` i zaglavlja `<th scope="col">` odnosno `<th scope="row">` gdje su primjenjiva. Zaglavlje se u presloženom prikazu skriva samo vizualno, ne uklanja iz pristupačnog stabla.
- Tablice s više stupaca na mobilnom prikazu preslažu retke pomoću opt-in klase `tablica-mobilni-retci` iz `app.css`. Primarni podatak retka ostaje vidljiv na vrhu. Svaka ostala vrijednosna ćelija (`<td>`) ima hrvatski `data-label` koji opisuje njezin stupac, primjerice `<td data-label="Bodovi">5</td>`; CSS prikazuje oznaku kroz `::before { content: attr(data-label) }`. Kod usporedbe modova oznaka mora navesti i mod ako bi sama mjera bila nejasna.
- Pregledne dvostupčane tablice mogu ostati vodoravne ako cijeli sadržaj stane i pri 320 px, dugim nazivima te povećanom fontu. Popise pojmova i objašnjenja prikazati kao `<dl>`, ne kao tablice. Ne skrivati bitne stupce, ne odrezivati vrijednosti i ne koristiti vodoravno pomicanje tablice ili stranice kao mobilno rješenje.
- Provjeriti 320, 360, 390, 768 i 999 px te desktop od 1000 px; obje teme, dugačke vrijednosti, povećan/disleksijski font, tipkovnicu i čitač zaslona. Uz širinu stranice provjeriti i širinu svake tablice ili omotača jer `overflow-x: clip` na stranici može prikriti odsječen sadržaj.
