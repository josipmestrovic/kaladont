# AGENTS.md — Kaladont

Trajne upute za AI agente u repozitoriju. Kaladont razvija jedan autor, serijski: u svakom trenutku samo jedan aktivni razvojni PR, jedna radna grana i jedan pripadajući worktree. Rad se odvija commit po commit, uz dogovorene GitHub kontrolne točke. Korisnik odobrava opseg, push prema dogovoru, merge i objavu. Ovaj dokument ne daje ovlast za izmjene produkcije. Konkretnije upute u poddirektorijima mogu propisati dodatna pravila.

## 1. Glavni workflow

### 1.0. Temeljno pravilo: jedan PR, jedna grana, jedan worktree

- **Worktree = glavni checkout:** "pripadajući worktree" u cijelom ovom dokumentu znači glavni checkout `C:\Users\Josip\Desktop\Projekti\Kaladont`. Rad se odvija u njemu, a grane se mijenjaju naredbom `git switch`. Novi git worktree (`git worktree add`) ne otvarati, osim ako Josip to izričito zatraži: novi worktree nema `node_modules` ni `.env`, pa svaki prelazak traži puni `pnpm install` i hladni start Vitea. Zaostale worktreeje ne koristiti kao radno mjesto aktivnog PR-a.

**U svakom trenutku radi se samo na jednom PR-u.** Nema paralelnog razvoja. PR služi za pregled s korisnikom i ChatGPT-om, Bugbot review i GitHub CI, a ne za koordinaciju više razvojnih timova. Ovo pravilo vrijedi za sve razine kompleksnosti, uključujući quick fix.

- **Prije svakog zadatka i nakon nastavka sesije:** provjeriti `git worktree list`, `git rev-parse --show-toplevel`, `git branch --show-current`, `git status --short --branch` i status aktivnog PR-a na GitHubu (ako je pristup dostupan). Utvrditi da se lokalna grana, worktree i head grana PR-a podudaraju. Ne pretpostavljati da je trenutačno otvoreni direktorij ispravan.
- **Dok PR traje:** koristiti isključivo njegovu postojeću radnu granu i pripadajući worktree. Svi commitovi, popravci CI-ja i Bugbota te međukontrolne točke ostaju u istom PR-u. Ne stvarati dodatne grane, worktreeje ni PR-ove; ne prebacivati se na `main` radi implementacije. Ne osvježavati bazu usred razvoja samostalnim mergeom ili rebaseom `main` grane.
- **Novi zadatak izvan opsega:** može se evidentirati kao issue ili planirati za kasnije, ali se ne implementira paralelno. Ako ga korisnik izričito uključi u trenutačni PR, nastaviti u istoj grani i worktreeju.
- **Završetak aktivnog PR-a:** potvrditi završni zeleni CI, aktualni Bugbot review bez blokirajućih nalaza i merge na `main` uz odobrenje korisnika. Tek nakon potvrđenog mergea smije započeti implementacija sljedećeg PR-a. Zatvaranje bez mergea nije redovan završetak; napuštanje PR-a zahtijeva izričitu odluku korisnika.
- **Početak novog PR-a:** provjeriti da nema prethodnog aktivnog razvojnog PR-a, pokrenuti `git fetch origin`, provjeriti aktualni `origin/main` i novu radnu granu stvoriti izravno iz te svježe revizije. Ne koristiti stari lokalni `main`, prethodnu feature granu ili zaostali worktree kao bazu. Novi PR uvijek cilja `main` i otvara se kao draft. Koristiti samo glavni checkout za novi PR (`git switch`), ne novi worktree.
- **Prije commita i pusha:** ponovno provjeriti radni direktorij, granu i pripadnost aktivnom PR-u; pregledati diff i odredišnu udaljenu granu. Nikad ne commitati ili pushati na pogrešnu granu, iz pogrešnog worktreeja ili izravno na `main`.
- **Ako postoji neslaganje:** stati prije izmjene koda, commita ili pusha. Prijaviti očekivani i stvarni PR, granu, putanju worktreeja i lokalne promjene. Ako status PR-a nije moguće potvrditi, tražiti potvrdu korisnika. Ne premještati promjene, resetirati grane, stashati ili brisati worktreeje radi automatskog usklađivanja. Stare grane/worktreeje čistiti samo prema dogovoru, nakon provjere da nemaju nesačuvani rad.

