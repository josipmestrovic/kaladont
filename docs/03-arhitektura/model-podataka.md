# Model podataka

Sve tablice i stupci imenuju se hrvatski, bez dijakritika, u `snake_case`. Migracije vodi Drizzle.

```mermaid
erDiagram
    igraci ||--o{ sudionici_partije : sudjeluje
    partije ||--|{ sudionici_partije : ima
    partije ||--o{ obracuni_partija : obracunava
    partije ||--|{ potezi : sadrzi
    igraci ||--o{ potezi : odigrao
    igraci ||--o{ sesije : ima
    partije ||--o{ prijave : "prijavljena u"
    potezi ||--o{ prijave : "oznacen potez"
    prijave ||--o{ izmjene_rjecnika : uzrokuje
    igraci ||--o{ povratne_informacije : salje
    igraci ||--o{ povratne_informacije : pregledava
```

## postavke_botova

Jedan zapis s `id = 1`, pozitivnom `revizija`, strogo validiranom JSON konfiguracijom politike v3 te `azurirao_id` i `azurirano`. Nedostatak zapisa koristi env zadane vrijednosti uz reviziju 0. Spremanje koristi usporedbu očekivane revizije; konkurentna izmjena ne može neprimjetno prebrisati drugu.

## izmjene_postavki_botova

Audit promjena: `revizija` kao primarni ključ, potvrđena `konfiguracija`, `admin_id` i `vrijeme`. Upis pripada istoj transakciji kao promjena postavki. Brisanje administratora postavlja oba admin FK-a na `null`, ne briše konfiguraciju ni audit. Aditivna migracija ne preimenuje botove niti mijenja statistiku ili postojeće kolekcije.

## izmjene_botova

Audit stvaranja, aktivacije i deaktivacije: bot UUID (postaje `null` pri brisanju), trajni `kljuc_seeda`, akcija, prethodna/nova aktivnost, administrator i vrijeme. `botovi.tip` je prezentacija i ne mijenja `igraci.vrsta`/`upravljac`; stari botovi migriraju kao `imenovani`.

## izmjene_botova

Audit stvaranja, aktivacije i deaktivacije: bot UUID (postaje `null` pri brisanju), trajni `kljuc_seeda`, akcija, prethodna/nova aktivnost, administrator i vrijeme. `botovi.tip` je prezentacija i ne mijenja `igraci.vrsta`/`upravljac`; stari botovi migriraju kao `imenovani`.

## trening_rijeci_igraca i pobjede_treninga

`trening_rijeci_igraca` je naslijeđena tablica ranijih trening oblika; novi trening više ne upisuje retke u tu tablicu. Trening i dalje otključava leme u `otkljucane_grupe_igraca`. `pobjede_treninga` ima jedinstveni ID treninga i stvarnog registriranog pobjednika; nema FK prema `partije`, jer trening ne stvara redak partije. Više trening pobjeda po igraču dopušteno je. Brisanje računa briše obje tablice kaskadno. Pragovi Zagrijanog izvode se iz broja jedinstveno spremljenih pobjeda.

## otkljucane_grupe_igraca

Stupac `za_dostignuca` razlikuje grupe otkrivene u starom treningu (false) od kasnije potvrđenih (true). Stari retci dobivaju true. Javno, privatno, trening ili izazov otkrivanje grupe koja je ranije došla samo iz starog treninga je monotona promocija i smije povećati opći brojač samo jednom. Novi trening upisuje grupe u ovu tablicu.

## igraci

Jedinstvena tablica za goste, registrirane i administratore. Registracija gosta je `UPDATE` istog retka — statistika ostaje.

| Stupac | Tip | Opis |
|---|---|---|
| id | uuid PK | Javni trajni identitet; gost ga ne koristi kao pristupni token |
| vrsta | enum: `gost`, `registriran`, `admin` | |
| upravljac | enum: `covjek`, `bot` | Tko upravlja identitetom (ADR-017). Bot nikad ne dobiva sesiju; zadano `covjek` |
| nadimak | text | Fiksni "Gost" za goste; case-insensitive jedinstven za aktivne registrirane ljude/admine (partial UNIQUE na kanonskom `translate`). Migracija `0080` prije indeksa deterministički sanira postojeće ljudske duplikate: najstariji (`coalesce(registriran_at, stvoren)`, zatim `stvoren`, zatim `id`) zadržava original; ostali dobivaju `_1`, `_2`… uz skraćivanje osnove na max 12 znakova. Mapiranje stari→novi: tablica `migracija_nadimak_sanacija_0080`. Gosti, botovi i soft-delete se ne preimenuju. Tijekom sanacije SQL drži `LOCK TABLE igraci IN SHARE ROW EXCLUSIVE MODE` (maintenance / bez konkurentnih upisa starih klijenata). |

