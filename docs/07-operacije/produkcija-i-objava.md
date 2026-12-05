# Produkcija i objava

> **Status 2026-11-10:** staging deploy je automatiziran; produkcijski VPS postoji ([runbook-ssh-produkcija.md](runbook-ssh-produkcija.md)). CI smoke test, GHCR i `objavi-staging.yml` koriste isti image digest; staging health provjerava verziju i digest nakon deploya. Staging je na `staging.kaladont.hr` (HTTPS, vlastita baza, hrLex). Produkcijska promocija ostaje **ručni** workflow (`promoviraj-produkciju`) istog digesta sa staginga — ovaj dokument ne tvrdi širinu javnog pristupa na `kaladont.hr`.

Izvor odluke je [ADR-014](../03-arhitektura/odluke/014-operativni-model-mvp-a.md). Lokalni Windows razvoj ostaje odvojen i opisan u [postavljanju razvojne okoline](../06-razvoj/postavljanje-okoline.md).

**Stvarno stanje:** CI koristi mali sintetički fixture, dok staging ima vlastiti stvarni hrLex uvoz. Nakon zelenog CI-ja GHCR objavi candidate i promovira isti manifest; staging workflow zatim automatski deploya puni digest i provjerava javni health. Operater ručno obavlja staging checklistu, zatim po potrebi ručno promovira digest u produkciju.

## Okruženja

Aplikacija živi na **dva odvojena Hetzner VPS-a**; postojeći treći VPS nosi Discourse forum. To su tri VPS-a ukupno, ne zaseban aplikacijski i bazni VPS za svako okruženje:

| Okruženje  | Domena                | VPS                                              | Objava                                                                   |
| ---------- | --------------------- | ------------------------------------------------ | ------------------------------------------------------------------------ |
| Staging    | `staging.kaladont.hr` | ručno inicijalno postavljeni x86 VPS; aplikacija + vlastiti Postgres | automatski deploy istog GHCR digesta nakon zelenog CI-ja; ručna checklist provjera |
| Produkcija | `kaladont.hr`         | vlastiti x86 VPS; aplikacija + vlastiti Postgres | ručna promocija **istog image digesta** sa staginga                      |
| Forum      | `forum.kaladont.hr`   | postojeći zasebni VPS (Discourse + njegova baza) | neovisno o igri — [vodič postave Discoursea](vodic-postava-discourse.md) |

Oba nova VPS-a koriste Ubuntu 24.04 LTS, arhitekturu x86/amd64 i istu Hetzner lokaciju kao forum. U početku imaju samo Primary IPv4; automatsko brisanje IP adrese isključeno je, a resurs je zaštićen od slučajnog brisanja. Zamjenski VPS u istoj lokaciji zato može preuzeti istu IP adresu bez čekanja XHosting DNS promjene.

Staging i produkcija ne dijele bazu, `.env`, tajne, Docker mrežu ni volumene. **Produkcijski podaci nikad ne idu na staging**; staging koristi trajne sintetičke podatke i vlastiti uvoz rječnika. Odabir veličine i trošak opisani su u [dimenzioniranju poslužitelja](dimenzioniranje-posluzitelja.md).

## Sastav aplikacijskog VPS-a

Napomena o rječniku: CI koristi sintetički fixture, dok ručno postavljeni staging trenutno ima vlastiti stvarni hrLex uvoz. Produkcijski podaci i računi ne kopiraju se na staging.

Ciljane datoteke su `docker-compose.staging.yml` i `docker-compose.prod.yml`; konfiguracije postoje u korijenu repozitorija i koriste isti image digest kroz `KALADONT_IMAGE`.

| Servis       | Uloga                                                                                                                                        |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `caddy`      | Reverse proxy, automatski HTTPS i jedini servis koji javno objavljuje portove 80/443                                                         |
| `aplikacija` | **Jedan Node proces**: Fastify + Socket.IO + posluženi SvelteKit build ([ADR-012](../03-arhitektura/odluke/012-jedan-proces-same-origin.md)) |
| `baza`       | PostgreSQL 16 s imenovanim trajnim volumenom, dostupan samo u privatnoj Compose mreži                                                        |

