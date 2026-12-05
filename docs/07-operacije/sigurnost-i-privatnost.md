# Sigurnost i privatnost

## Socket zaštita

HTTP navigacije prema dokumentima stranica također su ograničene na 30 zahtjeva po IP-u u 60 sekundi. Limit se primjenjuje samo kada `Accept` traži `text/html`, pa učitavanje JavaScript, CSS, slikovnih i zvučnih asseta ne troši kvotu. Prekoračenje vraća HTTP `429` s `Retry-After: 60`.

HTTP rate limit ne štiti Socket.IO handshake ni događaje nakon spajanja. Poslužitelj zato primjenjuje ove početne limite:

| Limit | Zadano | Značenje |
|---|---:|---|
| Handshake po IP-u | 30 / 60 s | Pokušaji otvaranja nove Socket.IO veze; ne računa normalne evente |
| Aktivne socket veze | 1000 | Trenutno spojeni browseri/uređaji |
| Privatne sobe | 100 | Sobe koje postoje u memoriji |
| Aktivne partije | 500 | Partije čije stanje postoji u memoriji |
| Jedna soba po igraču | 1 | Igrač ne može stvarati novu sobu dok je član postojeće |
| Jedna aktivna partija po igraču | 1 | Igrač ne može ući u drugu partiju dok njegova traje |

`soba:*`, `red:*` i `partija:*` događaji ograničeni su po identitetu na najviše 30 poziva u 60 sekundi. Prekoračenje se odbacuje bez promjene stanja; cap sobe ili partije vraća strukturiranu grešku. Vrijednosti se mogu podesiti varijablama `SOCKET_*` u okruženju, a testovi ih mogu nadjačati kroz `OpcijePosluzitelja`.

## Voditelj obrade i kontakt

Voditelj obrade je **piši farmaceut, obrt za računalno programiranje, vl. Josip Meštrović**, Braće Radić 25, 31550 Bizovac, Hrvatska, OIB 21287408231, MBS 99294702. Za zahtjeve za brisanje, pristup ili ispravak podataka koristi se `info@kaladont.hr`.

> **Status:** aplikacijska pravila u ovom dokumentu jesu sigurnosni zahtjevi; dio je već implementiran, a infrastrukturne kontrole i produkcijske integracije još su ciljano stanje Faze 8. Prije servera provjeriti STOP listu u [Operacije for dummies](operacije-for-dummies.md). Operativni model definira [ADR-014](../03-arhitektura/odluke/014-operativni-model-mvp-a.md).

## Autentikacija i računi

