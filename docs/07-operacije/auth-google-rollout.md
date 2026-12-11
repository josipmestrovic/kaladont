# Auth Google rollout — staging, provjera i rollback

Ovaj runbook dopunjava [runbook objave i rollbacka](runbook-objava-i-rollback.md). Ne daje ovlast za deploy, aktiviranje zastavica, rad s proizvodnim korisnicima niti unos tajni u repozitorij.

## Opseg

Autentikacija sada podržava tri stanja računa:

- samo lokalna lozinka;
- Google-only;
- lokalna lozinka + povezani Google identitet.

Poslužitelj ne pristaje na osjetljivu radnju samo zato što je UI prikazao gumb. Promjena/dodavanje lozinke, promjena emaila i brisanje računa traže trenutnu lozinku ili provider-dokazan Google recent reauth. Google recent reauth vrijedi najviše 10 minuta i mora sadržavati potpisani `auth_time`.

## Preduvjeti prije uključivanja

1. PR #241 ima zeleni CI na aktualnom SHA-u, a migracije staging workflowa prolaze bez ručnog uređivanja journal-a.
2. Staging i produkcija imaju odvojene Google OAuth klijente. Client Secret ne ulazi u git, PR, issue, logove ni argumente procesa.
3. `JAVNA_ADRESA` u svakom okruženju mora odgovarati kanonskom HTTPS hostu bez završne kose.
4. Google Cloud Authorized redirect URI mora biti točno:

   | Okruženje | Redirect URI |
   | --- | --- |
   | Lokalni razvoj | `http://localhost:5173/api/racuni/google/callback` |
   | Staging | `https://staging.kaladont.hr/api/racuni/google/callback` |
   | Produkcija | `https://kaladont.hr/api/racuni/google/callback` |

   Caddy prosljeđuje cijeli same-origin `/api/*` put prema `aplikacija:3000`; zaseban Google proxy ili port nisu potrebni.
5. Dopušteni scope ostaje samo `openid email`. Aplikacija ne traži profilnu sliku niti dodatne Google API skopove.
6. Google projekt mora moći vratiti `auth_time`. U stagingu je potrebno fizički potvrditi da linking callback za stvarni Google račun sadrži svježi dokaz. Ako claim nedostaje, poslužitelj fail-closed odbija linking/reauth; ne simulira se uspjeh.

## Konfiguracija

Nazivi idu u okružje; vrijednosti se unose samo na odgovarajući VPS:

| Varijabla | Značenje |
| --- | --- |
| `GOOGLE_AUTH_OMOGUCEN` | Uključuje poznatu Google prijavu i izričiti link/reauth |
| `GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA` | Uključuje samo stvaranje novih Google računa |
| `GOOGLE_CLIENT_ID` | Client ID tog okruženja |
| `GOOGLE_CLIENT_SECRET` | Tajna tog okruženja |
| `EMAIL_ONBOARDING_OMOGUCEN` | Novi email onboarding; odvojen od Google zastavica |

Compose prosljeđuje sve varijable u staging i produkcijsku aplikaciju. Prazni `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` dopušteni su samo dok je `GOOGLE_AUTH_OMOGUCEN=false`.

### Promjena zastavica na stagingu

Staging `.env` je `/opt/kaladont/.env`. Deploy ne prepisuje auth zastavice; mijenja ih operator. Compose čita `.env` samo pri **stvaranju** kontejnera. `docker compose restart` ne učitava novi `.env`.

Za novi tok registracije (puni Google gumb prvi, razdjelnik, pa email; bez kvačice na prvom koraku — dob i uvjeti dolaze na zadnjem koraku) u `.env` ostaje točno jedan redak po zastavici, bez navodnika i razmaka:

```env
EMAIL_ONBOARDING_OMOGUCEN=true
GOOGLE_AUTH_OMOGUCEN=true
GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA=true
```

Primjena, samo servis `aplikacija`:

```bash
cd /opt/kaladont
docker compose -f docker-compose.staging.yml config --quiet
docker compose -f docker-compose.staging.yml up -d --force-recreate --no-deps aplikacija
```

Provjera iz preglednika koji je već prošao `/pristup`: `GET https://staging.kaladont.hr/api/racuni/auth-konfiguracija` mora vratiti `emailOnboardingOmogucen`, `googleAuthOmogucen` i `googleNovaRegistracijaOmogucena` kao `true`. Bez staging kolačića endpoint vraća 401. Zatim hard refresh na `/registracija`.

## Migracijski preflight

C06 nema novu migraciju. Deploy ovisi o postojećim migracijama `0081` i `0082`:

- `autentikacijski_identiteti`, `registracije_na_cekanju`, `oauth_transakcije`, `autentikacijski_handoff`;
- `sesije.google_reauth_at`;
- kompletni Google proof CHECK na handoffu;
- `email_limit_hash` i postojeći auth cleanup indeksni/retencijski ugovor.

Operator ne briše ni uređuje Drizzle journal i ne radi ručni upgrade. Potvrđuje:

1. CI test migracije `0082` je zelen;
2. staging workflow završava postojeće migracije prije zamjene aplikacije;
3. `app` uloga ima potrebne DML ovlasti, ali nema ovlasti upravljanja shemom;
4. stara aplikacija ostaje predviđena za jedan backward-compatible ciklus.

Ako migracijski korak padne, slijedi opći runbook; ne otvarati auth rute ni prebaciti zastavice dok se baza i `main` ne vrate u poznato stanje.

## Staging smoke matrica

Izvedi na stvarnom Google projektu, stvarnom email provideru, desktopu i odgovarajućim fizičkim preglednicima. Playwright nije dokaz stvarnog Google ili Safari/Android ponašanja.

### Prijava i onboarding

- [ ] Legacy email login i registracija kada je novi email onboarding isključen.
- [ ] Novi email tok kada je `EMAIL_ONBOARDING_OMOGUCEN=true`.
- [ ] Novi Google tok kada su oba Google flaga uključena.
- [ ] Poznati Google subject prijavljuje postojeći račun.
- [ ] Cancel, expiry, pogrešan `state`, replay callbacka i konflikt postojećeg emaila završavaju bez automatskog linka.
- [ ] Odgovor druge kartice ne prepisuje noviji identitet ili briše noviji cookie.

### Tri stanja računa

- [ ] Lokalni račun prikazuje promjenu lozinke i ne izmišlja Google status.
- [ ] Google-only račun ne prikazuje nepostojeću staru lozinku.
- [ ] Povezani račun zadržava oba načina i isti igrač ID, XP, rang, povijest, dostignuća i kolekciju.
- [ ] Novi link lokalnog računa traži trenutnu lozinku na callbacku.
- [ ] Ponovna potvrda već povezanog istog Google subjecta ne traži ponovnu lokalnu lozinku.
- [ ] Drugi subject ili već povezani subject drugog računa ostaju konflikt.

### Lifecycle

- [ ] Promjena lozinke opoziva druge sesije/Socket.IO veze, a čuva legitimnu trenutnu sesiju.
- [ ] Dodavanje lokalne lozinke Google-only računu radi samo nakon recent Google reautha ili potvrđenog email recovery linka.
- [ ] Reset lozinke opoziva sve sesije; ponovljeni reset token ne prolazi.
- [ ] Promjena emaila šalje potvrdu na novu adresu i ne mijenja Google subject.
- [ ] Potvrda novog emaila poništava stare reset linkove i odbija konkurentnu promjenu/konflikt.
- [ ] Brisanje traži proof i explicitnu potvrdu, briše provider identity/auth handoff/pending/session zapise, anonimizira račun i onemogućuje stare session/reset/handoff tokove.

### Gameplay i prikaz

- [ ] Brza igra, Trening, Izazov i Privatna soba nastavljaju normalno nakon login/logout/link/delete toka.
- [ ] Profil, sandučić, dostignuća, misije i naslovnica ne prikazuju podatke starog identiteta u drugoj kartici.
- [ ] Svaki od dva mobile browsera prihvaća HttpOnly callback i nema beskonačnog Socket.IO reconnecta nakon promjene identiteta.

Rezultat se evidentira izvan Git repozitorija; ovaj dokument ne zamjenjuje stvarni ručni QA.

## Rollout

1. Prvo primijeni migracije i sliku na staging s obje Google zastavice isključene; potvrdi da legacy i postojeći login nisu dirnuti.
2. Uključi `GOOGLE_AUTH_OMOGUCEN=true`, ali ostavi `GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA=false`; provjeri known subject, link/reauth i recovery postojećih Google-only računa.
3. Tek po vlasnikovoj odluci uključi `GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA=true` i testiraj novi Google račun.
4. U produkciji koristi isti image digest koji je prošao staging. Flagove mijenjaj zasebnim operativnim zahvatom; ovaj PR i workflow ne daju ovlast za njihovu aktivaciju.

## Rollback bez zaključavanja računa

- Za zaustavljanje novih Google registracija postavi samo `GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA=false`.
- Zadrži `GOOGLE_AUTH_OMOGUCEN=true` kako bi poznati Google-only korisnici mogli nastaviti prijavljivati se.
- Ako treba ugasiti link/reauth zbog konkretnog incidenta, Google-only korisnici još imaju oporavak lokalne lozinke na potvrđeni email; operater prvo potvrđuje taj put, a tek onda mijenja `GOOGLE_AUTH_OMOGUCEN`.
- `EMAIL_ONBOARDING_OMOGUCEN=false` vraća legacy UI, ali ne poništava već stvoreni pending do apsolutnog isteka.
- Ne vraćaj migracije SQL-om niti ručno ne mijenjaj Drizzle journal.
- Za povratak aplikacijskog ponašanja promoviraj prethodni staging-verified digest po glavnom runbooku. Baza se ne vraća.

## Incidentni podaci

Ne snimaj Client Secret, ID tokene, access/refresh tokene, `sub`, auth handoff tokene, bearer sesije ni reset token. Logovi smiju sadržavati generički kod pogreške, korelaciju zahtjeva bez tajne, SHA releasea i lokaciju rute.