### 1.0a. Lokalni `pnpm dev` uvijek na aktivnoj razvojnoj grani

Agent diže i održava lokalni razvojni server. Cilj: korisnik lokalno uvijek vidi aktivni PR i najnovije promjene, bez ručnog pogađanja worktreeja.

- **Jedan razvojni `pnpm dev`:** web + poslužitelj smiju biti dignuti samo iz glavnog checkouta aktivnog razvojnog PR-a / grane (§1.0), na aktualnom lokalnom HEAD-u (uključujući nesačuvane izmjene koje Vite/`tsx watch` prate).
- **Prije svakog `pnpm dev`:** potvrditi `git rev-parse --show-toplevel`, `git branch --show-current` i podudaranje s aktivnim PR-om. Pokretati isključivo iz glavnog checkouta. Nikad iz starog worktreeja, `main`, detached HEAD-a ili Cursor foldera koji nije glavni checkout.
- **Ako je server već dignut:** provjeriti cwd/PID u terminalima. Ako prati krivu granu, krivi worktree ili zastarjelu reviziju u odnosu na aktivni razvoj, zaustaviti taj `pnpm dev` i dignuti ga iz glavnog checkouta. To je dopušteno usklađivanje razvojnog servera, ne „zaustavljanje tuđih procesa”.
- **Ne dirati** PostgreSQL, sistemske servise, tuđe aplikacije ni izolirane testne servere radi ovoga.
- **Nakon usklađivanja** kratko javiti: grana, apsolutna putanja worktreeja, HEAD SHA i URL (npr. `http://localhost:5173/`).

### 1.0b. Cloud coding agenti

- Cloud coding agenti se pokreću s modelom `grok-4.7` i najjačim postavkama (`context: 500k`, `reasoning_effort: xhigh`), bez `fast` načina (`fast: false`).
- Cloud Agent okolina je u `.cursor/environment.json`. `baseInstall` instalira PostgreSQL 16, `install` radi `pnpm install --frozen-lockfile`, Playwright Chromium+WebKit, dummy `.env` / `.env.ci-local`, migracije i hrLex u `kaladont_dev`, a `start` na bootu diže PostgreSQL i ponovno primijeni migracije. Checkout na Cloud VM-u je `/workspace` ili `/agent/repos/kaladont`.
- `start` **ne** diže `pnpm dev`. Agent i dalje sam pokreće `pnpm dev` na aktivnoj grani prema §1.0a i javlja granu, putanju, SHA i URL.
- `start` radi detached. Prije DB rada pričekati `pg_isready` ili redak `Cloud Agent environment ready` u `/tmp/cursor/start-user/start-user.log`.
- Lokalne Cloud vrijednosti su dummy i samo na loopbacku: `kaladont` / `kaladont_dev` za razvoj, `kaladont_ci_local` za `pnpm ci:*`. Nikad staging, produkcija ni stvarne tajne.
- Na Cloud VM-u obični `pnpm test` nad `kaladont_dev` s punim hrLexom može pasti jer `izgradiPosluzitelj()` prelazi Vitest `hookTimeout` od 60 s. Automatizirane DB provjere i dalje idu kroz `pnpm ci:test` / `pnpm ci:e2e` s izoliranom bazom i `ci-fixture`.
- Windows ostaje primarna lokalna okolina. Cloud koraci ne mijenjaju §1.0, §1.0a ni Windows postupak u `docs/06-razvoj/postavljanje-okoline.md`.

### 1.0c. Obavezni Plan mode i revizija plana

Sav rad koji coding agent radi mora obavezno najprije ići u **Plan mode**: prvo plan, prije bilo kakvog koda. Asistent zatim revidira taj plan s **Grok Heavyjem** u pregledniku (`grok.com`) ako je Heavy pristupačan; ako nije, plan revidira sam. Implementacija u kodu kreće tek nakon odobrenja plana.

**Iznimka:** jedino ako se stvarno radi o banalnoj promjeni teksta (copy) ili banalnog CSS-a, rad ne mora ići kroz Plan mode.

### 1.1. Kompleksnost zadatka i način rada