### Audit sanacije nadimaka (`migracija_nadimak_sanacija_0080`)

| Stupac | Tip | Opis |
|---|---|---|
| igrac_id | uuid PK, FK → igraci ON DELETE CASCADE | Igrač čiji je nadimak promijenjen u 0080 |
| stari_nadimak | text | Vrijednost prije sanacije |
| novi_nadimak | text | Vrijednost nakon sufiksa |
| saniran_at | timestamptz | Trenutak zapisa |

**Namjena:** operativni oporavak starih nadimaka nakon migracije (read-only inventura + ručni restore uz odobrenje). Soft-delete računa **eksplicitno** briše audit red (CASCADE se ne okida). Zadržati dok staging/prod smoke ne potvrdi stabilnost; uklanjanje tablice tek po odluci vlasnika.

**Oporavak (samo uz izričito odobrenje):** iz audita `UPDATE igraci SET nadimak = stari_nadimak …` po `igrac_id`, uz privremeno spuštanje unique indeksa ili jedan-po-jedan red bez kolizija; ne resetirati drizzle journal. Lokalni dev gdje je starija inačica 0080 već primijenjena: nova SQL inačica se neće sama ponovno izvršiti — inventura journala/indeksa/audita je read-only.
| avatar_id | smallint | Stabilni ID avatara iz statičkog kataloga web aplikacije |
| email | text, null | Samo registrirani; jedinstven |
| email_na_cekanju | text, null | Nova adresa registriranog računa dok ne bude potvrđena; stari potvrđeni email ostaje aktivan |
| lozinka_hash | text, null | argon2id |
| reset_lozinke_verzija | integer, default 0 | Brojač jednokratnih reset tokena; uspješan reset atomski povećava vrijednost |
| email_potvrdjen | boolean | |
| potvrda_dob_16 | boolean | Korisnikova izjava ≥16 (nije verifikacija dobi) |
| uvjeti_verzija | text, null | Verzija prihvaćenih Uvjeta; null = nije prihvatio |
| uvjeti_prihvaceni_at | timestamptz, null | Trenutak prihvata |
| email_potvrda_zatrazen_at, email_potvrda_poslana_at | timestamptz, null | Rok čišćenja nepotvrđenog računa i server-side cooldown ručnog ponovnog slanja |
| obrisan_at | timestamptz, null | Vrijeme ručne anonimizacije računa; obrisani račun više se ne može autentificirati |
| odigrane | integer | Agregat 4p moda (izvor istine: `sudionici_partije`) |
| pobjede | integer | Agregat 4p moda |
| eliminacije_ukupno | integer | Agregat 4p moda |
| bodovi_ukupno | integer | Agregat 4p moda |
| odigrane_1v1 | integer | Agregat 1v1 moda |
| pobjede_1v1 | integer | Agregat 1v1 moda |
| eliminacije_1v1 | integer | Agregat 1v1 moda |
| bodovi_1v1 | integer | Agregat 1v1 moda |
| dovrsene_igre | integer | Broj svih dovršenih igara (javna + privatna + trening); za periodične sandučic sažetke gostiju. Ne ulazi u rang/formu. |
| iskustvo_ukupno | integer | Trajni XP iz javnih modova; razina se izvodi iz njega |
| stvoren | timestamptz | |
| zadnja_aktivnost | timestamptz | Za čišćenje starih gostiju |

Agregati se ažuriraju **transakcijski** pri završetku partije, u istoj transakciji sa zapisom rezultata. Uvijek su izračunljivi ponovno iz `sudionici_partije` (skripta za rekonstrukciju).

Nepotvrđeni registrirani račun može se prijaviti i promijeniti email, ali ne može ući u javnu ni privatnu partiju. Potvrda se šalje best-effort; korisnik na ekranu potvrde vidi adresu, napomenu za Neželjenu poštu i rate-limitiranu akciju ponovnog slanja. Račun bez potvrde i bez odigranih javnih partija trajno se briše nakon 7 dana.

Prijave riječi vežu se uz završenu partiju, konkretan odigrani potez i sudionika partije. Svaki sudionik, uključujući gosta, može prijaviti najviše tri različita poteza po partiji; isti potez ne može prijaviti dvaput. Privatne partije također se označavaju kao završene u `partije`, iako ne ulaze u javno bodovanje, kako bi ovaj auditni trag imao stabilnu vezu.

Indeksi: parcijalni unique funkcionalni indeks na `lower(email)` uz `email IS NOT NULL`. Email se u aplikaciji sprema kanoniziran kao lowercase, a indeks dodatno štiti od utrke između istodobnih registracija. Parcijalni unique na kanonskom nadimku (`translate` ASCII+hrvatska velika→mala) za aktivne ljudske `registriran`/`admin` retke (`obrisan_at IS NULL`); gosti i soft-delete nisu u indeksu.