PostgreSQL i Caddy slike navode čitljivu točnu verziju i nepromjenjivi digest. Redovna objava aplikacije ne mijenja PostgreSQL motor niti njegov volume. Patch nadogradnja servisa ide kroz PR, staging i ručnu produkcijsku promociju; nadogradnja PostgreSQL-a na novu glavnu verziju zaseban je planirani zahvat.

Discourse **nije** dio ovih composeova. Umami servis jest u Composeu, ali tracker ostaje isključen (`UMAMI_URL` / `UMAMI_WEBSITE_ID` prazni) dok se nakon stabilizacije ne odradi DNS, bootstrap baze i website ID.

Hetzner Cloud Firewall i UFW dopuštaju samo 22/tcp, 80/tcp i 443/tcp. Compose ne smije objaviti aplikacijski port 3000 ni PostgreSQL port 5432 na hostu, jer Dockerovi objavljeni portovi mogu zaobići očekivana UFW pravila.

## Domena i DNS preko XHostinga

Domenu `kaladont.hr` vodi XHosting, a DNS zapise prema zahtjevu postavlja njihova podrška. Operater nema vlastiti DNS panel. Za početak se traže samo A zapisi:

| Zapis                 | Vrijednost                                                             |
| --------------------- | ---------------------------------------------------------------------- |
| `staging.kaladont.hr` | zaštićena Primary IPv4 staging VPS-a                                   |
| `kaladont.hr`         | zaštićena Primary IPv4 produkcijskog VPS-a                             |
| `www.kaladont.hr`     | ista produkcijska Primary IPv4                                         |
| `forum.kaladont.hr`   | postojeća IP adresa forumskog VPS-a; ne mijenjati tijekom postave igre |

AAAA zapisi i Cloudflare proxy ne uvode se u početku. `analitika.kaladont.hr` ne traži se dok se naknadno ne uvodi Umami. Za Resend se XHostingu šalju točno oni SPF/DKIM zapisi koje prikaže Resend, bez ručnog prepisivanja ili spajanja vrijednosti napamet. Gotovi predlošci poruka podršci i naredbe `Resolve-DnsName`/`nslookup` nalaze se u početničkom vodiču.

Caddy može izdati javni TLS certifikat tek kada DNS pokazuje na odgovarajući VPS i portovi 80/443 su dostupni.

## Caddy

Produkcijska konfiguracija nalazi se u `Caddyfile`, a staging konfiguracija u `Caddyfile.staging`. Obje se validiraju u CI-ju; stvarni TLS certifikat može se izdati tek nakon DNS-a i otvaranja portova 80/443.

```text
kaladont.hr {
    encode gzip
    reverse_proxy aplikacija:3000
}
www.kaladont.hr {
    redir https://kaladont.hr{uri}
}
```

Staging zatvara javni pristup **session-based šifrom** u aplikaciji (`STAGING_PRISTUP_SIFRA`, ruta `/pristup`, httpOnly cookie). Caddy i dalje samo reverse-proxya i šalje `X-Robots-Tag: noindex, nofollow` (uputa tražilicama, ne kontrola pristupa). HTTP Basic Auth se namjerno ne koristi jer bi browser ponavljao promptove na API i Socket.IO. Javni ostaje samo `/zdravlje`. Produkcija nema ovaj staging gateway:

```text
staging.kaladont.hr {
    header X-Robots-Tag "noindex, nofollow"
    reverse_proxy aplikacija:3000
}
```

