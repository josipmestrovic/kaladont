# Dokumentacija projekta Kaladont

Kaladont je hrvatska višeigračka igra riječi na domeni **kaladont.hr**. Ova dokumentacija je izvor istine za pravila, arhitekturu i operativne postupke; usklađuje se s kodom kako se projekt razvija.

## Kako čitati

Folderi su numerirani redoslijedom čitanja. Novi suradnik kreće od `01-proizvod` i `02-pravila-igre`; developer koji ulazi u kod treba još `03-arhitektura` i `06-razvoj`.

## Kazalo

### 01 — Proizvod

| Dokument                                               | Sadržaj                           |
| ------------------------------------------------------ | --------------------------------- |
| [vizija-proizvoda.md](01-proizvod/vizija-proizvoda.md) | Što gradimo, za koga i zašto      |
| [opseg-mvp.md](01-proizvod/opseg-mvp.md)               | Što ulazi u MVP, a što svjesno ne |
| [metrike-uspjeha.md](01-proizvod/metrike-uspjeha.md)   | KPI-jevi i način mjerenja         |

### 02 — Pravila igre

| Dokument                                                         | Sadržaj                                      |
| ---------------------------------------------------------------- | -------------------------------------------- |
| [pravila-igre.md](02-pravila-igre/pravila-igre.md)               | Službena pravila digitalne verzije           |
| [botovi.md](02-pravila-igre/botovi.md)                           | Popuna javnog reda, ponašanje botova i Trening |
| [digrafi-i-grafemi.md](02-pravila-igre/digrafi-i-grafemi.md)     | nj/lj/dž kao jedno slovo, iznimke, algoritam |
| [bodovanje-i-rangovi.md](02-pravila-igre/bodovanje-i-rangovi.md) | Bodovi, rang-ljestvica, kalibracija          |
| [rubni-slucajevi.md](02-pravila-igre/rubni-slucajevi.md)         | Katalog svih rubnih slučajeva s odlukama     |
| [izazovi.md](02-pravila-igre/izazovi.md)                         | Katalog, otključavanje i milestone nagrade  |

### 03 — Arhitektura

| Dokument                                                              | Sadržaj                                  |
| --------------------------------------------------------------------- | ---------------------------------------- |
| [pregled-arhitekture.md](03-arhitektura/pregled-arhitekture.md)       | Komponente sustava i tijek podataka      |
| [model-podataka.md](03-arhitektura/model-podataka.md)                 | Sve tablice baze s opisima               |
| [protokol-poruka.md](03-arhitektura/protokol-poruka.md)               | Socket.IO događaji klijent ↔ poslužitelj |
| [zivotni-ciklus-partije.md](03-arhitektura/zivotni-ciklus-partije.md) | Dijagram stanja partije                  |
| [http-rute.md](03-arhitektura/http-rute.md)                           | Razdvajanje poslovnog API-ja i URL-ova stranica |
| [odluke/](03-arhitektura/odluke/README.md)                            | Zapisi arhitektonskih odluka (ADR)       |

### 04 — Rječnik

| Dokument                                                    | Sadržaj                                |
| ----------------------------------------------------------- | -------------------------------------- |
| [izvor-i-licenca.md](04-rjecnik/izvor-i-licenca.md)         | hrLex, CC BY-SA 4.0, obveze atribucije |
| [uvoz-rjecnika.md](04-rjecnik/uvoz-rjecnika.md)             | Cjevovod uvoza riječi u bazu           |
| [odrzavanje-rjecnika.md](04-rjecnik/odrzavanje-rjecnika.md) | Prijave igrača i izmjene rječnika      |

### 05 — UX/UI

