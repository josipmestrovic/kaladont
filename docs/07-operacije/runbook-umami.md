# Runbook: uključivanje Umamija (početnički)

> **Ne treba novi VPS.** Umami ide na **isti** produkcijski server kao `kaladont.hr`. Staging **nema** Umami servis ni tracker.

SSH ulaz: [runbook-ssh-produkcija.md](runbook-ssh-produkcija.md).  
Kod + Compose: `umami` servis u [`docker-compose.prod.yml`](../../docker-compose.prod.yml), Caddy host u [`Caddyfile`](../../Caddyfile).

## Što radiš u jednoj rečenici

Tajne na postojeći prod VPS → bootstrap baze `umami` → digneš kontejner → XHosting A zapis na **istu IP** → login + Website ID → upišeš `UMAMI_URL` / `UMAMI_WEBSITE_ID` → backup.env → test da igra živi bez Umamija.

## Preduvjeti

- [ ] Mergean/deployan digest koji sadrži Umami Compose + Caddy `analitika.kaladont.hr`
- [ ] `https://kaladont.hr` radi
- [ ] Na VPS-u ima ~0,2 GB slobodnog RAM-a (`free -h`)
- [ ] Znaš `<PROD_IPV4>` iz Bitwardena (ista IP kao za `kaladont.hr`)

---

## 1. Tajne (Bitwarden + `/opt/kaladont/.env`)

Na Windowsu (Git Bash / WSL) ili lokalno:

```bash
openssl rand -hex 24   # → UMAMI_BAZA_LOZINKA
openssl rand -hex 32   # → UMAMI_APP_SECRET
```

Spremi u Bitwarden (`Kaladont / produkcija`). Nikad u git.

SSH na produkciju kao `kaladont`, zatim:

```bash
sudo -u deploy nano /opt/kaladont/.env
```

Dodaj (tracker još **prazan**):

```env
UMAMI_BAZA_LOZINKA=<iz Bitwardena>
UMAMI_APP_SECRET=<iz Bitwardena>
UMAMI_URL=
UMAMI_WEBSITE_ID=
```

Spremi. Prava ostaju `600`, vlasnik `deploy`.

---

## 2. Bootstrap baze `umami`

Na VPS-u trebaš kopiju skripte iz repoa (npr. privremeno `scp` ili već deployani artefakt). Primjer ako si u klonu na laptopu i SSH-aš naredbu:

```bash
cd /opt/kaladont
export UMAMI_BAZA_LOZINKA   # ista vrijednost kao u .env — unesi ručno u sesiju, ne echoaj u chat
# Primjer: skripta je u /tmp ili /home/kaladont/kaladont-repo/skripte/umami/
bash /putanja/do/skripte/umami/bootstrap-umami-bazu.sh \
  --compose-dir=/opt/kaladont \
  --compose-datoteka=/opt/kaladont/docker-compose.prod.yml \
  --baza-servis=baza
```

Očekuješ: `bootstrap-umami-bazu: uloga i baza umami su spremne.`  
To **ne dira** `kaladont_prod`.

---

## 3. Podigni Umami kontejner

Umami je iza Compose profila `umami` — obični deploy igre **ne** pokreće ga i **ne** traži Umami tajne.
Compose **nema** poznate defaulte za `UMAMI_BAZA_LOZINKA` / `UMAMI_APP_SECRET` — bez pravih tajni kontejner neće zdravije dignuti.

```bash
cd /opt/kaladont
# Fail-fast na prazne/slabe tajne (skripta iz repoa):
bash /putanja/do/skripte/umami/provjeri-umami-tajne.sh
sudo -u deploy docker compose --profile umami -f docker-compose.prod.yml --env-file .env up -d umami
sudo -u deploy docker compose --profile umami -f docker-compose.prod.yml ps
```

`umami` treba biti `running` / healthy. Ako pada, `docker compose --profile umami -f docker-compose.prod.yml logs umami --tail=80` (često: baza nije bootstrapana ili kriva lozinka).

### Ograničenja resursa

Umami je namjerno ograničen u Composeu (`cpus: 0.5`, `mem_limit: 512m`, `mem_reservation: 256m`) kako analitika ne bi mogla zauzeti nerazmjeran dio produkcijskog VPS-a. Kaladont i njegova baza imaju prednost.

- Procijenjena stvarna potrošnja je ~0,2 GB RAM-a; tvrdi limit 512 MiB je strop, ne očekivano zauzeće.
- `mem_reservation: 256m` je meki signal pri pritisku na memoriju — nije garantiran niti unaprijed alociran RAM.
- Ako Umami prijeđe `mem_limit`, Docker ga može OOM-ubiti i `restart: unless-stopped` ga digne ponovno.
- Umami i dalje dijeli PostgreSQL (`baza`) s igrom; ograničenja vrijede samo za Umami kontejner, ne za Postgres.