## botovi

Konfiguracija javnog bota (ADR-017, nadograđeno 2026-11-11). Identitet i avatar žive u `igraci` (`vrsta = registriran`, `upravljac = bot`, bez e-maila i lozinke). Stvara ih idempotentan seed po stabilnom ključu; ponovni seed ne mijenja postojeće. Botovi nemaju javni profil niti ulaze u ljestvice; `tip = gost` je povijesni podatak (novi se ne stvaraju). Privremeno „Računalo” u Zagrijavanju nema redak ni ovdje ni u `igraci`.

| Stupac | Tip | Opis |
|---|---|---|
| igrac_id | uuid PK, FK → igraci | |
| kljuc_seeda | text, unique | Stabilan ključ (`bot-001` …) za idempotentan seed |
| tip | enum `imenovani` / `gost` | Povijesna prezentacija; aktivni fond koristi samo `imenovani` |
| aktivan | boolean | Neaktivan bot ne ulazi u fond popune |
| verzija_profila | smallint | Verzija ponašanja/konfiguracije radi usporedbe rezultata |
| stvoren | timestamptz | |

## povratne_informacije

Registrirani igrač šalje obaveznu tekstualnu povratnu informaciju od 20 do 2000 znakova. Pri prvom uspješnom slanju može poslati i detaljnu anketu s obaveznim ocjenama 1–5 za pravila, rječnik, vrijeme poteza, snalaženje u aplikaciji, brzinu učitavanja i gamifikaciju. Server atomarno označava da je prva anketa iskorištena; kasniji zapisi imaju samo poruku.

| Stupac | Tip | Opis |
|---|---|---|
| id | integer PK | Identitet povratne informacije |
| igrac_id | uuid FK | Registrirani autor poruke |
| poruka | text | Obavezna korisnička poruka |
| pravila, rjecnik, vrijeme_poteza, snalazenje_u_aplikaciji, brzina_ucitavanja, gamifikacija | smallint, null | Ocjene 1–5, samo uz prvi obrazac ako ih korisnik odabere |
| status | enum | `nova`, `pregledana` ili `arhivirana` |
| vrijeme | timestamptz | Vrijeme slanja |
| pregledao_id, pregledano | uuid FK, timestamptz | Admin koji je promijenio status i vrijeme obrade |

Broj svih uspješno poslanih obrazaca vodi dostignuće **Glas zajednice** s pragovima 1, 2, 3, 4 i 5. Admin pregled vidi nadimak, email, vrijeme, poruku i ocjene; ti podaci nisu javni niti ih API vraća neadminima.

## sesije

Serverska sesija registriranog igrača. Sirovi token se ne sprema u bazu; `token_hash` je SHA-256 hash vrijednosti koju je poslužitelj izdao klijentu.

| Stupac | Tip | Opis |
|---|---|---|
| id | uuid PK | Interni identitet sesije; ne šalje se klijentu |
| igrac_id | uuid FK, `ON DELETE CASCADE` | Registrirani ili administratorski igrač |
| token_hash | text, unique | Hash nasumičnog tokena sesije |
| stvorena | timestamptz | Vrijeme izdavanja |
| istek | timestamptz | Fiksni istek 30 dana nakon izdavanja |
| google_reauth_at | timestamptz, nullable | Potpisani Google `auth_time` samo za uspješan recent reauth/linking; nije isto što i `stvorena` |

Logout briše samo odgovarajući red. Uspješan reset lozinke i samoposlužna self-delete brišu sve sesije tog igrača. Promjena/dodavanje lozinke čuva samo legitimnu trenutnu sesiju i opoziva sve ostale. Potvrđena promjena emaila povećava `reset_lozinke_verzija`; prvi sljedeći reset link mora biti izdan za novu verziju. Pri brisanju računa sesije, provider identity i account-bound OAuth/pending/handoff zapisi brišu se atomarno, privatni podaci se uklanjaju, a red igrača ostaje anonimiziran radi zajedničke povijesti.

## Temelji višestruke autentikacije (migracija `0081`)

Aditivne tablice za Google/email tokove. Ne mijenjaju postojeće račune, XP, rangove ni `sesije`. Privremeni tokeni koriste prefikse `pending.` / `oauth.` / `handoff.` / `preglednik.` (SHA-256 hex u bazi) i **ne** prolaze postojeći auth middleware (`sesija.` / `gost.`). Browser cookie `kaladont_auth_preglednik` (HttpOnly, SameSite=Lax, Secure izvan development, TTL **25 h**) veže pending/OAuth/handoff; nije Kaladont sesija.

### autentikacijski_identiteti