| Dokument                                                | Sadržaj                                   |
| ------------------------------------------------------- | ----------------------------------------- |
| [vizualni-identitet.md](05-ux-ui/vizualni-identitet.md) | Retro identitet, paleta, tipografija, ton |
| [tijek-korisnika.md](05-ux-ui/tijek-korisnika.md)       | Korisnički tokovi kroz aplikaciju         |
| [ekrani.md](05-ux-ui/ekrani.md)                         | Specifikacija svih ekrana                 |
| [komponente.md](05-ux-ui/komponente.md)                 | Inventar UI komponenti                    |
| [inventar-obavijesti.md](05-ux-ui/inventar-obavijesti.md) | Katalog igračkih popupova, toastova i obavijesti (#264) |
| [zvukovi.md](05-ux-ui/zvukovi.md)                       | UX ugovor za suptilne zvukove bez glazbe  |

### 06 — Razvoj

| Dokument                                                         | Sadržaj                            |
| ---------------------------------------------------------------- | ---------------------------------- |
| [postavljanje-okoline.md](06-razvoj/postavljanje-okoline.md)     | Od nule do pokrenutog localhosta; Cloud Agent okolina |
| [struktura-repozitorija.md](06-razvoj/struktura-repozitorija.md) | Monorepo raspored                  |
| [konvencije.md](06-razvoj/konvencije.md)                         | Jezik, imenovanje, commitovi, stil |
| [audio.md](06-razvoj/audio.md)                                   | Plan razvoja, asseti i testiranje zvukova |
| [inventura-odbrojavanja.md](06-razvoj/inventura-odbrojavanja.md) | Inventura timera i staging dijagnostika (#177) |
| [mobilni-fokus-dijagnostika.md](06-razvoj/mobilni-fokus-dijagnostika.md) | Opt-in dijagnostika mobilnog fokusa (#212) |
| [testiranje.md](06-razvoj/testiranje.md)                         | Što se testira i kako              |
| [pozadinski-kaladont.md](06-razvoj/pozadinski-kaladont.md)       | Generator i pravila pozadinskog fonda naslovnice |
| [botovi-v8-kontrolna-tocka.md](06-razvoj/botovi-v8-kontrolna-tocka.md) | V7 vs V8 mjerenje (fixture bench) |

### 07 — Operacije

Za prvu postavu kreni od **Operacije for dummies**. Ostali dokumenti u ovoj cjelini izvori su istine za pojedinu politiku ili runbook; početnički vodič ih povezuje u jedan redoslijed.

| Dokument                                                                        | Sadržaj                                                                                |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| [operacije-for-dummies.md](07-operacije/operacije-for-dummies.md)               | Linearni vodič od nule: preduvjeti, staging, produkcija, backup, održavanje i recovery |
| [objava-staginga-za-pocetnike.md](07-operacije/objava-staginga-za-pocetnike.md) | Svakodnevna staging objava: provjera, direktni push, migracija, test i rollback         |
| [release-shema.md](07-operacije/release-shema.md)                               | Identitet releasea, objava i izdanje (CalVer), staging checklist, promocija i rollback |
| [produkcija-i-objava.md](07-operacije/produkcija-i-objava.md)                   | Okruženja (staging/produkcija), Hetzner, Docker, Caddy, DNS                            |
| [dimenzioniranje-posluzitelja.md](07-operacije/dimenzioniranje-posluzitelja.md) | Procjena resursa i veličine servera po ulozi                                           |
| [ci-cd.md](07-operacije/ci-cd.md)                                               | GitHub Actions: CI, smoke test slike, staging, promocija digesta                       |
| [nadzor-i-dnevnici.md](07-operacije/nadzor-i-dnevnici.md)                       | Logovi, sigurnosne kopije, zdravlje sustava, alarmi                                    |
| [sigurnost-i-privatnost.md](07-operacije/sigurnost-i-privatnost.md)             | Zaštita, GDPR, rate limiting, izvršitelji obrade                                       |
| [vodic-postava-vps.md](07-operacije/vodic-postava-vps.md)                       | Početnički vodič: od praznog VPS-a do žive igre                                        |
| [vodic-postava-discourse.md](07-operacije/vodic-postava-discourse.md)           | Postava foruma na zasebnom VPS-u                                                       |
| [runbook-objava-i-rollback.md](07-operacije/runbook-objava-i-rollback.md)       | Postupak objave, izdanja, tihog ažuriranja i vraćanja unatrag                          |
| [auth-google-rollout.md](07-operacije/auth-google-rollout.md)                         | Google OAuth konfiguracija, C06 smoke matrica i rollback bez zaključavanja računa      |
| [izazov-staging-rollout.md](07-operacije/izazov-staging-rollout.md)             | Izazov: staging flag on, smoke checklist, rollback (produkcija off do lvl redesigna)   |
| [runbook-ssh-produkcija.md](07-operacije/runbook-ssh-produkcija.md)             | Svakodnevni SSH ulaz na produkcijski VPS (ključ, known_hosts, korisnik kaladont)      |
| [runbook-umami.md](07-operacije/runbook-umami.md)                               | Početničko uključivanje Umamija na istom prod VPS-u (bez novog servera)                |
| [runbook-backup-i-vracanje.md](07-operacije/runbook-backup-i-vracanje.md)       | Backup postupci i drill vraćanja                                                       |
| [incidentni-postupak.md](07-operacije/incidentni-postupak.md)                   | Što raditi kad nešto padne                                                             |
| [odrzavanje.md](07-operacije/odrzavanje.md)                                     | Dnevne/tjedne/mjesečne rutine održavanja                                               |

### 08 — Plan razvoja

| Dokument                                                                   | Sadržaj                                                     |
| -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| [faze-razvoja.md](08-plan-razvoja/faze-razvoja.md)                         | Faze 0–9 s kriterijima završetka                            |
| [zajednica-i-rani-pristup.md](08-plan-razvoja/zajednica-i-rani-pristup.md) | Forum, organsko lansiranje i mjerenje javnog ranog pristupa |
| [buduce-znacajke.md](08-plan-razvoja/buduce-znacajke.md)                   | Što dolazi nakon MVP-a                                      |

## Ključne brojke (brzi podsjetnik)

| Parametar                | Vrijednost                                                                |
| ------------------------ | ------------------------------------------------------------------------- |
| Igrača po partiji        | Dvoboj 2; Troboj 3; Četveroboj 4; privatna soba 2–8                      |
| Pravilnici               | Klasični, Dokaži nastavak, KA-zna                                         |
| Vrijeme po potezu        | javni formati 30 s; privatna soba 15 / 30 / 60 s ili bez tajmera          |
| Maksimum po igraču       | 7 (Četveroboj); 5 (Troboj); 1 (Dvoboj)                                    |
| Ljestvice ulaz           | 5 dnevno / 10 dulje, po formatu                                           |
| Kalibracija              | 10 javnih partija ukupno (rang + DNK; PR09/PR10)                          |
| Najviši rang             | Kaladont                                                                  |
