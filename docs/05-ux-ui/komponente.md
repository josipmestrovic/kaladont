# Komponente (Figma dizajn-sustav brief)

Ovaj dokument je ulazni brief za Figma agenta u fazi Brandinga i Wireframea — inventar svega što treba postojati kao komponenta prije sastavljanja ekrana iz [ekrani.md](ekrani.md). Vizualni jezik: [vizualni-identitet.md](vizualni-identitet.md).

## Stilovi (postaviti prije komponenti)

- **Boje:** svih 7 uloga iz palete u vizualni-identitet.md kao Figma color styles.
- **Tipografija:** H1/H2/H3, tijelo (regular/bold), sitni tekst, „riječ na stolu" (poseban veliki stil) — kao Figma text styles.
- **Razmaci:** skala 4/8/12/16/24/32/48 px.
- **Zaobljenost:** kartice/paneli 16px, gumbi (pill) 999px, avatari krug.
- **Sjene:** jedna razina suptilne sjene za kartice/modale (nema teških dropshadowa — retro ravni stil).

## Atomi

| Komponenta | Varijante | Stanja |
|---|---|---|
| Gumb | primary (mint), secondary (obrub), danger (crvena) | default, hover, disabled, loading |
| Input tekst | jednoredni | default, focus, error (crveni obrub, blaga podloga, podrhtavanje + poruka ispod) |
| Avatar | prikazuje spremljeni sastavljeni izgled (`avatarConfig`); gost bez vlastite konfiguracije prikazuje oznaku GOST umjesto statičnog avatara, a gost s konfiguracijom zadržava oznaku GOST i nema rang-border | s borderom (10 varijanti po rangu), bez bordera |
| RangBadge | 10 rangova + „Piskaralo" | — |
| WordChip | riječ + istaknuta zadnja dva grafema (žuta krema) | — |
| Ikona | sat, pošalji, ne-znam, izlaz, prijavi, zatvori, postavke, provjeri | 24px, jedna boja (nasljeđuje tekst boju) |

## Molekule

| Komponenta | Opis |
|---|---|
| IzbornikBrzihPoruka | Mali animirani izbornik sidren uz vlastito sjedalo; 4 okomite varijante: 👋 Bok!, 😅 Nemoj zamjerit, 👏 Bravo!, 😎 Hvala; odabrana reakcija prikazuje se ispod imena |
| WordBubble | Jedan bubble za zadnju prihvaćenu igračku riječ, sidren neposredno iznad avatara autora; veći tekst, narančasto istaknuta zadnja dva grafema, stabilan prikaz i manji font za duge riječi |
| CountdownRing | SVG prsten oko avatara, prazni se 30s, prikazuje preostale sekunde u kontrastnoj sredini, prati zelenu shemu aktivnog sjedala, jače se oglasi pri dolasku reda i pulsira zadnjih 5 s; kad je lokalni igrač na redu u aktivnoj fazi, prsten na njegovom avataru je deblji |
| SjedaloKartica | avatar + rang bedž + ime + status; aktivno sjedalo ima debeli zeleni okvir; u aktivnoj fazi lokalno sjedalo na desktopu piše „TI SI NA REDU”, tuđe ljudsko „Na redu!”, a bot „Bot razmišlja…”; reakcija je sidrena neposredno iznad avatara s visokim slojem, vlastito sjedalo jedna je klikabilna cjelina, a primljena reakcija nakratko podigne avatar |
| GlobalneObavijesti | plutajući stupac s VezaObavijest, UspjehObavijest i CitanjeNaglasObavijest; poruke ostaju zasebne, jedna ispod druge, VezaObavijest se zatvara križićem, klikom izvan nje ili odabirom „Prijavi se”, a govorna obavijest prikazuje procjenu platforme, dostupnost hrvatskog glasa, poveznicu na pomoć i akciju „Razumijem” |
| Toast/Alert | uspjeh (`pokaziUspjeh`, zadano 3 s), toast nagrade riječi (3 s) / celebracije (5 s), efemerni mikro-toast (4 s), mobilna greška poteza (4 s); prioritet K > N > I, batch uzastopnih XP, swipe i križić; katalog u [inventar-obavijesti.md](inventar-obavijesti.md) |
| Modal/Dijalog | naslov + tijelo + 2 akcije (potvrdi/odustani) — koristi se za potvrdu izlaska i prijavu greške |
| PopupBrzaIgra | dva jednaka gumba Dvoboj / Troboj, live online brojač, bez predodabira formata |
| EliminacijaKartica | poruka + tko dobiva bod + gumb Prijavi |
| SoftFeedbackMrtvihSlova | in-game miran tekst i gumb **Prijavi riječ** nakon vlastitog ispadanja na mrtva slova; samo prve 3 javne partije, bez izmjene završnog panela prijave |
| GumbPodijeli | sekundarni gumb za dijeljenje: native share, zatim clipboard, zatim legacy copy. Status `Kopirano!` / `Podijeljeno!` / `Nije uspjelo` ostaje na gumbu oko 2 s. Odustajanje od native sheeta nije greška. Nema toasta. Na profilu natpis je **Podijeli profil**. Na kartici dostignuća i na `/kolekcija` natpis je **Podijeli**; na dostignuću je kompaktan. Pozivnica privatne sobe koristi isti gumb s natpisom **Podijeli pozivnicu**; `?pozovi=1` samo ističe akciju, bez automatskog sharea. |
| OnboardingSljedeciKoraci | Završni blok **Što dalje** nakon 1.–2. stvarne igre: dnevni hook i poziv prijatelja. Najviše dva koraka, bez novih toastova. |
| RazinaKolekcije | sažetak kolekcijske razine i `progressbar` prema sljedećem pragu; na `/kolekcija` i cilj 10.000 — Legenda rječnika. `aria-valuetext` nosi hrvatske deklinacije. |
| DostignuceKartica | kartica dostignuća: zvjezdice, opis, globalna ostvarenost, progressbar pojasa do sljedeće zvjezdice, oznake **Novo** i **Blizu**, gost napomena za dostignuća koja kreću nakon registracije, Share samo kad je razina > 0. |
| CvorIzazova | čvor mape izazova: naziv varijante, kratki uvjet, status i oznaka **Počni ovdje**. |
| MapaIzazova | stepenasta staza po formatu; na širem zaslonu tri stupca. Progress traka formata `n/5`. |
| PregledIzazova | dijalog prije starta: vrijeme poteza, uvjeti, očekivano trajanje, XP, **Započni**. |