Trajni OIDC subjekt (`provider` = `google`) vezan uz igrača. UNIQUE(`provider`, `provider_subject`) i UNIQUE(`igrac_id`, `provider`). Ne pohranjuje tokene, ime ni sliku.

### registracije_na_cekanju

Privremena pending registracija (`metoda` email|google, TTL 24 h od `stvoren`). Status eksplicitno: `aktivna` | `potrosena` | `opozvana` | `istekla`. Snimak inicijalne sesije: `inicijalna_sesija_vrsta` + ID-ovi (FK na `sesije`/`igraci` ON DELETE SET NULL; vrsta ostaje kao dokaz). Jedinstvenost aktivnog emaila: **`pg_advisory_xact_lock` + opoziv + INSERT u istoj transakciji** (bez partial unique s `now()`).

Konflikt pri novom unosu istog emaila: aktivni **verificirani** pending drugog preglednika se **ne** opoziva — servis baca `KonfliktVerificiranogPendinga` (`KONFLIKT_VERIFICIRANOG_PENDINGA`); C03 prikazuje kontrolirani restart / „dovrši postojeći tok”. Nepotvrđeni pending (bilo koji preglednik) ili verificirani isti preglednik smiju se zamijeniti. Opoziv odmah scrub-a sirovi email i radne tajne; HMAC-SHA256 `email_limit_hash` s trenutnim `ponovno_slanje_at`/brojem ostaje samo do izvornog isteka kako promjena auth metode ili A → B → A restart ne bi zaobišli cooldown i budget slanja.

CHECK metode vrijedi za `status = aktivna`; neaktivni redovi smiju biti scrubani. `potrosena` i `istekla` brišu sva osjetljiva polja, uključujući HMAC; `opozvana` čuva samo HMAC + resend metadata do apsolutnog `istice`. Cleanup zatim briše neaktivne ljuske nakon kratkog retencijskog prozora. Resend (`rotirajPotvrduEmaila`) je atomski UPDATE (status, expiry, browser, nepotvrđenost) i **ne** produžuje `istice`. Atomic consume: jedan `UPDATE … RETURNING`.

### oauth_transakcije

Kratkotrajna OAuth transakcija (TTL 15 min). `state_hash` unique; **`pkce_verifier` plaintext** (potreban za code exchange) — zaštita: kratki TTL, samo server-side, nikad u logovima/analytics, brisanje nakon expiry. Ista shema snimka inicijalne sesije. State se atomski preuzima prije token exchangea. Mrežni poziv je izvan DB transakcije, a nakon njega se ponovno zaključava sesija i aktualnost flowa. Novi start postavlja `istice` starog preuzetog statea i ne može ga ponovno aktivirati; paralelni callbackovi mogu izvesti najviše jedan exchange.

### autentikacijski_handoff

Jednokratni browser-bound handoff (TTL 5 min) nakon OIDC/email toka — bez Kaladont bearera. `tip_ishoda` + `referenca_vrsta`/`referenca_id` uz CHECK konzistentnosti (npr. `prijavljen` ⇒ `igrac`). Snimak inicijalne sesije (`inicijalna_sesija_vrsta` + id-ovi **bez FK**) razlikuje tok bez bindinga (`vrsta IS NULL` → `nije_trazeno`) od nestale/opozvane sesije (`nedostaje_ili_opozvano`). Živi `sesija_id` FK je opcionalan (SET NULL). Revalidacija odbija soft-delete i botove.

Migracija `0082` aditivno dodaje `email_limit_hash` za pseudonimiziranu zaštitu pending slanja, kratkotrajni `google_provider_subject`, `google_email`, `google_email_potvrdjen` i `google_auth_time_at` samo na handoff za explicitni linking te `sesije.google_reauth_at`. CHECK dopušta ili sva četiri Google polja null, ili potpuni Google proof uz `potrebno_povezivanje`. Proof se scrub-a pri consumeu i briše s 5-minutnim handoff retencijskim redom. Trajni provider identitet nastaje tek u zajedničkom pending finishu ili finalnoj linking transakciji, ne u callbacku.

Konfiguracija: `GOOGLE_AUTH_OMOGUCEN` i `GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA` default `false`; `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` smiju biti prazni dok je flag off. **`EMAIL_ONBOARDING_OMOGUCEN` default `false`** — novi email tok (pocetak→potvrda→dovrsi) iza zastavice; legacy registracija ostaje. Cookie `kaladont_auth_pending` nosi opaque pending token (≤ 24 h), a `kaladont_auth_handoff` je zaseban HttpOnly token od najviše 5 min. Zajednički finish zaključava email → Google subject (po potrebi) → nadimak → browser → igrača → inicijalnu sesiju → pending red, čita tajne prije scrub-a, atomarno umeće Google identity kada je metoda Google i tek potom izdaje session. Linking handoff finalno ponovno zaključava account i session, provjerava `auth_time` i password/reset snapshot. Novo povezivanje računa koji ima lokalnu lozinku traži njenu potvrdu; reauth već povezanog istog subjecta koristi svježi provider proof bez ponavljanja postojeće lozinke. Uspjeh umeće ili idempotentno potvrđuje provider identity te postavlja `sesije.google_reauth_at`. Cleanup (`auth-ciscenje`) ne dira igrače ni provider identitete aktivnih računa; istekle sesije briše u malim globalnim batchovima s `SKIP LOCKED`.

