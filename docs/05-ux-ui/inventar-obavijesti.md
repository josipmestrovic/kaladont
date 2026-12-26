# Inventar igračkih obavijesti (#264)

Potpuni katalog popupova, toastova, modala, bannera i srodnih igračkih obavijesti na `main` SHA `f302b607420572e02bfbfb848f17871ffb3f5a51` (2026-12-26). Ovo je analiza, ne nalog za izmjenu ponašanja. Podloga za [#349](https://github.com/josipmestrovic/kaladont/issues/349).

Početni inventar u #264 vezao se na `5aae989` i više nije aktualan: [#311](https://github.com/josipmestrovic/kaladont/pull/311) je uklonio toastove sandučića, novih misija i dostignuća; [#361](https://github.com/josipmestrovic/kaladont/pull/361) je dodao šest efemernih mikro-toastova i inline napredak titule Piskaralo.

## Stanje nakon #349

Ovaj odjeljak opisuje implementirano ponašanje. Katalog ispod ostaje povijesni inventar; gdje se razlikuje, vrijedi ovaj odjeljak.

- Prioritet **K > N > I**. `.status-obavijesti` ima **z-index 1300** (iznad tosta nagrade 1050, efemernog 1040 i mobilnog fokusa 1100; ispod dijaloga 2000). Dok je kritična veza/sesija/druga kartica aktivna, nagrade i info čekaju, a timer im se pauzira.
- Uzastopni vlastiti prihvati dok je toast nagrade vidljiv **batchaju** se: tri obična XP tosta postaju `+30 XP`; kolekcija broji riječi. Kaladont, eliminacija i pobjeda ostaju istaknuti i ne ulaze u goli XP sažetak.
- Toast samo riječi traje **3 s**; kaladont/eliminacija/pobjeda **5 s**. Kad lokalni igrač ponovno dođe na red, preostali toast riječi skrati se na 1,5 s.
- **Mrtva blokada `dostignuceVidljivo` je uklonjena.** `dostignuce:otkljucano` više ne odgađa efemerne toastove. Najava dostignuća tijekom partije i dalje se ne prikazuje.
- Nakon nestanka tosta nagrade slijedi **400 ms pauza** prije prvog efemernog tosta.
- Toastovi imaju križić i **swipe-to-dismiss**. `pointerdown` na kartici zove `preventDefault` da mobilni unos zadrži fokus i tipkovnica ostane otvorena.
- `/obavijesti` ima filtere **Sve / Nagrade / Sistem / Igra** (`?vrsta=`) i gumb **Označi sve pročitano**. Sam ulazak i dalje ne briše oznake (#183).

## Top 5 izvora šuma (inventar prije #349)

1. **Više neovisnih kanala bez zajedničkog prioriteta.** Globalni stupac (`z-index: 20`), toast nagrade (`1050`), efemerni toast (`1040`), mobilna greška, inline greška i `pokaziUspjeh` žive odvojeno. Kritična veza može ostati ispod nagrade ili mikro-toasta.
2. **In-game nagrade i Wave 1 mikro-toastovi stižu u istom potezu.** Jedan prihvat može dati kolekciju + XP (ili kategoriju), zatim nakon isteka nagrade još `Bravo za prvi odigrani potez!`. Runtime: trening, riječi `ikad` i `ošap`.
3. **C07 na mobitelu gasi samo retke riječi.** Eliminacija i pobjeda ostaju na vrhu (`toast-nagrade-poteza--vrh`) i dijele prostor s mobilnim unosom (`z-index: 1100`).
4. **Mrtvi signal dostignuća i dalje utječe na UX.** `dostignuce:otkljucano` puni `novaDostignucaTijekomPartije` na 5 s i blokira efemerne toastove, ali web nema renderer te najave. `dostignuca:novosti` klijent ne sluša.
5. **Sandučić više nema toast, ali ostaje više ulaza.** Header badge, pager na naslovnici (samo registrirani), `/obavijesti` bez filtera i završni sažetak. Dokumentacija je još opisivala uklonjeni toast.

## Metoda

- Statički pregled `aplikacije/web`, `aplikacije/posluzitelj` i `paketi/zajednicko` na SHA iznad.
- Runtime: lokalni `pnpm dev` na Cloud VM-u, gost, desktop 1280×800 i mobitel 390×844. Screenshotovi nisu u gitu.
- Status retka: `RUNTIME POTVRĐENO` / `NIJE RUNTIME POTVRĐENO` / `MRTVA PUTANJA`.
- Primarni opseg: automatske i poluautomatske igračke obavijesti. Inline greške obrazaca, tooltipovi, admin i e-mail izdanja su u dodatku.
- Staging build iz #264 nije bio dostupan u ovoj okolini.

## Kanali prikaza

| Kanal | Položaj | Z-index | Trajanje | Napomena |
| --- | --- | --- | --- | --- |
| Globalni stupac `.status-obavijesti` | vrh, sredina | 20 | dok traje stanje / 3–7 s za uspjeh | Veza, uspjeh, čitanje naglas |
| Toast nagrade | desktop vrh; mobitel dno, eliminacija/pobjeda vrh | 1050 | 5 s od vidljivosti | `pointer-events: none` |
| Efemerni toast (#361) | desktop vrh; mobitel dno | 1040 | 4 s | čeka nagradu, hint, fokus, grešku, `dostignuceVidljivo` |
| Mobilna greška poteza | vrh gameplay hosta | slot iznad stola | 4 s | samo `potvrdenMobilni` |
| Dijalog partije | sredina + zastor | 2000 | dok se ne zatvori | predaja, napuštanje, tutorial |
| Mobilni fokus unosa | cijeli viewport | 1100 | dok traje potez | C07 gasi prolazne efekte |
| Tutorial spotlight | cijeli viewport | 1200 | korak tutoriala | |
| Popup Brze igre | sredina | 160 | dok se ne zatvori | namjerni modal |
| Sandučić | header / naslovnica / `/obavijesti` / završetak | header 10 | trajno | nema toasta nakon #311 |

### Stvarno stacking ponašanje

- Globalni stupac je `position: fixed; z-index: 20`. Efemerni toast je `z-index: 1040`, toast nagrade `1050`. Ako se veza i nagrada/mikro-toast poklope, veza ostaje ispod.
- Runtime: dijalog **Predati potez?** (`2000`) prekriva još vidljiv toast nagrade. To je ispravno za modal, ali pokazuje da kanali nisu koordinirani.
- Runtime: efemerni toast se pojavio tek nakon nestanka tosta nagrade (`z-index` izmjeren 1040). Red čekanja radi, ali igrač vidi dva uzastopna sloja za isti potez.
- Istodobni prikaz čitanja naglas + prekida veze u istom stupcu nije ponovljen u drugom pokušaju: `setOffline` nije uvijek srušio socket. Odvojeni prikazi oba bannera jesu runtime potvrđeni.
- Header (`z-index: 10`) je ispod globalnog stupca.

## Katalog

Legenda prioriteta: **K** kritična, **N** nagrada, **I** info. Preporuka je ulaz za #349, ne odluka o uklanjanju.

### A. Globalni sloj

| ID | Tekst | Izvor | Okidač | Tip | Desktop / mobitel | Prioritet | Status provjere | Preporuka |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| VEZA-01 | **Veza je prekinuta.** Čekamo da se veza s poslužiteljem vrati. | `VezaObavijest.svelte` | `stanjeVeze.stanje === 'prekid'` | banner | isti stupac; mobitel stupac | K | RUNTIME POTVRĐENO | zadržati; podići iznad nagrada |
| VEZA-02 | **Pokušavamo ponovno povezivanje.** Pokušaj N... | isto | `ponovno_spajanje` | banner | isto | K | RUNTIME POTVRĐENO (mobilna naslovnica, prvi pokušaj) | zadržati |
| VEZA-03 | **Sesija je istekla.** Možeš nastaviti kao gost; prijavi se ponovno za svoj račun. CTA **Prijavi se** | isto | istek sesije | banner | isto | K | NIJE RUNTIME POTVRĐENO | zadržati |
| VEZA-04 | **Ova je kartica zatvorena.** Isti identitet otvoren je u drugoj kartici. | isto | `druga_kartica` | banner | isto | K | RUNTIME POTVRĐENO | zadržati |
| VEZA-05 | **Ova je kartica zatvorena.** Prijava je promijenjena u drugoj kartici. Osvježi ovu stranicu prije nastavka. | isto | `AUTH_IDENTITET_PROMIJENJEN` | banner | isto | K | NIJE RUNTIME POTVRĐENO | zadržati |
| VEZA-06 | **Igra više nije dostupna.** Vjerojatno je došlo do ponovnog pokretanja poslužitelja. CTA **Na početnu** | isto | `partijaNedostupna` izvan potvrđenog kraja | banner | ruta partije | K | NIJE RUNTIME POTVRĐENO | zadržati |
| ID-01 | **Identitet je promijenjen u drugoj kartici** + Osvježi ovu karticu | `+layout.svelte` | druga kartica s novim identitetom | full-page | zamjenjuje sadržaj; uspjeh i govor skriveni | K | RUNTIME POTVRĐENO | zadržati |
| USP-01 | dinamički `pokaziUspjeh(tekst, trajanjeMs)`, default 3 s | `UspjehObavijest.svelte` | vidi USP retke | toast | globalni stupac | I/N | NIJE RUNTIME POTVRĐENO | spojiti u isti manager |
| USP-02 | Bravo! Stalno si tu, {dana} dan/dana zaredom! | `aktivnost-dana.ts` | registrirani, nova razina aktivnih dana | toast | 3 s | N | NIJE RUNTIME POTVRĐENO | demote ili sandučić |
| USP-03 | Hvala! Tvoja prijava nam pomaže poboljšati rječnik. | `PanelPrijavaRijeci.svelte`, partija | uspješna prijava, 7 s | toast | može pasti usred partije | I | NIJE RUNTIME POTVRĐENO | suppress in-game ili inline |
| USP-04 | Igrač je prijavljen. | partija, arhiva, `PanelPrijavaIgraca` | uspješna prijava igrača | toast | 3 s | I | NIJE RUNTIME POTVRĐENO | zadržati inline/toast izvan igre |
| GLAS-01 | **Čitanje naglas odigranih riječi unutar igre** + uvod; bez hrvatskog glasa: **Hrvatski glas nije pronađen…**; bez sinteze: **Ovaj preglednik ne podržava čitanje naglas.** CTA **Razumijem** | `CitanjeNaglasObavijest.svelte` | `glasUkljucen` i nema lokalne potvrde | banner | globalni stupac | I | RUNTIME POTVRĐENO | zadržati; ne miješati s nagradama |
| SOBA-01 | **Još si u privatnoj sobi** + Ostani / Izađi iz privatne sobe | `DijalogZauzeteSobe.svelte` | akcija dok je igrač u sobi | modal | native `<dialog>` | K | NIJE RUNTIME POTVRĐENO | zadržati |

### B. Sandučić (nakon #311)

| ID | Tekst | Izvor | Okidač | Tip | Primatelj | Status provjere | Preporuka |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SND-00 | Toast „Imaš N novih obavijesti” + Pročitaj | uklonjeno u #311 | — | toast | — | MRTVA PUTANJA | ne vraćati bez odluke |
| SND-01 | zvono + badge broja / `9+` | `SanducicIkona.svelte` | `brojNeprocitanih > 0` | badge | gost i registrirani; nema headera na `/red` i `/partija/*` | RUNTIME POTVRĐENO (zvono na naslovnici) | zadržati |
| SND-02 | pager nepročitanih; prazno: **Nema novih obavijesti** | `NaslovnicaObavijesti.svelte` | registrirani raspored naslovnice | inline pager | registrirani | NIJE RUNTIME POTVRĐENO (gost nema pager) | zadržati |
| SND-03 | `/obavijesti`: **Zasad nema obavijesti.** / feed; **Obriši sve obavijesti**; confirm **Želiš li obrisati sve obavijesti?** | `obavijesti/+page.svelte` | otvaranje rute | stranica | identificirani igrač | RUNTIME POTVRĐENO (prazan gost feed) | filteri i „označi sve” u #349, ne ovdje |
| SND-04 | Imaš {N} novu/nove/novih obavijest(i) + **Otvori** | `tekstZavrsnogSazetka` | završetak partije, `zaNajavu` | inline | igrač s najavom | NIJE RUNTIME POTVRĐENO | zadržati |
| SND-T* | predlošci: dobrodošlica, email, prva igra, feedback, prijave riječi/igrača, LVL, zvjezdica, kolekcija, rang, forma 10, gost sažetak 5, savjet najopasnijih, milestone izazova, test | `paketi/zajednicko/src/sanducic.ts`, `sanducic/okidaci.ts` | serverski okidači | sandučić | prema tipu | NIJE RUNTIME POTVRĐENO | zadržati kao trajni kanal |

`oznaciSavSanducicProcitanim` postoji u storeu i API-ju (`/sanducic/procitano-sve`); UI gumba „Označi sve” nema. Pregled se označava pri izlasku s `doAt`.

### C. Gameplay nagrade

Tekstovi iz `obavijest-nagrade-poteza.ts`. Toast se vidi samo lokalnom igraču nakon autoritativnog prihvata. Dedup u `sessionStorage`.

| ID | Tekst | Uvjet | Mobitel C07 | Status provjere | Preporuka |
| --- | --- | --- | --- | --- | --- |
| NAG-KAL | BRAVO! ODIGRAO SI KALADONT! / +XP | kaladont/kalodont, ne u `dokazi_nastavak` | red riječi ugašen | NIJE RUNTIME POTVRĐENO | zadržati, batch s ostalim retcima |
| NAG-KOL | Riječ ‘{rijec}’ dodana je u tvoju kolekciju! | nova osnovna riječ | ugašen | RUNTIME POTVRĐENO | batch |
| NAG-KAT | Bravo! Odigrana {duga/srednje duga/jako duga} i/ili {rijetka…} riječ! / +XP | kategorija | ugašen | RUNTIME POTVRĐENO (`ošap`, rijetka +15 XP) | batch |
| NAG-POS | Bravo! Posebna riječ donijela ti je +{XP} XP | XP kategorije bez pridjeva | ugašen | NIJE RUNTIME POTVRĐENO | batch |
| NAG-POT | Prihvaćena riječ +{XP} XP | običan potez s XP | ugašen | RUNTIME POTVRĐENO (`ikad` +4 XP) | throttle/batch; najveći šum |
| NAG-EL | Bravo, izazvao si eliminaciju! +{XP} XP | lokalni `bodZa`, XP > 0 | **ostaje**, vrh | NIJE RUNTIME POTVRĐENO | zadržati; prioritet iznad riječi |
| NAG-POB | Pobjeda! +{XP} XP | XP pobjede/niza | **ostaje**, vrh | NIJE RUNTIME POTVRĐENO | zadržati |
| NAG-1V1 | eliminacija + pobjeda u istom toastu, dva retka | Dvoboj završetak | ostaje | NIJE RUNTIME POTVRĐENO | zadržati spojeno |

Konfeti i reakcije su prolazni efekti, ne tekstualni toastovi. C07 ih gasi na mobilnom gameplayu.

### D. Wave 1 efemerni toastovi (#361)

Ključ `kaladont_efemerni_toastovi_v1`. Konteksti: javna, privatna, trening, izazov. Tutorial isključen. Pamti se tek kad je toast stvarno prikazan.

| ID | Tekst | Okidač | Status provjere | Preporuka |
| --- | --- | --- | --- | --- |
| EFE-01 | Bravo za prvi odigrani potez! | prvi lokalni prihvat | RUNTIME POTVRĐENO | zadržati jednom; ne slagati odmah iza XP tosta bez pauze/batcha |
| EFE-02 | Tri riječi zaredom — lanac je tvoj! | tri vlastita prihvata zaredom | NIJE RUNTIME POTVRĐENO | zadržati jednom |
| EFE-03 | Prva eliminacija — oštro oko! | prva eliminacija s `bodZa` | NIJE RUNTIME POTVRĐENO | zadržati; paziti na preklop s NAG-EL |
| EFE-04 | Prva pobjeda — kaladontski start! | prva pobjeda | NIJE RUNTIME POTVRĐENO | zadržati; paziti na NAG-POB |
| EFE-05 | Pet partija iza tebe — postaješ redoviti igrač! | 5. javna partija | NIJE RUNTIME POTVRĐENO | demote na završetak/profil |
| EFE-06 | Drugi dan zaredom — streak je započeo! | drugi kalendarski dan Europe/Zagreb | NIJE RUNTIME POTVRĐENO | demote; ne duplicirati USP-02 |

Blokade: first-time hint, toast nagrade, mobilni fokus, greška, `dostignuceVidljivo`. Zadnja blokada je sumnjiva jer UI najave dostignuća više nema.

### E. Piskaralo (nije toast)

| ID | Tekst | Gdje | Status provjere | Preporuka |
| --- | --- | --- | --- | --- |
| PIS-01 | Sada si Piskaralo, fali ti još {N} igra/igre/igara da otključaš titulu | vlastiti profil; završetak javne partije dok je odigrano < 10 | NIJE RUNTIME POTVRĐENO (na naslovnici je runtime viđen samo rang **Piskaralo**) | zadržati inline |

### F. Validacija poteza

Sedam jezičnih kodova. Desktop: inline iznad/ispod unosa. Mobitel: `MobilnaGreskaPoteza`, 4 s.

| ID | Kod | Desktop | Mobitel | Status provjere |
| --- | --- | --- | --- | --- |
| VAL-01 | `RIJEC_NE_POSTOJI` | **{rijec}** ne postoji u našem rječniku + Prijavi | Riječ ne postoji + Prijavi | RUNTIME POTVRĐENO (oba) |
| VAL-02 | `RIJEC_ISKORISTENA` | **{rijec}** je već bila. / Već je iskorišten oblik te riječi: '{oblik}'. | Riječ je već bila. / Oblik te riječi već iskorišten: {oblik}. | NIJE RUNTIME POTVRĐENO |
| VAL-03 | `VLASTITO_IME` | Nema osobnih imena i naziva. | isto | NIJE RUNTIME POTVRĐENO |
| VAL-04 | `KRIVA_SLOVA` | Riječ mora početi na '{xx}'. | Riječ mora početi na {xx}. | NIJE RUNTIME POTVRĐENO |
| VAL-05 | `NEDOPUSTENA_VRSTA` | Ta vrsta riječi nije dopuštena u ovoj privatnoj sobi. | Ta vrsta riječi nije dopuštena. | NIJE RUNTIME POTVRĐENO |
| VAL-06 | `NIJE_OSNOVNI_OBLIK` | U ovoj privatnoj sobi dopušteni su samo osnovni oblici… | Samo osnovni oblik riječi. | NIJE RUNTIME POTVRĐENO |
| VAL-07 | `PREKRATKA_RIJEC` | Riječ mora imati najmanje {n} slova u ovoj sobi. | Premalo slova. | NIJE RUNTIME POTVRĐENO |
| VAL-08 | ostali `KodGreske` / `PREBRZO` / `NISI_U_PARTIJI` / `STARI_TURN_TOKEN` | `porukaPoteza` ili inline rute | popup samo za jezične kodove | NIJE RUNTIME POTVRĐENO |

Kritične validacije ne uklanjati. Desktop i mobitel već imaju različite tekstove za isti kod.

### G. Ostale in-game površine

| ID | Tekst / uloga | Tip | Status provjere | Preporuka |
| --- | --- | --- | --- | --- |
| HNT-01 | Zadnja 2 slova su {XX}. Upiši riječ koja počinje na {XX}. | inline hint | NIJE RUNTIME POTVRĐENO (trening hint nema) | zadržati |
| SOF-01 | Ova riječ nema nastavak u rječniku. / Nema dostupnog nastavka… + utjeha + Prijavi riječ | inline | NIJE RUNTIME POTVRĐENO | zadržati |
| DIJ-01 | Predati potez? Da / Ne | modal | RUNTIME POTVRĐENO | zadržati |
| DIJ-02 | Napusti igru. Ako izađeš, predao si potez. Da / Ne | modal | NIJE RUNTIME POTVRĐENO | zadržati |
| DIJ-03 | Tutorial: prvi potez ne može predati + prijedlozi + Razumijem | modal | NIJE RUNTIME POTVRĐENO | zadržati |
| NEA-01 | Trening/Tutorial će se zatvoriti nakon pet minuta neaktivnosti. | inline | NIJE RUNTIME POTVRĐENO | zadržati |
| PON-01 | serverska `ponistenaPoruka` + Povratak | inline alert | NIJE RUNTIME POTVRĐENO | zadržati |
| PON-T1 | Igra je prekinuta zbog tehničke pogreške. Pobjeda i rezultat nisu dodijeljeni. | | NIJE RUNTIME POTVRĐENO | |
| PON-T2 | Igra nije započela jer su svi igrači izašli. Rezultat nije dodijeljen. | | NIJE RUNTIME POTVRĐENO | |
| PON-T3 | Igra je prekinuta zbog gašenja poslužitelja. Rezultat nije dodijeljen. | | NIJE RUNTIME POTVRĐENO | |
| PON-T4 | Igra nije započela jer sučelje nije bilo spremno na vrijeme. Pokušaj ponovno. | | NIJE RUNTIME POTVRĐENO | |
| PON-T5 | Trening/Tutorial je zatvoren nakon pet minuta neaktivnosti. | | NIJE RUNTIME POTVRĐENO | |
| PRO-01 | Promatraš igru. / Ispao si / XP promatrača | inline | NIJE RUNTIME POTVRĐENO | zadržati |
| ZAV-01 | završni blokovi: poredak, XP, dostignuća, misije, DNK, kolekcijski dialog | stranica | NIJE RUNTIME POTVRĐENO | nije toast; ostaje |
| KOL-D | Riječi dodane u kolekciju u ovoj igri: | modal | NIJE RUNTIME POTVRĐENO | zadržati |
| TUT-01 | Tutorial spotlight koraci (`PORUKE.tutorial*`) | overlay | NIJE RUNTIME POTVRĐENO | zadržati |
| DOST-UI | narančasta najava dostignuća tijekom partije | toast | MRTVA PUTANJA | dokumentacija je još tvrdila da postoji |

`dostignuce:otkljucano` i dalje stiže s poslužitelja. Klijent sprema popis 5 s i koristi ga samo kao `dostignuceVidljivo`. Završni ekran i dalje prikazuje `kraj.novaDostignuca` kroz zajedničku `ZavrsnoDostignuceKartica` (ikona, zvjezdice, **Nova razina N / M**). Nema novog toasta ni zasebnog konfetija za dostignuće. Na `/dostignuca` i Zbirci kartica s `novo` ima zlatni obrub; uz `prefers-reduced-motion` nema animacije.

### H. Namjerni popupovi i banneri izvan partije

| ID | Tekst | Tip | Status provjere | Preporuka |
| --- | --- | --- | --- | --- |
| POP-01 | Brza igra / Odaberi format / Trenutno {N} igrača online / Dvoboj / Troboj | modal | RUNTIME POTVRĐENO | zadržati; nije šum |
| MIS-01 | Kako rade misije | modal | NIJE RUNTIME POTVRĐENO | zadržati |
| MIS-02 | Zamijeniti ovu misiju? | modal | NIJE RUNTIME POTVRĐENO | zadržati |
| IZA-01 | Izazovi su u pripremi — možeš pregledati karte, ali start još nije otvoren. | banner | NIJE RUNTIME POTVRĐENO | zadržati |
| IZA-02 | Aktivan pokušaj: {id} | banner | NIJE RUNTIME POTVRĐENO | zadržati |
| IZA-03 | Level {n} još nije otključan — prikazujem {level}. | banner | NIJE RUNTIME POTVRĐENO | zadržati |
| IZA-04 | start poruke (`Izazovi trenutačno nisu dostupni.` itd.) | banner | NIJE RUNTIME POTVRĐENO | zadržati |
| RED-01 | Čekamo slobodnog bota. / countdown / greške reda | inline | NIJE RUNTIME POTVRĐENO | zadržati |
| LOB-01 | lobby `obavijest` privatne sobe | inline alert | NIJE RUNTIME POTVRĐENO | zadržati |
| GOS-01 | Sačuvaj napredak / Sačuvaj svoj napredak | inline CTA | NIJE RUNTIME POTVRĐENO | nije toast |
| GOS-02 | Igraš kao gost. … brisanjem kolačića. | inline | NIJE RUNTIME POTVRĐENO | zadržati; na `/profil` samo kad gost ima stvaran napredak ili barem 1 javnu igru |
| GOS-03 | Ova statistika je spremljena lokalno… | inline | NIJE RUNTIME POTVRĐENO | zadržati |
| CFM-01 | Jeste li sigurni da se želite odjaviti? | `confirm` | NIJE RUNTIME POTVRĐENO | kasnije zamijeniti dijalogom |
| CFM-02 | Imaš nespremljene promjene avatara. Želiš li ipak otići? | `confirm` | NIJE RUNTIME POTVRĐENO | isto |
| ERR-01 | +error: Stranica nije pronađena / Stranica se nije učitala | stranica | NIJE RUNTIME POTVRĐENO | zadržati |
| MOD-LEG | `ModalIgraj.svelte` | modal | MRTVA PUTANJA | ukloniti u #349 ili zasebnom choreu |

### I. Mrtve i uklonjene putanje

| ID | Što | Dokaz | Status |
| --- | --- | --- | --- |
| MRT-01 | `SanducicToast`, `ObavijestNovihMisija`, `DostignuceObavijest` | nema simbola u webu; layout montira samo Veza/Uspjeh/Govor | MRTVA PUTANJA |
| MRT-02 | klijentski listener `dostignuca:novosti` | poslužitelj emitira; web nema `socket.on` | MRTVA PUTANJA |
| MRT-03 | GET/POST `/dostignuca/obavijesti` | rute postoje; web ih ne zove. Dvostruki početni GET nestao je s klijentskim toastom u #311 (`acd9f300`); #185 ga ne vraća | MRTVA PUTANJA |
| MRT-04 | `ModalIgraj` | datoteka postoji, nema importa | MRTVA PUTANJA |
| MRT-05 | renderer `novaDostignucaTijekomPartije` | stanje se puni, UI ga ne crta | MRTVA PUTANJA |
| MRT-06 | main-menu popup misija iz PR04 | `/misije` samo gasi `novosti.*` | MRTVA PUTANJA |

## Matrice

### Desktop / mobitel

| Površina | Desktop | Mobitel |
| --- | --- | --- |
| Veza / uspjeh / govor | vrh, z 20 | isto |
| Nagrada riječi | vrh, 5 s | C07: skriveno |
| Eliminacija / pobjeda | vrh | vrh, ostaje |
| Efemerni toast | vrh, 4 s | dno |
| Greška poteza | inline uz unos | sticky vrh, 4 s |
| Sandučić badge | header | header |
| Header | nema na `/red` i `/partija/*` | isto |

### Gost / registrirani

| Površina | Gost | Registrirani |
| --- | --- | --- |
| Sandučić badge i `/obavijesti` | da, identificirani gost | da |
| Pager na naslovnici | ne | da |
| USP-02 aktivni dani | ne | da |
| Pager/CTA gosta | da, prema broju javnih partija | ne |
| Čitanje naglas | da | da |
| Efemerni toastovi | da, lokalno | da |

### Mod i faza

| Površina | Javna | Privatna | Trening | Izazov | Tutorial |
| --- | --- | --- | --- | --- | --- |
| Toast nagrade | da | da | da | da | da, osim posebnih tutorial pravila prijave |
| Efemerni toast | da | da | da | da | ne |
| First-time hint | samo prva javna | ne | ne | ne | ne |
| Soft mrtva slova | prve 3 javne | ne | ne | ne | ne |
| Piskaralo završetak | da, < 10 | ne | ne | ne | ne |
| Sažetak sandučića | da | da | da | da | ne na tutorialu u istom bloku kao javni sažetak |

## Kombinacije

| Kombinacija | Nalaz | Status |
| --- | --- | --- |
| Nagrada + efemerni prvi potez | nagrada prvo; mikro-toast nakon isteka | RUNTIME POTVRĐENO |
| Nagrada + dijalog predaje | dijalog prekriva toast | RUNTIME POTVRĐENO |
| Greška + unos | desktop inline; mobitel sticky + tipkovnica | RUNTIME POTVRĐENO |
| Veza + naslovnica | banner prekriva vrh, header ostaje | RUNTIME POTVRĐENO |
| Druga kartica + full-page | banner i zamjenski main | RUNTIME POTVRĐENO |
| Govor + veza u stupcu | CSS slaže jedan ispod drugog | NIJE RUNTIME POTVRĐENO kao par |
| Eliminacija + pobjeda | jedan toast, dva retka | NIJE RUNTIME POTVRĐENO |
| Hint + efemerni | efemerni čeka hint | NIJE RUNTIME POTVRĐENO |
| Dostignuće + efemerni | 5 s blokade bez vidljive najave | NIJE RUNTIME POTVRĐENO |

## Dokumentacijski drift (usklađeno u ovom PR-u)

- `ekrani.md` je opisivao toast sandučića i najavu dostignuća tijekom partije.
- `komponente.md` nije spominjao `UspjehObavijest` u globalnom stupcu; Toast/Alert 2 s nije aktualno trajanje.
- `llms.txt` točno opisuje šest mikro-toastova; nije mijenjan.

## Preporuke za #349

Kritične poruke veze, sesije, druge kartice i validacije poteza ostaju. Ne vraćati namjerno uklonjene mobilne efekte iz #189/#219/#222.

### Quick winovi

1. Batch/throttle in-game XP: jedan toast po potezu već postoji za retke nagrade; dodati sažetak uzastopnih poteza i ne lijepiti efemerni toast odmah nakon XP-a.
2. Prestati tretirati `dostignuceVidljivo` kao blokadu dok nema vidljive najave; ukloniti mrtvi 5 s timer ili vratiti najavu — odluka vlasnika.
3. Ukloniti ili arhivirati `ModalIgraj.svelte`.
4. Podići globalni stupac veze iznad toastova nagrade i efemernih (`z-index` 20 vs 1040/1050).
5. Uskladiti trajanje i položaj: uspjeh 3/7 s, nagrada 5 s, efemerni 4 s, mobilna greška 4 s.
6. USP-03 (zahvala za prijavu, 7 s) ne prikazivati preko aktivnog stola.

### Veći refactor

1. Jedinstveni toast manager s redom i prioritetom **K > N > I**.
2. Grupiranje sličnih sandučić/nagrada poruka.
3. Swipe-to-dismiss na mobitelu i brži auto-dismiss za I/N.
4. `/obavijesti`: filteri Nagrade / Sistem / Igra i **Označi sve pročitano**.
5. Jedan ugovor desktop/mobitel tekstova validacije, uz zadržavanje postojećih C04/C07 odluka dok vlasnik ne odluči drugačije.

## Runtime dokazi

Lokalni gost, `pnpm dev`, SHA `f302b607`. Datoteke su walkthrough artefakti, nisu u repozitoriju.

| Dokaz | Što potvrđuje |
| --- | --- |
| `runtime-veza-prekinuta-desktop.png` | VEZA-01 |
| `runtime-veza-druga-kartica-desktop.png` | VEZA-04 + ID-01 |
| `runtime-citanje-naglas-desktop.png` | GLAS-01 |
| `runtime-obavijesti-desktop.png` | SND-03 prazan feed |
| `runtime-popup-brza-igra-desktop.png` | POP-01 |
| `runtime-greska-poteza-desktop.png` | VAL-01 desktop |
| `runtime-greska-poteza-mobilna.png` | VAL-01 mobitel |
| `runtime-toast-nagrade-desktop.png` | NAG-KOL + NAG-POT |
| `runtime-efemerni-toast-desktop.png` | EFE-01 nakon nagrade |
| `runtime-dijalog-predaja-desktop.png` | DIJ-01 preko nagrade |
| `runtime-obavijesti-log.txt` | tekstovi i izmjereni z-index 1040 |

Nije runtime potvrđeno: staging, registrirani pager, eliminacija/pobjeda, ostalih pet efemernih toastova, sesija istekla, poništena partija, `dostignuce:otkljucano` payload u UI-ju.

## Nacrt follow-up issuea

Vlasnik otvara issue i veže ga na #264. Tekst ispod je spreman za copy-paste.

```markdown
## Cilj
Smanjiti šum igračkih obavijesti prema inventaru iz #264, bez uklanjanja kritičnih poruka veze, sesije, druge kartice i validacije poteza.

Izvor: `docs/05-ux-ui/inventar-obavijesti.md`
Referentni SHA inventara: f302b607420572e02bfbfb848f17871ffb3f5a51
Povezano: #264, #349, #311, #361, #189, #219, #222

## Top 5 izvora šuma
1. Nema zajedničkog prioriteta; veza (z-index 20) može ostati ispod nagrade (1050) i efemernog tosta (1040).
2. Jedan prihvat može dati toast nagrade, zatim Wave 1 mikro-toast.
3. C07 na mobitelu gasi retke riječi, ali eliminacija i pobjeda ostaju.
4. `dostignuce:otkljucano` i dalje 5 s blokira efemerne toastove bez vidljive najave.
5. Sandučić nema toast nakon #311, ali ima badge, pager, `/obavijesti` i završni sažetak.

## Quick winovi
- Podići globalni stupac veze iznad in-game toastova.
- Ne blokirati efemerne toastove nevidljivim `dostignuceVidljivo`, ili vratiti najavu — odluka vlasnika.
- Ukloniti mrtvi `ModalIgraj.svelte`.
- Ne prikazivati 7 s zahvalu prijave riječi preko aktivnog stola.
- Zadržati jedan toast nagrade po potezu; odgoditi efemerni toast dok nagrada ne nestane (već djelomično radi) i ne dodavati nove kanale.

## Veći refactor (#349)
- Jedinstveni toast manager, prioritet kritična > nagrada > info.
- Batch/throttle uzastopnih in-game nagrada.
- Swipe-to-dismiss i brži auto-dismiss za nekritične poruke.
- `/obavijesti`: filteri i „Označi sve pročitano”.

## Acceptance criteria
- [ ] Inventar u `docs/05-ux-ui/inventar-obavijesti.md` je ulaz; odstupanja se prijave prije koda.
- [ ] Kritične poruke veze, sesije, druge kartice i validacije poteza ostaju dostupne i nisu potisnute nagradama.
- [ ] Globalni stupac veze ima viši sloj od tosta nagrade i efemernog tosta, ili manager jamči isti ishod.
- [ ] Jedan prihvaćeni potez ne prikazuje odvojene toastove za XP, kolekciju i kategoriju.
- [ ] Wave 1 efemerni toast ne preklapa toast nagrade, mobilni fokus ni grešku poteza.
- [ ] Na mobitelu C07 i dalje gasi prolazne retke riječi; eliminacija i pobjeda ostaju dok vlasnik ne odluči drugačije.
- [ ] Nema novog toast kanala za sandučić, misije ili dostignuća bez nove odluke (nakon #311).
- [ ] Mrtve putanje (`ModalIgraj`, nevidljivi `dostignuceVidljivo`, `dostignuca:novosti` bez klijenta) su uklonjene ili dokumentirane kao namjerne.
- [ ] `/obavijesti` dobiva filtere i „Označi sve pročitano” samo ako je taj veći refactor u opsegu.
- [ ] Nema izmjena pravila igre, XP-a ni serverskog sandučića osim ako vlasnik to uključi.

## Izvan opsega dok vlasnik ne odluči
- Vraćanje mobilnih konfeta / reward toastova riječi
- Push/e-mail izvan aplikacije
- Admin toastovi
```

## Izvan primarnog opsega

- Admin `pokaziUspjeh` i admin dijalozi.
- Inline greške prijave, registracije, profila, ljestvica.
- Tooltipovi `PojamPomoc` i `StilIgrePojasnjenje`.
- E-mail obavijesti izdanja (`obavijest-izdanja`).
- Reakcije iznad avatara i konfeti, osim kao napomena o C07.