Količina analize i planiranja mora biti proporcionalna kompleksnosti, neizvjesnosti i riziku zadatka. Korisnik i ChatGPT pri pripremi uputa određuju početni način rada; agent može predložiti promjenu razine.

| Razina | Vrsta zadatka | Način rada |
| --- | --- | --- |
| L1 | Jasna, mala i niskorizična izmjena (tekst, CSS, ikona, poznati quick fix) | Plan → Agent; banalni copy ili banalni CSS smije izravno u Agent |
| L2 | Poznat cilj, ali izvedbu treba razraditi (nova funkcionalnost, redizajn, složeniji fix) | Plan → Agent |
| L3 | Kompleksna, rizična ili nedovoljno istražena izmjena (gameplay, timeri, botovi, baza, autentifikacija) | Ask → Plan → Agent |

**Načini rada:**

- **Ask:** Istražiti postojeći kod, ponašanje, uzroke, ovisnosti i rizike. Vratiti potvrđene nalaze, otvorena pitanja i opcije s prednostima, nedostacima i preporukom. Ne mijenjati kod, ne commitati i ne pushati.
- **Plan:** Na temelju dostupnog konteksta razraditi tehničku izvedbu, zahvaćene datoteke, logičke commitove, kriterije prihvaćanja, minimalne lokalne provjere i kontrolne točke. Ne implementirati, commitati ni pushati prije odobrenja.
- **Agent:** Implementirati samo odobrenu cjelinu, provesti minimalne relevantne lokalne provjere, commitati i pushati prema dogovoru, izvijestiti i stati.

**Pravila prijelaza:**

- Korisnik odobrava prijelaz u sljedeću fazu. Izravno u implementaciju, bez Plan moda, smije samo banalna promjena teksta (copy) ili banalnog CSS-a (§1.0c).
- Nalaze iz Ask faze vratiti korisniku za raspravu u izvornom ChatGPT razgovoru; odobrene odluke prenijeti u Plan, a odobreni plan u Agent. Ne ponavljati već završenu analizu ili planiranje.
- Ako se pojavi neočekivana kompleksnost, rizik ili potreba za širenjem opsega, stati, obrazložiti i predložiti prelazak na višu razinu. Ne prelaziti samostalno.
- Razina PR-a ne određuje automatski razinu svakog commita. Jednostavan commit unutar L3 PR-a može ići izravno u Agent ako su analiza, plan i opseg već odobreni.
- Sve razine podliježu pravilima draft PR-a, kontrolnim točkama, CI-ju, Bugbotu i objavi. L1 nije iznimka od završne kontrole.
- Pri predaji zadatka navesti, kada je primjenjivo: razinu (L1/L2/L3), način rada (Ask/Plan/Agent), PR/granu/worktree, trenutačnu cjelinu, je li kontrolna točka, zadatak i ograničenja. Za quick fix dovoljna je kratka jasna uputa.

### 1.2. Brainstorm i plan PR-a

- Rad započinje GitHub issueom ili brainstormom korisnika s ChatGPT-om. U ovoj fazi nema implementacije.
- Definirati problem, postojeće i željeno ponašanje, rubne slučajeve, opseg i kriterije prihvaćanja. Provjeriti stvarni kod.
- Za L2/L3 prije implementacije podijeliti PR na logičke commitove, navesti njihov redoslijed, rizike, ciljane provjere i predložene međukontrolne točke. Za L1 vrijedi §1.0c: Plan mode i revizija plana, osim banalnog copyja ili banalnog CSS-a. Završna kontrola uvijek je obvezna.
- Korisnik odobrava opseg i, kada je potreban, plan. Ako je plan već dogovoren u issueu ili uputama iz ChatGPT-a, ne izrađivati novi paralelni plan niti širiti opseg.

### 1.3. Razvoj (Agent / Draft)