### Gamifikacijski agregati igrača

Registrirani igrač ima jedan trajni gamifikacijski agregat za javne i privatne partije. Dijeli se između moda za 4 igrača i 1v1, dok postojeći rezultati, pobjede, bodovi i rangovi ostaju odvojeni po modu. Privatne sobe otključavaju achievemente, ali ne mijenjaju klasične agregate ni ljestvice. Gosti ih mogu privremeno imati u memoriji/profilu, ali nisu javno dostupni i ne smatraju se trajno spremljenima dok se gost ne registrira.

Napomena: privatne sobe ipak upisuju gamifikacijska otključavanja i rekord streaka u isti agregat; samo klasični rezultati privatne sobe ne ulaze u `igraci` agregate ni ljestvice.

| Podatak | Opis |
|---|---|
| najduzi_streak | Najduži broj uzastopno prihvaćenih riječi bez odbijene riječi; rekord se ažurira pri završetku partije |
| otkrivene_jako_rijetke_grupe | Broj jedinstvenih leksemskih grupa s frekvencijom `0` koje je igrač prvi put otkrio |
| otkrivene_srednje_rijetke_grupe | Broj jedinstvenih leksemskih grupa s frekvencijom `1–9` |
| otkrivene_rijetke_grupe | Broj jedinstvenih leksemskih grupa s frekvencijom `10–99` |
| upisane_duge_rijeci | Broj prihvaćenih igračevih riječi od `10–11` grafema |
| upisane_srednje_duge_rijeci | Broj prihvaćenih igračevih riječi od `12–14` grafema |
| upisane_jako_duge_rijeci | Broj prihvaćenih igračevih riječi od `15+` grafema |
| najduza_rijec | Najduža igračeva riječ po broju grafema; kod izjednačenja ostaje prva |
| najduza_rijec_grafemi | Broj grafema spremljene najduže riječi |
| najrjeda_rijec | Zadnja riječ iz najboljeg dosegnutog frekvencijskog tiera; unutar istog tiera nova riječ prepisuje staru |
| najrjeda_rijec_frekvencija | Frekvencija spremljene najrjeđe riječi |

Nazivi iz tablice su logički nazivi; konkretna normalizacija stupaca ili zasebna tablica po modu definirat će se pri implementaciji migracije. Pragovi su centralna konfiguracija i moraju se spremati/izlagati tako da profil može prikazati stvarni prag, npr. `10+ grafema`, bez hardkodiranja u klijentu.

Streak raste nakon prihvaćenog igračevog poteza i prekida ga samo odbijena riječ. `Ne znam`, istek, prekid veze i eliminacija ne resetiraju već dosegnuti maksimum; pri kraju partije sprema se najveći dosegnuti streak. Sustavske riječi se ne računaju u gamifikacijske statistike.

## partije

Format stola (`mod`), pravilnik (`pravila`) i kontekst igre (`javna` / `privatna` / `trening` u runtimeu) tri su odvojene osi. Privatna soba s 2–8 sjedala **nije** javni Troboj: u bazi i dalje može stajati `mod=cetiri_igraca` uz svoj `pravila`, a kontekst je `privatna`. Trening se ne zapisuje u `partije`.

| Stupac | Tip | Opis |
|---|---|---|
| id | uuid PK | |
| mod | enum: `cetiri_igraca`, `dva_igraca`, `tri_igraca` | Format javnog stola (veličina) |
| pravila | enum: `klasicni`, `ka_zna`, `dokazi_nastavak` | Izvršeni pravilnik; default i povijest = `ka_zna` |
| spojeni_dvoboj | boolean | Zajednički javni Dvoboj (Klasični+KA-zna); povijest i do PR06 = `false` |
| pocetak | timestamptz | |
| kraj | timestamptz, null | Stvarni trenutak kraja igre, zabilježen jednom u motoru; ponovljeni upis ga ne mijenja. Određuje razdoblje vremenskih ljestvica. |
| status | enum: `u_tijeku`, `zavrsena`, `ponistena` | `ponistena` je rezerva za tehničke incidente |
| pobjednik_id | uuid FK → igraci, null | |
| broj_botova | smallint | Koliko je mjesta za stolom popunio bot (ADR-017); za admin statistiku čekanja. Trening se ne zapisuje |