- Lozinke: **argon2id** (memorijski tvrd), nikad u logovima; minimalna duljina 8 znakova bez glupih pravila kompleksnosti.
- Sesije: httpOnly + Secure + SameSite=Lax kolačić s nasumičnim tokenom čiji se hash provjerava u tablici `sesije`; Socket.IO handshake provjerava istu sesiju. Token se zbog postojeće kompatibilnosti šalje i kroz Bearer zaglavlje/Socket.IO handshake.
- Logout briše samo točnu trenutačnu sesiju i ne šalje zakašnjeli `Set-Cookie` koji bi mogao obrisati noviji identitet druge kartice. Klijent prelazi na gosta tek nakon 2xx odgovora i samo dok njegov očekivani token još vrijedi. Uspješan reset lozinke potroši jednokratni link (uključujući race), briše sve sesije računa i prekida aktivne Socket.IO veze. Promjena/dodavanje lozinke opoziva sve druge sesije, a legitimna trenutna sesija ostaje. Obje radnje atomski brišu `emailNaCekanju` i povećavaju credential-verziju; time postaje nevaljana aktivna potvrda promjene emaila, a verzija poništava stare recovery linkove. Potvrđena promjena emaila također povećava tu verziju. Ne pohranjujemo IP, user-agent ni druge podatke o uređaju.
- Gost identitet: opaque nasumični token u localStorageu, čiji se hash provjerava u tablici `sesije`; javni `igrac_id` nije pristupni token.
- HTTP oporavak nakon 401 veže se uz točan bearer token kojim je neuspjeli zahtjev poslan. Zakašnjeli odgovor starog gosta ne može obrisati noviji registrirani token iz iste ili druge kartice; greška bez izvornog tokena završava bez auth side-effecta.
- Prvi Socket.IO connect čeka validan gost/registrirani token. Sinkroni `dohvatiSocket()` smije stvoriti objekt, ali ga ne spaja dok bootstrap nije završio i auth payload nije ne-prazan; stari bootstrap ne smije prepisati noviju auth generaciju. Novi pokušaj eksplicitno otkazuje stari handshake, čisti privremene listenere i razrješava njegov promise čak i ako Socket.IO nije isporučio `disconnect`.
- Socket.IO handshake završno ponovno potvrđuje sesiju i vrstu igrača nakon svih async koraka, pa opoziv ili guest→registered konverzija ne može završiti za handshake koji je već u tijeku. Centralni opozivi odmah zatvaraju spojene veze i označavaju handshakeove na čekanju nakon logouta, linkinga, registracije, resetiranja lozinke te brisanja računa. Događaj opoziva nosi klijentsku auth generaciju, a oporavak smije obrisati samo isti još aktivni token; zakašnjeli odgovor zato ne briše noviji token druge auth tranzicije niti druge kartice. Prirodni istek ima zaseban točan timer; dodatna batch revalidacija svakih 5 s izvan obrade gameplay događaja hvata opozive iz drugog procesa ili izostavljene putove bez unošenja DB `await` u redoslijed Socket.IO poruka.
- Email onboarding: opozvani pending odmah gubi sirovi email, lozinku, confirmation token i provider subject. Do izvornog 24-satnog isteka ostaje samo HMAC-SHA256 email pseudonim uz resend vrijeme/broj, radi zaštite cooldowna i budžeta kroz promjenu metode ili restart toka; cleanup ih tada scrub-a. Start postavlja browser/pending cookieje tek nakon slanja confirmation emaila i završne provjere da je taj auth tok još aktivan, pa zakašnjeli HTTP odgovor ne vraća opozvane cookieje.
- Google OIDC: server prihvaća samo server-side Authorization Code flow (`openid email`). Trajni identifikator je Google `sub`; access token, refresh token, ID token, ime i slika se ne spremaju. Kratkotrajni linking handoff smije držati `sub`, verificirani email i `auth_time` najviše 5 min, a nakon consumea ih scrub-a. Provider identitet nastaje tek u finishu Google pendinga ili finalnom explicit linking handoffu.
- Web callback ne prenosi bearer u URL-u. `POST /api/racuni/auth/handoff` šalje se same-origin s HttpOnly cookiejem, a predani Google authorization URL mora imati produkcijski origin `https://accounts.google.com` (loopback OIDC dopušten je samo u lokalnom testu). Povratni put provjerava se istom zajedničkom allowlistom u `zajedničko` paketu na poslužitelju i klijentu.
- Pending status, potvrda i resend su cookie-only pozivi; finish i handoff zahtijevaju već postojeći bearer token i nikad ne stvaraju zamjenski gost ako je izvorni identitet nestao.
- Uspješan login, legacy registracija, zajednički finish i Google handoff primjenjuju novu sesiju samo ako bearer poslan tim zahtjevom još odgovara trenutačnom localStorage tokenu. Zakašnjeli odgovor ne može pregaziti noviji identitet druge kartice.
- Ako je HTTP odgovor već postavio HttpOnly cookie prije nego što korelacija otkrije drugi identitet, isti zakašnjeli sesijski token se opoziva namjenskim token-specific endpointom. Cleanup nikad ne šalje `Set-Cookie`, pa njegov odgovor ne može obrisati noviji cookie koji se pojavio dok je zahtjev putovao. Nakon storage promjene druga kartica uklanja identity-bound stranicu, header i toastove iz DOM-a te zahtijeva izričit refresh prije nastavka.
- Capability endpoint je samo status novih ruta, nikad bearer niti tajna. `credentials: include` koristi se za pending/handoff HttpOnly cookieje, dok `Authorization` ostaje vezan uz točan token zahtjeva i ne prebacuje se na drugi origin.
- Konačni linking ponovno veže točan browser i inicijalnu registriranu sesiju te svježi potpisani `auth_time`. Novo povezivanje s lokalnim računom traži trenutnu lozinku; ponovna provjera već povezanog istog Google subjecta ne traži ponovnu lokalnu lozinku. Argon2 se verificira prije DB locka, a snapshot hasha i reset verzije ponovno uspoređuje nakon row locka. Promjena/reset lozinke između tih koraka poništava operaciju bez provider identity upisa.
- Google linking/recent reauth traži `claims={"id_token":{"auth_time":{"essential":true}}}`. U Google projektu mora biti omogućena isporuka tog claima; ako nedostaje ili je stariji od 10 min, operacija fail-closed završava bez povezivanja.
- Potvrda emaila poveznicom s istekom (24 h). Email confirmation capability je vezan uz trenutačnu adresu i vrijeme `emailPotvrdaZatrazenAt` (ili primarni email kod legacy potvrde). Promjena/reset lozinke atomarno brišu marker i pending adresu. Novi resend ponovno ga postavlja, ali stariji link ostaje nevaljan jer je potpisani trenutak izdavanja prije novog markera. Žični oblik linka ostaje rollback-kompatibilan. Reset token nosi HMAC-potpisanu verziju iz `igraci.reset_lozinke_verzija`, a uspješna promjena emaila povećava istu verziju. Promjena emaila dijeli petominutni atomarski cooldown s resend rutom, pa autentificirani korisnik ne može slati novu potvrdu po svakom PUT zahtjevu. Za Google-only račun reset se šalje samo na potvrđeni email; legacy password račun zadržava postojeći recovery put. Email poveznice koriste javnu adresu aktivnog okruženja, a staging šalje samo na izričito dopuštene testne adrese.
- Postavke mogu autonomno obrisati račun nakon proofa i eksplicitne potvrde. Transakcija soft-briše/anonimizira račun, briše provider identity, OAuth/pending/handoff zapise, reset verziju i sve sesije te javlja Socket.IO opoziv. Stari reset, session ili Google handoff ne može ponovno aktivirati obrisani račun.