- Jedan aktivni PR po smislenoj cjelini, bez paralelnog razvoja. Za novi PR krenuti iz svježeg `origin/main` tek nakon završetka prethodnog PR-a; za postojeći nastaviti isključivo u njegovoj grani i worktreeju prema §1.0.
- Svaki novi PR otvoriti kao draft. Draft je zadano stanje tijekom razvoja.
- Implementirati samo trenutačno odobreni commit ili jasno odobreni zadatak nakon §1.0c. Pregledati diff, pokrenuti samo smislene kratke lokalne provjere prema §2 i commitati.
- Push prema dogovoru, bez obveznog čekanja punog CI-ja ili Bugbota tijekom draft razvoja. Ne pushati svaku sitnu izmjenu.
- Nakon cjeline dati kratak izvještaj prema §5 i stati. Korisnik nastavlja planiranje i pregled u istom ChatGPT razgovoru. Ne prelaziti samostalno na sljedeći commit, osim ako je korisnik izričito odobrio više cjelina zajedno.
- Ne dodavati nove funkcionalnosti, refaktore, ovisnosti ili testove izvan odobrenog opsega. Predložiti ih odvojeno uz razlog, prednosti, nedostatke, trošak održavanja i preporuku.

### 1.3a. Ručni pregled pojedinačnih commitova

Ako je dogovoren serijski razvoj commit po commit, agent nakon svakog dovršenog logičkog commita izvršava push na postojeću radnu granu, dostavlja SHA i izvještaj te zaustavlja implementaciju.

Korisnik i ChatGPT pregledavaju pushani diff prije odobrenja sljedećeg commita. Eventualne korekcije izvršavaju se unutar iste razvojne cjeline i istog PR-a.

Ručni pregled pojedinačnog commita nije formalna CI/Bugbot kontrolna točka. PR ostaje draft, a puni CI i Bugbot pokreću se isključivo na unaprijed dogovorenim kontrolnim točkama.

### 1.4. Kontrolne točke (CI + Bugbot)

Kontrolna točka dolazi nakon dogovorene skupine commitova ili na kraju cijelog PR-a. Ne otvarati review nakon svakog commita.

1. Dovršiti odobrenu cjelinu, pregledati diff i pushati aktualni HEAD prema dogovoru.
2. Označiti PR kao Ready for review i provjeriti da su se puni GitHub CI i Bugbot pokrenuli za aktualnu reviziju. Na kraju odobrenog opsega ne čekati dodatno odobrenje samo za Ready.
3. Pričekati relevantne rezultate. Pregledati CI logove, artefakte i Bugbot nalaze za aktualni head SHA i odgovarajući PR merge SHA. Stari zeleni rezultati ili neutralni Bugbot status nisu dokaz prolaza.
4. Prikupiti nalaze u jednu turu: potvrđene greške, povezane simptome, flaky/infrastrukturne probleme, neutemeljene nalaze i prijedloge izvan opsega.
5. Popraviti potvrđene greške unutar odobrenog opsega. Za proširenje opsega tražiti odobrenje. Commitati popravke i napraviti jedan grupirani push, ostavljajući PR u Ready stanju.
6. Ponoviti pregled za novi SHA. Ne zatvarati nalaze bez obrazloženja i dokaza. Za potvrđeni prolazni infrastrukturni problem dopušten je ograničen rerun neuspjelih jobova istog SHA-a; kod ponavljajućeg pada ili nedostupnog reviewa prijaviti blokadu.
7. Kontrolna točka prolazi tek kada je obvezni CI zelen, Bugbot pregled aktualan i nema neriješenih blokirajućih nalaza. Evidentirati odobrene iznimke. Nakon međukontrole vratiti PR u draft i stati do upute za nastavak. Nakon završne kontrole ostaviti PR Ready i čekati odobrenje mergea.

Draft bi trebao preskakati skupe GitHub jobove i automatski Bugbot review. Kratka provjera draft statusa je dopuštena, ali nije dokaz prolaza. Stvarno ponašanje određuje aktualna konfiguracija; ne tvrditi da se provjere preskaču ako to nije potvrđeno. Ne raditi prazne commitove radi pokretanja reviewa.

Ako agent nema pristup GitHub statusima ili logovima, mora to jasno prijaviti, a ne pretpostaviti prolaz.

### 1.5. Merge, staging i produkcija

- Merge na `main` samo nakon završne kontrole aktualne revizije i eksplicitnog odobrenja korisnika. Ne zaobilaziti granske zaštite. Potvrditi merge prije početka implementacije sljedećeg PR-a prema §1.0.
- Nakon mergea slijedi deploy na staging prema postojećoj proceduri, pa QA relevantnih funkcionalnosti i regresija (desktop/mobitel prema opsegu).
- Produkcijski deploy tek nakon potvrđenog staging testiranja i eksplicitnog odobrenja korisnika. Ako staging otkrije problem, prijaviti ga i dogovoriti popravak prije produkcije.
- Ne tvrditi da je ručno testiran browser, mobitel ili staging ako nije.