## sudionici_partije

Rezultat svakog igrača u svakoj partiji — **temelj svih statistika i budućeg matchmakinga**.

| Stupac | Tip | Opis |
|---|---|---|
| partija_id | uuid FK | PK (partija_id, igrac_id) |
| igrac_id | uuid FK | |
| odabrana_pravila | enum: `klasicni`, `ka_zna`, `dokazi_nastavak` | UI odabir igrača (spojeni Dvoboj); default/povijest = `ka_zna` |
| sjedalo | smallint | 0–3, nasumično dodijeljeno |
| plasman | smallint, null | 1–4; null dok partija traje |
| bodovi | smallint | Plasman + eliminacije + bonus |
| eliminacije | smallint | Koliko je protivnika izbacio |
| iskustvo | integer | XP stvarno dodijeljen za tu javnu partiju |
| nacin_ispadanja | enum, null | `ne_znam`, `istek`, `mrtva_slova`, `prekid`, `pobjednik`, `kaladont` |
| cekanje_ms | integer | Vrijeme provedeno u redu čekanja (za prosjek zadnjih 100 partija) |
| metrike_verzija | smallint, null | `1` = sažetak ispod je pouzdano spremljen; `null` = nepoznato (starije igre), nikad ne znači 0 |
| prihvacene_rijeci | integer, null | Broj prihvaćenih riječi igrača u toj igri |
| trajanje_prihvacenih_ms | bigint, null | Zbroj serverski izmjerenih trajanja prihvaćenih poteza |
| najduzi_niz_rijeci | integer, null | Najduži niz prihvaćenih riječi u igri (prekida ga odbijena riječ) |
| najduza_rijec | text, null | Najduža prihvaćena riječ u igri; `null` ako nema prihvaćenih riječi |
| najduza_rijec_grafemi | integer, null | Duljina najduže riječi u grafemima (`grafemi()`) |

Sažetak se upisuje samo za javne igre, u istoj transakciji kao konačni rezultat. CHECK `chk_sudionici_metrike_v1` jamči konzistentnost kad je `metrike_verzija = 1`. Izvor je za vremenske ljestvice (vidi `docs/09-brainstorm/Kaladont-ljestvice-specifikacija-agentu.md`).

## obracuni_partija

Trajni idempotency zapis završnih obračuna. Jedinstveni ključ `(partija_id, vrsta)` sprečava da retry ili konkurentni poziv ponovno primijeni isti obračun. Javni završetak upisuje `javna_partija`; privatna soba upisuje `privatna_gamifikacija` uz red u `partije` (bez javnog `plasman`/`bodovi`). Vremenske ljestvice i top riječi isključuju partije s `privatna_gamifikacija`.

| Stupac | Tip | Opis |
|---|---|---|
| partija_id | uuid | Identitet partije (javne i privatne imaju red u `partije`; stupac nije FK radi fleksibilnosti claima) |
| vrsta | enum: `javna_partija`, `privatna_gamifikacija` | Deduplikacijski namespace obračuna |
| stvoren | timestamptz | Vrijeme prvog uspješnog claima |

## potezi

Potpuna povijest — pogoni prikaz povijesti, prijave grešaka i buduće analize.

| Stupac | Tip | Opis |
|---|---|---|
| id | bigint PK (identity) | |
| partija_id | uuid FK | indeksirano |
| runda | smallint | Raste nakon svake eliminacije |
| redni_broj | smallint | Redoslijed unutar partije |
| igrac_id | uuid FK, null | null = sustavski potez ako ga bude u budućnosti; Kaladont više ne stvara sustavski potez |
| vrsta | enum: `rijec`, `ne_znam`, `istek`, `prekid`, `auto_kraj`, `kaladont`, `sustav_rijec` | `auto_kraj` = eliminacija mrtvim slovima; `kaladont` = eliminacija posebnim pravilom; `sustav_rijec` je rezervirano za budući sustavski potez |
| rijec | text, null | Samo za vrstu `rijec` |
| trazena_slova | text, null | Dva grafema koja su vrijedila za ovaj potez |
| trajanje_ms | integer | Vrijeme razmišljanja (i signal za detekciju botova) |
| vrijeme | timestamptz | |

Neuspjeli pokušaji (odbijene riječi) se **ne** zapisuju u `potezi` — samo prolaze kroz validaciju; brojač odbijenih po potezu može se dodati kasnije bude li potreban.

Jedinstveni indeks: `(partija_id, redni_broj)` za dohvat, redoslijed i idempotentan ponovni upis iste povijesti poteza.

## rijeci