## Validacija ulaza — server ne vjeruje nikome

- Svaka Socket.IO poruka i HTTP tijelo validiraju se shemom (zod) izvedenom iz tipova u `protokol.ts` — nevaljan payload = odbijen, bez rušenja.
- Riječ: normalizacija (trim, mala slova, NFC Unicode normalizacija zbog dijakritika) **pa tek onda** provjera pravila.
- SQL injection: nemoguć uz Drizzle parametrizirane upite — string konkatenacija SQL-a je zabranjena konvencijom.
- XSS: nadimci i poruke prijava prikazuju se kao tekst (Svelte escapa automatski); nikad `{@html}` s korisničkim sadržajem.

## Rate limiting

| Resurs                             | Ograničenje                                         | RS    |
| ---------------------------------- | --------------------------------------------------- | ----- |
| Pokušaji poteza                    | 3 u sekundi po igraču                               | RS-23 |
| Emoji reakcije                     | 1 svake 2 s                                         | RS-22 |
| Prijave grešaka                    | 5 na sat po identitetu                              | —     |
| Registracija/prijava/reset lozinke | 10 pokušaja u 15 min po IP-u                        | —     |
| Start/resend email registracije   | 10/15 min po IP-u i neovisno po HMAC hashu emaila    | —     |
| Zahtjev za reset emaila            | 10 zahtjeva u 15 min po IP-u                        | —     |
| Potvrda emaila                     | 10 pokušaja u 15 min po IP-u                        | —     |
| HTTP općenito                      | razuman globalni limit po IP-u (Fastify rate-limit) | —     |

## Površina napada