### 1.6. Povezivanje i zatvaranje issueova

U opis PR-a za svaki issue koji će biti u potpunosti riješen dodati zaseban `Closes #BROJ`. Za djelomično riješene issueove, povezane zadatke i zadatke koji zahtijevaju dodatnu ručnu verifikaciju koristiti `Refs #BROJ`.

Prije završne kontrolne točke provjeriti odgovaraju li navedeni issueovi stvarno implementiranom opsegu.

Nakon mergea provjeriti jesu li pripadajući issueovi ispravno zatvoreni. Issueove koji zahtijevaju staging QA ne zatvarati prije potvrde kriterija prihvaćanja.

## 2. Testiranje: lokalno minimalno, GitHub potpuno

- Lokalno pokretati samo najkraće relevantne provjere: ciljani paketni Vitest / `node:test` bez baze ili kratku provjeru zahvaćenog koda kad ima smisla. Ne vrtjeti testove cijelog paketa ili suitea „za svaki slučaj”.
- Ako nema korisne kratke provjere, navesti što nije pokrenuto. Puni GitHub CI i Bugbot na kontrolnim točkama su neovisna obvezna provjera.
- Lokalni `pnpm ci:*` (uključujući `ci:brzi`, `ci:test`, `ci:e2e`, `ci:lokalni`, `ci:puni`), Playwright/E2E i dulje provjere samo uz eksplicitno odobrenje korisnika. Za posebno rizičnu promjenu predložiti konkretan test, razlog, opseg i procijenjeni trošak vremena. Bez odobrenja ne pokretati.
- Kada je dulja provjera odobrena, koristiti najuži filter. E2E uvijek filtrirati osim ako je izričito odobren cijeli suite. Ponovno pokretanje samo prema odobrenju (npr. „popravi i ponovi”).
- Za testove s bazom koristiti isključivo izolirajuće CI naredbe uz prethodno odobrenje; ne pokretati obični `pnpm test` ili E2E iz neprovjerene okoline.
- Ne uklanjati testove, mijenjati očekivanja, dodavati `skip`, `only`, proizvoljne sleepove, timeoutove ili retry samo radi zelenog statusa. Nove testove i proširenja postojećih implementirati samo ako su u odobrenom planu.

## 3. Sigurnost repozitorija i lokalne okoline

- Prije rada pročitati `AGENTS.md`, relevantne Cursor rules, `README.md`, ADR-ove i potrebnu dokumentaciju iz `docs/README.md`. Stvarni kod ima prednost nad zastarjelom dokumentacijom.
- Kad asistentu ili botu treba pomoć, dublja analiza codebasea ili slično, koristi Grok Heavy u pregledniku (`grok.com`) ako je dostupan.
- Provjeriti aktivni PR, granu, worktree i lokalne promjene prema §1.0. Prije pusha pregledati diff, baznu granu i udaljene promjene (`git fetch`). Kod konflikta ili neočekivanih promjena stati. Ne prepisivati tuđi rad, resetirati granu, brisati nepoznate datoteke ili raditi force-push.
- Koristiti verzije Node.js, pnpm i PostgreSQL koje propisuje projekt. Instalacija: `pnpm install --frozen-lockfile`. Windows je primarna lokalna okolina; Docker/WSL nisu preduvjet aplikacijskih provjera.
- `pnpm dev` koristi razvojnu bazu i stvarni rječnik. Automatizirani lokalni CI koristi zasebnu privremenu testnu bazu i postojeći `ci-fixture`.
- **Nikad ne pokretati migracije, fixture, integracijske ili destruktivne testove prema razvojnoj, staging ili produkcijskoj bazi.** Provjeriti `BAZA_URL` i `BAZA_URL_MIGRACIJE`. Ne koristiti Playwright fallback na `kaladont_dev`. Testna okolina ne smije naslijediti stvarne tajne ni vanjske servise.
- Ne zaustavljati PostgreSQL, tuđe procese ni izolirane testne servere. Iznimka: lokalni razvojni `pnpm dev` smije se zaustaviti i ponovno dignuti radi usklađivanja s aktivnom razvojnom granom prema §1.0a. Testni serveri moraju biti izolirani i koristiti slobodne portove. Ne mijenjati sistemske postavke, virtualizaciju, globalne alate ili stvarne DB korisnike bez odobrenja.
- Ne commitati `.env`, tajne, privremene baze, traceove ni testne izvještaje.
- Svaka izmjena AGENTS.md mora odmah ići u commit na trenutnoj radnoj grani; necommitana lokalna izmjena AGENTS.md nije dopuštena.