| Stupac | Tip | Opis |
|---|---|---|
| rijec | text PK | Mala slova, s dijakriticima |
| prva_dva | text | Prva dva **grafema** (predizračunato pri uvozu) |
| zadnja_dva | text | Zadnja dva **grafema** |
| vrste | text[] | Kategorije oblika (imenica, glagol, pridjev…) — oblik može imati više ([ADR-013](odluke/013-sve-vrste-rijeci-leksemske-grupe.md)) |
| grupe | text[] | Leksemske grupe `vrsta:lema[:stupanj]` — potrošnja ponavljanja u partiji |
| frekvencija | integer | Iz hrWaC korpusa (informativno) |
| aktivna | boolean | Soft-delete: uklonjene riječi ostaju radi povijesti |
| dodana | timestamptz | |
| napomena | text, null | Npr. „iznimka digrafa", „dodana iz prijave #12" |

Indeksi: `(prva_dva) WHERE aktivna` (traženje nastavaka), `(zadnja_dva) WHERE aktivna` (analiza klopki).

## prijave

| Stupac | Tip | Opis |
|---|---|---|
| id | integer PK (identity) | |
| partija_id | uuid FK | Prijava uvijek referencira partiju |
| potez_id | bigint FK, null | Točan potez na kojem je uočena greška |
| igrac_id | uuid FK | Tko prijavljuje |
| poruka | text | Slobodan opis igrača |
| status | enum: `nova`, `pregledana`, `rijesena` | |
| vrijeme | timestamptz | |
| rijesio_id | uuid FK, null | Admin |
| napomena_admina | text, null | |

Prijava ne nosi snapshot — **povijest partije već je trajna** u `potezi`, pa admin pregledava stvarne podatke.

## izmjene_rjecnika

Revizijski trag **ručnih** promjena rječnika. Masovni uvoz se ne bilježi ovdje (milijun redaka bez informacijske vrijednosti — ADR-013) nego sažetkom u izvještaju uvoza.

| Stupac | Tip | Opis |
|---|---|---|
| id | integer PK (identity) | |
| rijec | text | |
| akcija | enum: `dodana`, `uklonjena`, `vracena` | |
| razlog | text | |
| prijava_id | integer FK, null | Ako je izmjena potekla iz prijave |
| admin_id | uuid FK, null | null = skripta uvoza |
| vrijeme | timestamptz | |

## sanducic_poruke / sanducic_prekretnice

Trajni mailbox ljudskog igrača (gost i registrirani). `sanducic_poruke` drži tip, tipizirani `podaci` (snapshot), `deduplikacijski_kljuc`, `procitano_at` i `najavljeno_at`. Jedinstvenost `(igrac_id, deduplikacijski_kljuc)`. Po igraču ostaje najviše 20 najnovijih poruka; starije od 3 dana i višak iznad limita hard-brišu se pri upisu i periodički. `sanducic_prekretnice` bilježi potrošene pragove (prva igra, XP razine, zvjezdice, kolekcija, `forma_10:{mod}:{prag}`, `gost_sazetak:{prag}`, claim `dovrsena:{tip}:{id}`) bez poplave povijesne pošte pri uključivanju.

## misije_gost_metrici / misije_migracije_gosta

`misije_gost_metrici` čuva pune `MetrikeMisijaIgre` gostujuće javne igre, treninga ili izazova. Jedinstveno po `(igrac_id, kontekst_izvora, izvor_id)`. To je jedini autoritet migracije nakon registracije. `misije_migracije_gosta` je receipt (`igrac_id` PK) za idempotentni `POST /api/misije/migriraj-gosta`. Obje tablice imaju `ON DELETE CASCADE` na `igrac_id`; brisanje računa ih briše i eksplicitno. Metrike starije od 21 dan i zapisi neaktivnih gostiju (≥ 30 dana) čiste se periodički. Nakon uspješne migracije iskorištene metrike se brišu, receipt ostaje.

## pokusaji_izazova / zavrseci_izazova / nagrade_milestone_izazova

`pokusaji_izazova` drži jedan pokušaj igrača. `zavrseci_izazova` je jedinstveni prvi uspjeh po `(igrac_id, challenge_id)` s nominalnim i dodijeljenim XP-om. `nagrade_milestone_izazova` je jedinstvena po `(igrac_id, prag)` za pragove 15/30/45/60; stupci `nominal_xp` i `awarded_xp` čuvaju bonus. Brisanje igrača kaskadno briše retke. `GET /api/izazovi` ove tablice samo čita.

## zavrseci_dnevnog_izazova / dnevni_ciljevi_treninga