Provjera stvarne potrošnje i statusa:

```bash
docker stats --no-stream
```

```bash
docker compose --profile umami \
  -f docker-compose.prod.yml ps
```

Provjera stvarno primijenjenih limita (zamijeni ime kontejnera ako treba):

```bash
docker inspect "$(docker compose --profile umami -f docker-compose.prod.yml ps -q umami)" \
  --format 'Memory={{.HostConfig.Memory}} MemoryReservation={{.HostConfig.MemoryReservation}} NanoCpus={{.HostConfig.NanoCpus}}'
```

Očekivano: `Memory=536870912` (512 MiB), `MemoryReservation=268435456` (256 MiB), `NanoCpus=500000000` (0,5 CPU). Ako Umami redovito doseže limit ili se zbog njega restartira, prilagodi ograničenja na temelju mjerenja.

Ako je Caddy već star bez `analitika` bloka, treba redeploy/compose koji povuče novi `Caddyfile`, zatim:

```bash
sudo -u deploy docker compose -f docker-compose.prod.yml up -d caddy
```

---

## 4. DNS kod XHostinga

Pošalji postojećim kanalom (predložak):

> **Predmet:** A zapis analitika.kaladont.hr  
> Poštovani, molim A zapis `analitika.kaladont.hr` na `<PROD_IPV4>` (ista IPv4 kao `kaladont.hr`). Nameservere, `forum.kaladont.hr`, mail zapise i postojeće A zapise ne dirati. Molim potvrdu nakon primjene. Hvala, Josip.

Na Windowsu:

```powershell
Resolve-DnsName analitika.kaladont.hr -Type A
```

Mora pokazati baš `<PROD_IPV4>`. Pričekaj propagaciju (često minute, ponekad dulje). Caddy sam izdaje TLS kad DNS i portovi 80/443 rade.

---

## 5. Prvi login + Website ID

Admin UI je na **`https://analitika.kaladont.hr`** (Caddy reverse_proxy na `umami:3000`). Tracker (`/script.js`, `/api/send`) ide na isti host.

1. Otvori `https://analitika.kaladont.hr`
2. Default prijava (obično `admin` / `umami`) — **odmah promijeni lozinku**; spremi u Bitwarden
3. Websites → Add → site za `kaladont.hr`
4. Kopiraj **Website ID**

Opcionalni backup bez javnog UI-a: Compose i dalje publisha `127.0.0.1:3002` (`umami_loopback`); SSH tunnel `-L 3002:127.0.0.1:3002` ako treba.

---

## 6. Uključi tracker na igri

U `/opt/kaladont/.env`:

```env
UMAMI_URL=https://analitika.kaladont.hr
UMAMI_WEBSITE_ID=<ID iz koraka 5>
```

Restart aplikacije (isti način kako inače redeployaš env), npr.:

```bash
cd /opt/kaladont
sudo -u deploy docker compose -f docker-compose.prod.yml --env-file .env up -d aplikacija
```

Provjera:

1. `https://kaladont.hr` → DevTools → Network → zahtjevi prema `analitika.kaladont.hr`
2. Klik **Brza igra** na naslovnici → događaj `mod-klik` s `mod=brza_igra`, `izvor=naslovnica`
3. Odabir formata u popupu → `brza-igra-format` s `format=dvoboj|troboj` i `izvor`
4. Automatski `?igraj=1` **ne** šalje `mod-klik`, ali otvara isti popup
5. Ostali smoke: kartice načina (`izazovi` / `trening` / `privatna_soba`), prečac ljestvica → `navigacija-klik`, CTA registracije → `registracija-klik`
6. Nova e-mail ili Google registracija → `registracija-uspjesna` tek nakon stvarnog kreiranja računa; obična prijava postojećeg računa taj događaj ne šalje

Gašenje trackera bez gašenja kontejnera: isprazni `UMAMI_URL` i `UMAMI_WEBSITE_ID`, restart `aplikacija`.

### Katalog prilagođenih događaja