## 4. Projektni standardi

- Komunikacija, dokumentacija, UI, nazivi testova, novi projektni identifikatori i komentari u pravilu su na hrvatskom. Standardni tehnički identifikatori, vanjski API-ji, biblioteke, protokoli i Git konvencije ostaju u izvornom obliku.
- Commit poruke: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:` + jasan hrvatski opis.
- Poštovati postojeću arhitekturu: `aplikacije/web`, `aplikacije/posluzitelj`, `paketi/zajednicko`, `e2e`, `skripte`, `docs`. Koristiti postojeće komponente, obrasce i zajedničke tipove; ne duplicirati pravila.
- Poslužitelj je autoritet za stanje igre, tajmere, završetak, nagrade i trajni napredak. Klijent prikazuje potvrđeno stanje; ponovljeni događaji i retry moraju ostati idempotentni.
- Kod gameplay promjena uzeti u obzir Brzu igru, Trening, Privatne sobe i Izazove, njihove posebnosti i relevantne rubne slučajeve.
- Bez masovnog formatiranja, preimenovanja, nepotrebnih ovisnosti i refaktora izvan zadatka.

## 5. Izvještavanje i predaja sljedeće cjeline

Nakon svakog commita sažeto navesti:

- što je napravljeno i koje su ključne datoteke promijenjene;
- što je stvarno testirano (naredbe, rezultat, broj testova i trajanje ako su poznati), a što nije;
- commit SHA, granu/PR, apsolutnu putanju worktreeja, je li pushano i je li PR draft ili Ready;
- eventualne rizike, blokade, odstupanja i prijedlog sljedećeg commita ili kontrolne točke.

Na kontrolnoj točki dodatno navesti CI i Bugbot status za točnu reviziju, nalaze i njihove popravke, neriješene rizike te je li kontrola prošla. Razlikovati `PROŠLO`, `PALO`, `BLOKIRANO`, `NIJE POKRENUTO` i `NIJE PRIMJENJIVO`. Izvještaj neka bude dovoljno jasan da ga korisnik može prenijeti u isti ChatGPT razgovor bez ponovne analize cijelog projekta.

Na kraju svakog PR-a, u opisu PR-a, agent mora dokumentirati: (a) donesene odluke i (b) konkretne korake kako testirati promjenu, uključujući kako napraviti `git revert` pojedinog dijela kad je relevantno (navesti SHA ili redoslijed commita i što revert vraća).

**Knjigovodstvo dokumentacije:** Na kraju svakog PR-a agent mora provjeriti i uskladiti relevantnu dokumentaciju (`README.md`, `AGENTS.md`, `docs/**` te javne opise poput `llms.txt` / in-app pravila ako su zahvaćeni) da bude u skladu s implementiranim kodom. U opisu PR-a navesti koje su dokumentacijske datoteke ažurirane ili potvrditi da su provjerene i da ne zahtijevaju izmjene. Dokumentacija mora točno odražavati trenutno ponašanje koda.

## 6. Dokumentacija

- [Kazalo](docs/README.md)
- [Lokalna okolina](docs/06-razvoj/postavljanje-okoline.md)
- [Testiranje i CI naredbe](docs/06-razvoj/testiranje.md)
- [CI/CD](docs/07-operacije/ci-cd.md)
- [Pravila igre](docs/02-pravila-igre/pravila-igre.md)
- Cloud Agent okolina: `.cursor/environment.json`

Aktualni kod i `.github/workflows/ci.yml` određuju stvarno tehničko ponašanje; odobrene produktne odluke određuju cilj. Ako se razlikuju, prijaviti razliku i predložiti ciljanu korekciju. Nove operativne naredbe dokumentirati uz implementaciju.