## Organizmi

| Komponenta | Opis |
|---|---|
| Header | jedna komponenta: na naslovnici samo desni blok (sandučic + avatar, overlay); ne prikazuje se u čekaonici ni na ruti partije (globalni layout); drugdje „Nazad”, uvjetno „Početna”/„Naprijed” i isti desni profilni blok. Admin (ne na naslovnici) vidi zasebnu navigaciju Nadzor, Analitika, Prijave, Rječnik i Mišljenja korisnika. Gost u izborniku i dalje vidi **Prijavi se** i **Registriraj se**. |
| NaslovnicaNapredak | blok napretka na naslovnici. Gost: 0–3 javne partije bez glavnog registracijskog CTA-a; 4–5 blagi CTA; 6+ jaki CTA. Gost s 0 XP zadržava accordion **Pravila**. |
| NapredakTituleZavrsetak | mali blok na završnom ekranu javne partije, odmah iza Kaladont DNK-a, dok je odigrano manje od 10 javnih partija. Ista rečenica kao na vlastitom profilu. |
| EfemerniToast | jednokratni klijentski mikro-toast; šest poruka, `localStorage`, bez baze. Čeka hint, toast nagrade, 400 ms nakon nagrade, mobilni fokus, grešku i kritičnu vezu. Mrtva blokada `dostignuceVidljivo` je uklonjena. |
| Stol | ovalni vektorski stol + 4 SjedaloKartica u luku + WordChip u sredini + CountdownRing na aktivnom; klijent vlastito sjedalo prikazuje prvo, a sjedalo igrača na potezu neposredno desno od njega |
| RedCekanjaPrikaz | Javna čekaonica Brze igre: 2 mjesta (Dvoboj) ili 3 mjesta (Troboj), copy o botovima, countdown do ulaska bota, online brojač, gumb popune samo kad je igrač sam |
| KarticaIzazovDana | kompaktna kartica Izazova dana na naslovnici i slot na `/izazovi`: naziv, uvjet, status, CTA **Igraj**. Registrirani vidi `+200 XP`; gost vidi napomenu da registrirani račun čuva XP i dostignuća. |
| NaslovnicaVodic | donji vodič naslovnice: pravila, načini igranja, ljestvice, misije, kolekcija, dostignuća, istaknute objave i FAQ. |
| PovijestLista | redak po potezu: runda, igrač, riječ/razlog, trajanje, gumb Prijavi |
| AvatarEditor | jedini editor avatara, na `/profil/avatar`. Lijevo lijepljiv stupac: avatar, osam nativnih biračâ boja i akcije (Nasumični avatar, Odustani, Spremi). Desno kategorije dijelova s brojačem i mrežica izbora u kojoj svaka kartica prikazuje cijeli avatar s tim dijelom; kartice nemaju vidljiv tekst, naziv ide u `aria-label` i tooltip. Neobavezne kategorije imaju karticu „Bez dodatka”, a Naušnice nestaju dok su uši „Odvojene”. Uz `?registracija=1` nosi naslov „Stvori avatar” i gumb „Završi registraciju”. |

## Asseti (van standardnih Figma shapeova)

- Vektorski stol (pozadina) — ovalni oblik + tekstura.
- Logotip + motiv tube paste.
- 8 avatar dizajna (apstraktni oblici/simboli, dosljedna paleta).
- 10 border dizajna (prsten/okvir oko avatara, eskalacija Prvopisac→Kaladont, zadnji s motivom tube).

## Redoslijed sastavljanja u Figmi

1. Stilovi (boje, tipografija, razmaci).
2. Atomi.
3. Molekule.
4. Organizmi.
5. Screens (vidi ekrani.md za redoslijed po prioritetu).