Umami prati **korisničku namjeru i web navigaciju** (klikovi, otvaranje editora, uspješno kopiranje poveznice) te potvrđene ishode potrebne za lijevak kampanja i onboarding (#323), uključujući `registracija-uspjesna`, `privatna-soba-kreirana`, tutorial, javni red i `igra-zapoceta`. **Interna analitika** Kaladonta i dalje prati stvarno ponašanje igre: partije, registracije, konverzije, retenciju, botove, čekaonicu i gamifikaciju. Umami ne zamjenjuje te interne agregate; D1 retencija i službena stopa napuštanja reda čitaju se iz `/admin/analitika`.

Centralni helper: `aplikacije/web/src/lib/umami.ts` (`zabiljeziUmamiDogadjaj`). Automatski pageview / posjetitelji / UTM / uređaji ostaju ugrađeni u tracker; ne šaljemo vlastite pageview događaje.

| Događaj | Parametri | Trenutak slanja |
| --- | --- | --- |
| `mod-klik` | `mod`, `izvor` | Svjesni klik na način igranja (ne `?igraj=1`, ne reconnect, ne „igraj opet”) |
| `brza-igra-format` | `format`, `izvor` | Odabir Dvoboja ili Troboja u popupu Brze igre |
| `navigacija-klik` | `odrediste`, `izvor` | Klik na sekundarnu funkcionalnost (ne tabovi unutar stranice) |
| `registracija-klik` | `izvor` | Klik na CTA prema `/registracija` |
| `prijava-klik` | `izvor` | Klik na CTA prema `/prijava` (ne submit obrasca, ne obnova sesije) |
| `registracija-uspjesna` | — | Nakon uspješnog kreiranja novog računa (`/dovrsi-registraciju` ili legacy `/racuni/registracija`); Google i e-mail dijele isti događaj. Ne šalje se na klik, posjet, početak registracije, potvrdu e-maila, Google callback ni prijavu postojećeg računa |
| `privatna-soba-kreirana` | — | Nakon potvrde `soba:stvorena` |
| `privatna-soba-link-kopiran` | — | Nakon uspješnog `clipboard.writeText` (bez linka/koda u payloadu) |
| `dijeljenje` | `vrsta`, `izvor`, `nacin` | Nakon uspješnog native sharea ili kopiranja. Odustajanje (`AbortError`) se ne šalje. Payload nema tekst, mjesto, broj riječi, kod sobe ni `partijaId` |
| `avatar-uredjivanje-otvoreno` | `izvor` | Svjesno otvaranje editora (`/profil/avatar`) |
| `avatar-spremljen` | — | Nakon uspješnog PUT avatara |
| `povratne-informacije-poslane` | — | Nakon uspješnog POST-a forme |
| `tutorial-pokrenut` | `uredjaj`, `gost`, `verzija` | Ulazak u `/tutorial` |
| `tutorial-korak` | `korak`, `akcija`, `vrijeme_sec` | Pregled ili dovršetak koraka: `avatar`, `word_input`, `surrender_intro`, `free_play`, `dangerous_help`, `game_end`, `see_modes` |
| `tutorial-odustao` | `korak`, `vrijeme_sec`, `potezi`, `uredjaj` | Napuštanje tutoriala prije završetka (`pagehide` ili izlaz sa stranice) |
| `tutorial-zavrsen` | `ishod`, `potezi`, `ukupno_poteza`, `trajanje_sec`, `botovi`, `nevaljani`, `prva_rijec_sec`, `uredjaj` | Završni ekran tutoriala |
| `tutorial-rijec` | `valjana`, `prva`, `opasna`, `vrijeme_ms`, `pokusaj`, `greska` | Poslana riječ u tutorialu |
| `tutorial-predaja` | `blokirano` | Klik na crvenu tipku; `da` prije prve riječi |
| `tutorial-pomoc` | `izbacio_bota` | Korištenje pomoći za opasnu riječ |
| `tutorial-auth` | `vrsta`, `mjesto` | Prijava ili registracija s tutorial gatea ili nakon tutoriala |
| `tutorial-nakon` | `akcija` | CTA nakon tutoriala |
| `tutorial-prva-igra` | `kontekst`, `od_tutoriala_s` | Prva stvarna igra nakon odrađenog tutoriala; `od_tutoriala_s` je kanta od lokalnog kraja tutoriala ili `nepoznato` |
| `tutorial-racun` | — | Gost koji je završio tutorial napravio je račun |
| `igra-zapoceta` | `kontekst`, `redni`, `do_prve_s` | Potvrđeni početak stvarne igre (`javna` / `privatna` / `trening` / `izazov`), ne Client Ready `priprema`. Šalje se s `partija:pocetak`, i ako gameplay taj paket ignorira nakon snimke s `turnToken`. Snimka `partija:stanje` sama ne šalje event (refresh/reconnect usred partije). `do_prve_s` samo uz `redni=1`. **Ne šalje `partijaId`** (nula PII). Ponovni paket iste partije ne šalje novi event. Tutorial se ne broji |
| `red-ulazak` | `ljudi_u_redu`, `online_ljudi` | Nakon uspješnog ulaska u javni red |
| `red-odustani` | `ljudi_u_redu`, `online_ljudi` | Jednom nakon uspješnog `red-ulazak`, na klik Odustani ili odlazak s `/red` na drugu rutu (npr. naslovnica, profil). Ne šalje se prije ulaska, na match (`/partija/...`) ni na refresh koji ostaje na `/red` |
| `red-online` | `online_ljudi` | Najviše jednom po mountu čekaonice, kad je online broj poznat |
| `red-popuni-botove` | `ljudi_u_redu`, `cekanje_s` | Nakon uspješnog acka `red:popuni-botove` |
| `klijentska-greska` | `status`, `putanja` | Klijentska greška stranice; putanja je sanitizirana |

Dopuštene vrijednosti:

- `mod`: `brza_igra`, `izazovi`, `trening`, `privatna_soba`
- `odrediste`: `ljestvice`, `misije`, `kolekcija`, `dostignuca`, `profil`, `pravila`, `novosti`
- `izvor`: `naslovnica`, `izbornik_profila`, `zavrsetak_partije`, `zavrsetak_izazova`, `zavrsetak_treninga`, `profil`, `dostignuca`, `kolekcija`, `footer`, `misije`, `ljestvice`, `izazovi`, `postavke`, `prijava`, `registracija`, `potvrda_emaila`, `reset_lozinke`, `zaboravljena_lozinka`, `zahvala`, `avatar_editor`, `obavijest_misije`, `privatna_soba`, `ostalo` (samo kad nema preciznijeg)
- `vrsta` dijeljenja: `partija`, `ljestvica`, `izazovi_ukupno`, `izazov_pojedinacno` (tekst `Završio sam Izazov [naziv] na kaladont.hr`), `dnevni_izazov` (tekst `Odigrao sam Izazov dana: …` + `Izazovi me` + `/izazovi`), `profil`, `dostignuce`, `kolekcija`, `privatna_soba` (pozivnica `/soba/{kod}`; kod nije u Umami payloadu)
- `nacin` dijeljenja: `native`, `clipboard`, `legacy`
- `ljudi_u_redu`: `1`, `2`, `3` (samo ljudi u tom redu, bez botova)
- `online_ljudi`: `1`, `2-5`, `6-20`, `21plus` (kante; bez sirovog broja i bez identifikatora)
- `cekanje_s`: `0-5`, `6-10`, `11-20`, `21plus`
- `redni`: `1`, `2`, `3plus` (browser sesija kartice, `sessionStorage`)
- `do_prve_s` / `od_tutoriala_s`: `0-30`, `31-60`, `61-180`, `181-600`, `601plus`; `od_tutoriala_s` može biti i `nepoznato`
- `kontekst` igre: `javna`, `privatna`, `trening`, `izazov`

**Namjera vs potvrda:** `mod-klik` / `*-klik` / `avatar-uredjivanje-otvoreno` = namjera. `registracija-uspjesna`, `privatna-soba-kreirana`, `privatna-soba-link-kopiran`, `dijeljenje`, `avatar-spremljen`, `povratne-informacije-poslane`, `igra-zapoceta`, `red-ulazak`, `red-odustani`, `red-online`, `red-popuni-botove` = potvrđena akcija.

### Onboarding lijevak (#323)

Nema A/B testova, dodjele varijanti ni feature flagova za eksperimente. Sesija za 2. igru i time-to-first-game je `sessionStorage` kartice (refresh zadržava; nova kartica = nova sesija). To nije Umami seja ni auth seja.

U Umami UI-ju: Events → odaberi događaj → Properties.

| Metrika | Kako čitati |
| --- | --- |
| Tutorial completion rate | `tutorial-zavrsen` / `tutorial-pokrenut`. Kontrolna brojka: `GET /api/admin/analitika/tutorial` → `stopaZavrsetka` |
| Time-to-first-game | Glavna: Properties `do_prve_s` na `igra-zapoceta` uz `redni=1` (dolazak → prva stvarna igra). Pomoćna: `od_tutoriala_s` na `tutorial-prva-igra`; interno `vrijemeDoPrveIgre` na admin tutorial sažetku |
| 2. partija u istoj sesiji | `igra-zapoceta` Properties: broj `redni=2` / broj `redni=1`. Nazivnik su sesije s barem jednom stvarnom igrom. Dnevni KPI 2+ igara **nije** ista sesija |
| D1 retencija po kohorti | Nije Umami metrika (nema ID igrača). `/admin/analitika` → Igrači i rast; za onboarding filter **Javna**. Formula D1 nije mijenjana |
| Queue abandonment | Službeno: `/admin/analitika` → Čekaonica, `napustanje / terminalniPokusaji`. Šire: `(napustanje + prekid_veze) / terminalni`. Umami približno: `red-odustani / red-ulazak` (prekid veze često ne stigne poslati klijentski event) |

`igra-zapoceta` payload sadrži samo `kontekst`, `redni` i po potrebi `do_prve_s`. Nema `partijaId`, `igracId`, nadimka ni e-maila.

**Ukloništa događaja:** više se ne šalju `igraj-klik`, `forum-klik-landing`, `forum-klik-o-igri` ni `naslovnica-*-klik`. Interes za Brzu igru: `mod-klik` + `mod=brza_igra`. Povijesni zapisi u Umami bazi ostaju; dashboardi na starim imenima više ne reflektuju nove klikove.

U Umami UI-ju: Events → odaberi događaj → Properties / Filter po `mod`, `odrediste`, `izvor`, `ljudi_u_redu`, `online_ljudi`, `cekanje_s`, `redni`, `do_prve_s` ili `od_tutoriala_s`.

### Privatnost payloada (before-send)

Jedini izvor logike: `aplikacije/web/src/lib/umami-sanitizacija.ts`. Produkcijski `/umami-before-send.js` generira Vite/esbuild IIFE (ne uređuj ručno).

Učitavanje: sync inline stub (`return false`, fail-closed) → `defer` IIFE → `defer` Umami s `data-before-send="kaladontUmamiBeforeSend"`. Nema sync mrežnog fetcha sanitizera. Ako IIFE ne stigne ili padne, stub sprječava slanje nesanitiziranih podataka.

| Stvarni URL | Analitički URL |
| --- | --- |
| `/partija/<uuid>` | `/partija/:id` |
| `/partija/arhiva/<uuid>` | `/partija/arhiva/:id` |
| `/soba/AB23CD` | `/soba/:kod` |
| `/soba/kreiraj` | `/soba/kreiraj` (statička ruta) |
| `/profil/javni/<id>` | `/profil/javni/:id` |
| `/potvrda-emaila?token=…` | `/potvrda-emaila` |
| `/racuni/resetiraj-lozinku?token=…` | `/racuni/resetiraj-lozinku` |

Iz queryja ostaju samo `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term` (vrijednosti skraćene; UTM nije zajamčeno anoniman). Vanjski referrer: samo origin. Naslov: UUID i kod sobe. Ako sanitizacija ne uspije, payload se **ne šalje**.

Prilagođeni događaji i dalje ne smiju sadržavati email, nadimak, ID igrača/partije/sesije, kod sobe, riječi, chat, sadržaj feedbacka ni avatar konfiguraciju.

**Napomena (`/zahvala`):** „Igrati Dvoboj” vodi na Klasični Dvoboj; „Igrati Četveroboj” vodi na `/?igraj=1` (popup Brze igre). U analitici ostaju `mod-klik` + `mod=brza_igra` + `izvor=zahvala`.

**Operativni zadatak (nije dio deploya koda):** nakon uključivanja sanitizacije, ručno pregledati već prikupljene produkcijske pageviewove u Umamiju (URL-ovi s tokenima / kodovima soba / ID-evima partija) i odlučiti treba li čišćenje ili filtriranje u dashboardima. Povijesni podaci se automatski ne brišu.

---

## 7. Backup

```bash
sudo nano /etc/kaladont/backup.env
```

Dodaj:

```env
UMAMI_BAZA_IME=umami
```

Sljedeći uspješan `kaladont-backup` dumpa i bazu `umami` (artefakt `kaladont_umami_….dump.age`). Umami restore nije kritičan za igru.

---

## 8. Test izolacije

```bash
cd /opt/kaladont
sudo -u deploy docker compose --profile umami -f docker-compose.prod.yml stop umami
```

`https://kaladont.hr` mora i dalje raditi (partija, login). Zatim:

```bash
sudo -u deploy docker compose --profile umami -f docker-compose.prod.yml start umami
```

Napomena: CSP na `kaladont.hr` dopušta `https://analitika.kaladont.hr` — `UMAMI_URL` mora biti točno ta vrijednost. Admin UI je na tom istom javnom hostu.

---

## Staging

Staging Compose **nema** Umami servis. Ne traži `analitika.staging` DNS. `UMAMI_URL` / `UMAMI_WEBSITE_ID` na stagingu ostaju prazni.

## Što namjerno ne radiš

- Drugi Hetzner VPS samo za Umami
- Cloudflare proxy za analitiku (nije u početnom modelu)
- Google Analytics / cookie banner