Javni `/zdravlje` vraća samo sigurne operativne podatke: stanje baze, broj učitanih riječi, broj aktivnih partija, uptime i verziju/digest. Vraća 503 ako baza nije dostupna ili je rječnik prazan. Točne nazive polja i HTTP semantiku definira jedini detaljni [health check ugovor](nadzor-i-dnevnici.md#health-check).

Forum zadržava vlastiti službeni Discourse reverse proxy i deployment. Ne prebacuje se u Caddy/Compose igre.

## Redoslijed prve postave

Detaljni koraci za početnika nalaze se u [Operacije for dummies](operacije-for-dummies.md), a tehnički sažetak u [vodiču postave VPS-a](vodic-postava-vps.md). Redoslijed se ne preskače:

1. Dovršiti sve production-readiness blokere u kodu i repozitoriju; CI mora izgraditi i smoke-testirati stvarnu sliku.
2. Postaviti Storage Box i dokazati off-server backup/restore postojećeg Discoursea.
3. Stvoriti samo staging Primary IPv4 i VPS; očvrsnuti SSH, firewall i Docker.
4. Zatražiti staging A zapis od XHostinga i postaviti Caddy HTTPS; u staging `.env` postaviti `STAGING_PRISTUP_SIFRA` (cookie gate na `/pristup`).
5. Prvi workflow osigurava app DB ulogu (`kaladont_app`), izvršava migracije vlasničkim URL-om, uvozi hrLex samo ako je rječnik ispod praga, pokreće aplikaciju i provjerava `/zdravlje`. Prvi admin se dodjeljuje ručno: `node dist/cli/dodijeli-admina.js --email=… --potvrdi`.
6. Ručno odigrati staging partiju i dokazati šifrirani backup/restore staging baze.
7. Tek tada stvoriti i postaviti produkcijski Primary IPv4/VPS, Resend DNS, backup i monitoring.
8. Ručno promovirati isti digest koji je prošao staging.

## Objava nove verzije

Identitet releasea, statusi, staging closed test checklist i evidencija opisani su u [release shemi](release-shema.md). Automatika i njezin ugovor opisani su u [CI/CD dokumentu](ci-cd.md); ljudski postupci su u [runbooku objave i rollbacka](runbook-objava-i-rollback.md). Trenutačni tok je: radna grana → Pull Request → zeleni CI → merge u `main` → GHCR objava → automatski staging deploy punim digestom → ručna staging provjera → ručna produkcijska promocija istog digesta.

Nije svaka objava izdanje ([ADR-018](../03-arhitektura/odluke/018-calver-izdanja-i-tiha-azuriranja.md)). CalVer oznaku `vYYYY.MM.DD`, GitHub Release i unos u Novostima dobiva samo objava koja donosi novi datirani zapis u `aplikacije/web/src/lib/izdanja.json`. Sve ostalo su tiha ažuriranja, koja prolaze isti put bez oznake i bez unosa u Novostima.

- Postoji jedan stvarni operater. Nema obveznog drugog reviewera ni dodatnog GitHub Environment approval koraka; ručno pokretanje produkcijskog workflowa kontrolna je točka.
- Google i email onboarding imaju zasebne feature flagove i odvojeni rollback. OAuth client konfiguraciju, redirect URI, migracijski preflight i staging QA vodi [auth Google rollout runbook](auth-google-rollout.md). `GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA=false` smije zaustaviti nove Google registracije bez zaključavanja postojećih Google-only prijava.
- Redovni deploy može prekinuti aktivne partije i ne blokira se automatski. Radi se u doba slabog prometa. Očekivani prekid dulji od 5 minuta najavljuje se najmanje 24 sata unaprijed na forumu i bannerom objavljenim prethodnom objavom.
- Migracije se izvode prije zamjene kontejnera; moraju biti kompatibilne unatrag (stara verzija radi nad novom shemom barem jedan ciklus).
- Prije svake produkcijske migracije mora uspjeti svježi šifrirani off-server backup.
- Serveri, logovi i systemd timeri koriste UTC; najava korisnicima navodi lokalno vrijeme Europe/Zagreb.

## Vraćanje unatrag

Slike su tagirane SHA-om commita i identificirane digestom. Automatskog rollbacka nema: pad produkcijske provjere zaustavlja workflow i jasno prikazuje prethodni digest, a operater ručno pokreće promociju tog digesta. Cilj je vratiti aplikaciju unutar 15 minuta. Baza se pri rollbacku aplikacije ne vraća, zato migracije moraju biti unatrag kompatibilne. Koraci su u [runbooku objave i rollbacka](runbook-objava-i-rollback.md).

## Umami nakon stabilizacije

Umami nije preduvjet javnog ranog pristupa. **Nema zasebnog VPS-a** — servis je u produkcijskom Composeu iza profila `umami` (`ghcr.io/umami-software/umami:3.4.1`), Caddy host `analitika.kaladont.hr` na **istoj** Primary IPv4 kao `kaladont.hr`. Obični deploy ne pokreće Umami i ne traži Umami tajne. Staging **nema** Umami. Tracker ostaje isključen dok su `UMAMI_URL` / `UMAMI_WEBSITE_ID` prazni.

Početnički copy-paste postupak: [runbook-umami.md](runbook-umami.md).