- Hetzner Cloud Firewall i UFW dopuštaju samo SSH (22), HTTP (80) i HTTPS (443). Compose javno objavljuje samo Caddyjeve 80/443; aplikacija i PostgreSQL nemaju host port jer Dockerova pravila mogu zaobići očekivano UFW filtriranje. Fastify vjeruje `X-Forwarded-For` i `X-Forwarded-Proto` samo na stagingu/produkciji, gdje je Caddy jedini proxy, pa rate limit i sigurnosni kolačići koriste stvarni klijentski IP i HTTPS protokol.
- CORS nikad ne reflektira poslani origin. Staging i produkcija dopuštaju samo same-origin browser promet; razvoj i test dopuštaju samo lokalni Vite na `localhost`/`127.0.0.1`, portovima `5173` i `5174`. Socket.IO koristi istu politiku i odbija strani handshake. Zahtjevi bez `Origin` zaglavlja ostaju dopušteni za health checkove i server-to-server promet.
- SSH koristi samo ključeve i pinane host fingerprintove. Root prijava i prijava lozinkom su isključene; fail2ban usporava automatizirane pokušaje. `StrictHostKeyChecking=no` nije dopušten ni ljudima ni workflowima.
- Osobni korisnik `kaladont` ima sudo. Korisnik `deploy` nema sudo, ali je član Docker grupe radi objave; Docker grupa daje praktično root-ekvivalentne ovlasti, pa svaki VPS ima zaseban deploy ključ koji služi samo GitHub Actionsu.
- Staging (`staging.kaladont.hr`) koristi session-based cookie gate (`STAGING_PRISTUP_SIFRA`, `/pristup`): bez valjanog cookieja HTML ide na formu, a API/Socket.IO dobiju 401. HTTP Basic Auth se namjerno ne koristi zbog Socket.IO promptova. Javni ostaje samo `/zdravlje`. `X-Robots-Tag: noindex, nofollow` ostaje uputa tražilicama.
- Staging ima vlastite sintetičke podatke i tajne. Email slanje na stagingu namjerno je otvoreno prema svim adresama radi testiranja na različitim uređajima; staging se zato ne smije dijeliti izvan testnog kruga.
- Sigurnosna zaglavlja (Caddy): CSP dopušta same-origin skripte i nužni SvelteKit inline hydration, stilove koje generira SvelteKit te Google Fonts stylesheet/font izvore, slike/fontove iz aplikacije i WebSocket vezu; `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, ograničeni `Permissions-Policy` i HSTS na stagingu/produkciji.
- Ovisnosti: Dependabot tjedno; `pnpm audit` u CI-ju (upozorenje, ne bloker).
- Third-party GitHub Actions pinaju se na puni commit SHA. PostgreSQL, Caddy i aplikacija pokreću se po točnoj verziji i digestu, nikad preko `latest` taga.

## Tajne i pristupi

Jedna tajna ima jedno autoritativno mjesto. Vrijednosti se nikad ne lijepe u issue, Pull Request, commit, dokument, screenshot, chat ili argument procesa.

| Mjesto                                    | Što smije sadržavati                                                                                                                                                  | Što ne smije sadržavati                                                       |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Bitwarden                                 | osobni SSH privatni ključ/recovery, deploy recovery kopije, Primary IPv4, `STAGING_PRISTUP_SIFRA`, Storage Box glavni pristup, privatni `age` ključ, 2FA recovery kodovi | podatke igrača i nešifrirane dumpove                                          |
| GitHub Environment `staging`/`produkcija` | odgovarajući deploy SSH privatni ključ, host/IP i pinani `known_hosts` zapis                                                                                          | `BAZA_URL`, `SESIJA_TAJNA`, Resend ključ, Storage Box glavni pristup          |
| VPS konfiguracija                         | tajne samo tog okruženja: baza/sesija, `STAGING_PRISTUP_SIFRA` (samo staging), Storage Box podračun, Healthchecks ping URL; Resend i email allowlista prema okruženju | tajne drugog okruženja i privatni `age` ključ                                 |
| Repozitorij                               | nazive varijabli, sheme, javne ključeve/recipient vrijednosti ako su namjerno objavljene i očite placeholdere                                                         | stvarne lozinke, tokene, hashove, privatne ključeve, IP adrese i ping URL-ove |

VPS datoteke s tajnama čitljive su samo korisniku `deploy`/rootu koji ih nužno koristi. To nije jaka granica prema `deploy` računu jer Docker ovlasti već omogućuju root-ekvivalentan pristup; zaštita je ograničiti i nadzirati sam deploy ključ.

GitHubov ugrađeni `GITHUB_TOKEN` koristi se s najmanjim ovlastima. Tijekom deploya vrijedi samo dok traje job, šalje se preko SSH-a na `docker login --password-stdin`, sprema u privremeni Docker config i odmah uklanja. Trajni GHCR PAT na VPS-u je zabranjen.

Bitwarden ima 2FA. Jednom godišnje radi se šifrirani izvoz vaulta na odvojeni offline medij i testira može li se otvoriti. Izvoz i recovery kodovi ne ostaju samo na istom računalu s kojeg se upravlja serverima.

## Backup enkripcija

Produkcijski i forumski off-server backup šifrira se alatom `age` **prije** prijenosa na Storage Box. Javni recipient nalazi se na VPS-u i dovoljan je za izradu kopije. Privatni `age` ključ ne nalazi se na VPS-u: čuva se u Bitwardenu i šifriranom offline recovery izvozu te se unosi samo privremeno tijekom restorea.

Jedan Storage Box koristi odvojene podračune za forum i produkciju, tako da kompromitirani VPS vidi samo svoj direktorij. Glavni Storage Box račun ne nalazi se ni na jednom VPS-u. Dnevni Storage Box snapshotovi ublažavaju slučajno ili zlonamjerno brisanje kroz podračun.

## Privatnost (GDPR minimum, pošteno proveden)

**Načelo: skupljamo najmanje što igra treba.**

| Podatak                     | Tko          | Svrha                                                | Pravna osnova              |
| --------------------------- | ------------ | ---------------------------------------------------- | -------------------------- |
| Email                       | registrirani | prijava, oporavak računa, notifikacije prijava       | ugovor (pružanje usluge)   |
| Nadimak, statistika partija | svi          | sama igra i ljestvica                                | ugovor / legitimni interes |
| Potezi partija              | svi          | povijest, prijave grešaka, integritet igre           | legitimni interes          |
| IP u logovima               | svi          | sigurnost (rate limit, zlouporaba), kratka retencija | legitimni interes          |

- **Bez kolačića za praćenje**: sesijski kolačić nužan je za rad. Self-hosted Umami (kad je `UMAMI_URL` + `UMAMI_WEBSITE_ID` postavljeni) cookieless je i ne profilira korisnike, pa se ne uvodi analitički kolačić ni cookie banner.
- **Brisanje računa**: prijavljeni korisnik može iz Postavki potvrditi brisanje uz aktualnu lozinku ili nedavni Google reauth. Sustav uklanja email, lozinku, provider identity, auth tokene/zapise, aktivne sesije i privatni napredak te anonimizira račun kao „Obrisani igrač”. Zajedničke partije, potezi, plasmani i prijave ostaju radi integriteta igre i drugih igrača. `info@kaladont.hr` ostaje za pristup, ispravak i pomoć korisnicima koji ne mogu pristupiti svom računu.
- **Rokovi**: sesije najviše 30 dana; IP i sigurnosni logovi 30 dana; email komunikacija o zahtjevu 12 mjeseci; anonimizirana povijest partija dok je potrebna za integritet; backup kopije prema redovnoj operativnoj retenciji.
- Gosti: UUID nije izravno osobni podatak, ali se prema njemu odnosimo kao da jest (iste retencije).
- `/privatnost` stranica piše ovo istim jezikom, ljudski i kratko; voditelj obrade i kontakt navedeni.

### Izvršitelji obrade (treće strane)

| Servis          | Uloga                                                                             | Podaci                               | Napomena                                                                                                                                       |
| --------------- | --------------------------------------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Hetzner (DE)    | hosting VPS-ova, pomoćni server backup i Storage Box                              | svi podaci igre; šifrirani dumpovi   | EU; DPA sklopljen pri otvaranju računa; isti pružatelj za server i backup prihvaćen je MVP rizik                                               |
| Resend          | transakcijski email (potvrda registracije, reset lozinke, obavijesti o prijavama) | email adrese primatelja              | produkcijski pošiljatelj i ljudski kontakt `info@kaladont.hr` (bez no-reply); prije aktivacije provjeriti DPA/EU obradu i SPF/DKIM |
| Google OIDC     | izborni prijava/registracija/povezivanje Google računa                            | `sub`, email, `email_verified`, po potrebi `hd` i `auth_time` | samo server-side code flow; Client ID/Secret po okruženju; access/refresh/ID token, ime i slika se ne spremaju |
| GitHub / GHCR   | kod, CI i Docker slike                                                            | bez podataka igrača                  | tajne aplikacije nikad u repozitoriju ni logovima                                                                                              |
| UptimeRobot     | javni HTTP nadzor `/zdravlje`                                                     | javni URL, status i vrijeme odgovora | samo email alarmi; endpoint ne vraća osobne podatke                                                                                            |
| Healthchecks.io | heartbeat backupa i provjere diska                                                | naziv posla i vrijeme pinga          | ping URL je tajna; ne šalju se logovi, dumpovi ni podaci igrača                                                                                |
| XHosting        | DNS upravljanje domene                                                            | domena i infrastrukturne IP adrese   | podrška postavlja A i Resend DNS zapise; nema pristup aplikaciji ni bazi                                                                       |
| Umami (self-host) | cookieless web analitika na `analitika.kaladont.hr`                             | anonimni posjeti i odabrani događaji | isti VPS/Hetzner; gašenje ostavljanjem `UMAMI_URL` / `UMAMI_WEBSITE_ID` praznima                                                                |

Popis se održava ažurnim na `/privatnost` stranici; novi izvršitelj = izmjena ovog dokumenta **prije** uvođenja.

### Email po okruženju

- Produkcija šalje preko Resenda s verificirane domene i pošiljatelja `info@kaladont.hr` (isti pretinac prima odgovore i ljudske upite; bez no-reply). `JAVNA_ADRESA` je `https://kaladont.hr`, pa email potvrde i reset poveznice vode na javnu domenu.
- Staging koristi zasebnu konfiguraciju i `JAVNA_ADRESA=https://staging.kaladont.hr`; transakcijski email namjerno se šalje na bilo koju adresu radi testiranja potvrde i reseta. Pristup siteu štiti cookie gate (`STAGING_PRISTUP_SIFRA`); šifru dijeliti samo closed test krugu.
- Razvoj bez API ključa ispisuje testnu poruku lokalno. Takav stub nije dokaz produkcijskog slanja.