`zavrseci_dnevnog_izazova` je unique po `(igrac_id, lokalni_datum)` za Izazov dana. Gost red ima `nominal_xp = 0`; registracija istog id-a ažurira red na 200 XP (`migrirano_u`). `attempt_id` ima `ON DELETE CASCADE` na pokušaj. Soft-delete računa i čišćenje gostiju brišu dnevne retke **prije** `pokusaji_izazova`. `dnevni_ciljevi_treninga` je unique po `(igrac_id, lokalni_datum)` za +50 XP. Brojač `napredak_dostignuca_igraca.dnevni_izazovi_zavrseni` raste samo na prvom insertu dnevnog završetka.

## Izvedeni podaci (bez tablica)

- **Mrtvi parovi:** izvode se pri učitavanju rječnika u memoriju (kombinacije bez riječi) — ne pohranjuju se.
- **Prosjek čekanja zadnjih 100 partija:** upit nad `sudionici_partije.cekanje_ms` za zadnjih 100 završenih partija; keširano u memoriji poslužitelja, osvježava se pri svakom početku partije.
- **Rang:** računa se pri prikazu iz agregata (`bodovi_ukupno / odigrane`), nikad se ne pohranjuje — promjena pragova ne traži migraciju.
- **Border:** izveden 1:1 iz trenutnog ranga (vidi [vizualni-identitet.md](../05-ux-ui/vizualni-identitet.md#avatari-i-borderi)); nema vlastiti stupac, korisnik ga ne bira.
- **Top riječi:** `GET /rijeci/top` koristi lokalni TTL cache od 30 sekundi za top 100 rezultata. Broje se samo potezi `vrsta = rijec` koje je odigrao čovjek (`igraci.upravljac = covjek`) u završenoj partiji bez `privatna_gamifikacija`. Odgovor vraća riječ i broj upotreba (UI: broj ponavljanja); mjesto je samo redoslijed u listi. Cache je procesni i ponovno se puni nakon isteka.
- **Najopasnije riječi:** tablica `eliminacije_po_rijeci` bilježi potvrđene eliminacije s uzročnom odigranom riječi (javna, privatna, trening i izazov; bez tutoriala i bez sistemskih riječi; bez FK na `partije`). `GET /rijeci/najopasnije` agregira aktivne riječi s ≥ 3 eliminacije (TTL cache ranga 30 s + invalidacija pri izmjeni rječnika i pri admin izmjeni objašnjenja). Svaka stavka vraća `objasnjenje: string | null`.
- **Objašnjenja riječi:** tablica `objasnjenja_rijeci` (`rijec` PK, `objasnjenje` 1–400 znakova, `izvor` `llm_nacrt` \| `admin`, `azurirano_u`, `azurirao_igrac_id` FK `ON DELETE SET NULL`). CHECK oblika riječi = `DOPUSTENA_SLOVA_RIJECI_SQL` nakon `lower(rijec)`, isto kao `jeDopustenOblikRijeci`. Nema FK na `rijeci`. Migracija `0097` seeda 100 LLM nacrta s `ON CONFLICT DO NOTHING` da ne pregazi admin izmjene. Admin može dodavati, pretraživati i uređivati objašnjenja i za riječi koje trenutno nisu u top 100.
- **Nagrade za riječi:** server nakon prihvaćene riječi računa frekvencijski tier (`0`, `1–9`, `10–99`) i tier duljine (`10–11`, `12–14`, `15+` grafema). Jedan potez može imati oba svojstva, ali emitira samo jedan efekt; tekst navodi oba razloga. Ista leksemska grupa nagrađuje se najviše jednom u životu igrača, uključujući privatne sobe.
- **Otključane grupe:** `otkljucane_grupe_igraca` je trajni jedinstveni skup `(igrac_id, grupa)` s tierom. Učitava se na početku svake partije i sprečava ponovno dobivanje iste nagrade u kasnijim partijama.
- **Javni profil:** samo registrirani igrači imaju javni read-only profil. Ljestvica i završni sažetak smiju voditi na profil; lobby i aktivni stol ne prikazuju linkove na profile. Javni odgovor ne sadrži email ni podatke za autentikaciju.

`sudionici_partije` ima dodatni indeks `(igrac_id, partija_id)` za paginiranu povijest partija po igraču. Primarni ključ `(partija_id, igrac_id)` ostaje zbog upisa i dohvaćanja sudionika poznate partije; ne zamjenjuje indeks s `igrac_id` kao prvim stupcem.

Otključane riječi dohvaćaju se po kategoriji uz server-side limit od 200 riječi po kategoriji; endpoint poteza koristi cursor i limit (najviše 500 po stranici) te vraća `sljedeciCursor` i `imaJos`.

Za velike kolekcije API koristi opaque cursor paginaciju: povijest igrača po `(partije.pocetak,
partija_id)`, poteze po `(redni_broj, potez_id)`, a otključane riječi po `rijec`. `OFFSET` i ukupni
`COUNT(*)` nisu dio novog paginiranog ugovora.