### Forum zajednice

- Discourse na `forum.kaladont.hr` zaseban je sustav s vlastitim računima, bazom i pravilima privatnosti; identiteti i podaci igre ne prenose se na forum.
- Teme su javno čitljive, pa članovi ne objavljuju osobne podatke, email adrese ni identifikatore partija. Za sporove oko presuda koriste gumb „Prijavi” u igri.
- Za objavu je potreban potvrđen forum račun. Uključeni su zaštita protiv spama, prijava sadržaja, ograničenja za nove članove i dvofaktorska prijava za administratore.
- Forum ne šalje newsletter niti koristi podatke računa igre za obavijesti.

## Što svjesno NE radimo

- Ne kupujemo oglase ni SDK-ove trećih strana (nula tuđih skripti = nula tuđih kolačića).
- Ne bilježimo sadržaj neuspjelih pokušaja riječi uz identitet (samo brojčano) — igračevo nagađanje je njegovo.
- Ne izvozimo podatke izvan EU (Hetzner DE); vanjski izvršitelji obrade biraju se uz taj uvjet (vidi tablicu gore).

## Blokatori javnog lansiranja

Prije prvog staging/produkcijskog deploya moraju biti implementirani i testirani:

- Fastify iza jedinog Caddy proxyja koristi točno konfiguriran `trustProxy`; same-origin klijent ne treba široki reflektirani CORS;
- centralna konfiguracijska shema prekida startup ako nedostaje tajna, koristi se razvojna zadana vrijednost ili je u produkciji uključen `ONEMOGUCI_TIMER_POTEZA`;
- Resend stvarno šalje, a SPF/DKIM provjera prolazi;
- `/zdravlje` vraća 503 za nedostupnu bazu ili prazan rječnik i ne otkriva tajne/osobne podatke;
- jednokratni admin CLI uklanja potrebu za ručnim produkcijskim SQL-om;
- stranice `/privatnost` i `/uvjeti` postoje i navode aktualne izvršitelje obrade;
- Docker/Compose/Caddy, workflowi, backup enkripcija, restore i alarmi prolaze staging provjeru.
