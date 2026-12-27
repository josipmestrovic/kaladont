# HTTP rute

Poslovne HTTP rute Kaladonta imaju namespace `/api`. URL-ovi stranica ostaju bez tog prefiksa:
`/profil`, `/profil/javni/:igracId`, `/dostignuca`, `/kolekcija`, `/ljestvice`, `/novosti`, `/admin` i ostali SvelteKit ekrani. Stara stranica `/ljestvica` trajno (308) preusmjerava na `/ljestvice` (`?tab=rijeci` → `?kategorija=najopasnije`).

<!-- HINT PR15: /novosti je prava stranica (200), više nije 307 na /o-igri; indeksabilna + sitemap. -->

## Izazovi

`GET /api/izazovi` je read-only. Vraća katalog, napredak, zvjezdice Izazivača, `milestoneNagrade` i `dnevni` (Izazov dana). Ne dodjeljuje XP. `GET /api/izazovi/pokusaji/:id` vraća pokušaj i settlement, uključujući `novoOtkljucaniIds`, `milestone` i `dnevniXp`. `POST /api/izazovi/migriraj-dnevni-gosta` samo za registrirani/admin: idempotentna isplata 200 XP za današnji gostujući završetak; brojač dostignuća se ne uvećava drugi put.

## Pravilo

- frontend poslovne pozive šalje na `/api/...`;
- izgrađeni Fastify proces prvo registrira poslovni API plugin s prefiksom `/api`;
- SvelteKit catch-all poslužuje dokumente stranica tek nakon API fallbacka;
- nepoznate `/api`, `/api/` i `/api/...` putanje vraćaju JSON 404;
- `/zdravlje`, `/socket.io/`, `/zvukovi/*` i statički `/_app/*` ostaju izvan API namespacea;
- stari `GET /racuni/potvrdi-email?token=...` ostaje samo kompatibilni redirect na stranicu potvrde emaila;
- stari JSON API aliasi poput `/profil` i `/ljestvica` ne postoje.

## Računi — email onboarding (C03)

Zastavica `EMAIL_ONBOARDING_OMOGUCEN` (default `false`) omogućuje novi `/pocetak`. Status/confirm/resend/finish zadržavaju već stvoreni pending do njegova apsolutnog isteka i koriste se i Google pendingom. Dok je zastavica uključena, legacy `POST /api/racuni/registracija` vraća kontrolirani `409 NOVI_TOK_REGISTRACIJE_POTREBAN`, pa se potvrda emaila ne može zaobići starim klijentom. Legacy HMAC `potvrdi-email` i dalje služi postojećim nepotvrđenim računima. Zajednički advisory email lock dijele onboarding, rollback legacy registracija i `PUT /profil/email`.

| Ruta | Uloga |
| --- | --- |
| `GET /api/racuni/auth-konfiguracija` | Javni `no-store` capability odgovor za email onboarding i obje Google zastavice |
| `POST /api/racuni/registracija/pocetak` | Samo email; potvrda 16+ i prihvat uvjeta nisu obavezni na početku — skupljaju se na zadnjem koraku; lozinka se ne šalje; obavezan `gost.` bearer; browser cookie `kaladont_auth_preglednik` + pending cookie `kaladont_auth_pending`; **bez** sesije/računa |
| `GET /api/racuni/registracija/status` | Samo čitanje (no-store); status, istek, resend, maskirani email, `metoda`, `trebaLozinku`, `trebaUvjete` i `predlozeniNadimak` |
| `POST /api/racuni/registracija/potvrda` | Confirmation token + browser/pending veza; GET nikad ne potvrđuje |
| `POST /api/racuni/registracija/ponovno-poslati` | Cooldown 60 s; ne produžuje TTL; zaključani svježi snapshot + neovisni IP/email hash limiti |
| `POST /api/racuni/registracija/dovrsi` | Nadimak; lozinka samo ako je email pending bez hasha; kvačice kad prihvat nije spremljen (email pending bez poslane privole, stari email pending ili Google s prijave); upgrade gosta + RS-20; sesija nakon commit |

## Računi — Google OIDC (C04, feature-gated)

`GOOGLE_AUTH_OMOGUCEN=false` sakriva sve nove Google rute i ne pokreće discovery. `GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA` samo upravlja stvaranjem novog Google pendinga; poznati subject, linking/reauth i već započeti pending ostaju odvojeni.

| Ruta | Uloga |
| --- | --- |
| `POST /api/racuni/google/pocetak` | Same-origin JSON; state + nonce + PKCE S256; samo `openid email`; jedan aktivni auth tok po browseru |
| `GET /api/racuni/google/callback` | Browser-bound callback, `no-store`/`no-referrer`, bez standardnog request loga queryja; state se conditional-claimira prije exchangea, a novi start poništava stari u tijeku; Kaladont bearer se ne stavlja u URL |
| `POST /api/racuni/auth/handoff` | Jednokratni HttpOnly handoff; poznati login i završni link izdaju session samo u same-origin JSON odgovoru, pending/generički link rezultat ne izdaju session |

`GOOGLE_AUTH_OMOGUCEN`, `GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA` i `EMAIL_ONBOARDING_OMOGUCEN` kontroliraju stvaranje novog toka. Zajedničke status/confirm/resend/finish rute mogu dovršiti već stvoren pending do njegovog apsolutnog isteka.

Nakon post-commit slanja confirmation emaila callback ponovno zaključava browser auth tok i potvrđuje da njegov handoff + pending još pripadaju aktualnom flowu. Ako je u međuvremenu započet drugi flow, zakašnjeli callback redirektira s kontroliranom greškom bez postavljanja ili brisanja auth cookieja novog flowa.

`GOOGLE_NOVA_REGISTRACIJA_OMOGUCENA` ne blokira prijavu poznatog `sub`-a, explicit linking ni generički odgovor za konflikt postojećeg emaila. `GOOGLE_AUTH_OMOGUCEN=false` blokira Google start/callback/handoff i discovery, ali ne poništava već stvoren pending koji završava bez novog provider poziva.

Google callback za nepoznati subject stvara samo `registracije_na_cekanju` (Gmail/verificirani Workspace mogu imati `emailPotvrdjen=true`; vanjski verificirani email dobiva postojeći confirmation flow). Callback postavlja zaseban pending cookie kada je potreban, a provider identitet umeće tek zajednički `POST /api/racuni/registracija/dovrsi`.

`povratniPut` je dopušten samo ako odgovara eksplicitnoj allowlisti poznatih SvelteKit odredišta; lokalni `/...` path nije dovoljan sam za sebe. Apsolutni URL-ovi, `//`, backslash, kontrolni znakovi, path traversal i encoded separator varijante vraćaju `400`.

## Računi — postavke i životni ciklus (C06)

Privatni `GET /api/profil` uz postojeća profilna polja vraća samo capabilityje:

```json
{
  "autentikacija": {
    "imaLozinku": true,
    "googlePovezan": false,
    "nedavnaGoogleProvjera": false
  }
}
```

DTO ne vraća password hash, Google subject, provider tokene, handoff tokene, session token ni Google `auth_time`.

| Ruta | Uloga i dokaz |
| --- | --- |
| `PUT /api/profil/lozinka` | Promjena lokalne lozinke traži trenutnu lozinku; prvo dodavanje lokalne lozinke Google-only računu traži recent Google reauth; čuva trenutnu sesiju i opoziva druge |
| `PUT /api/profil/email` | Novi email + password ili recent Google proof; upisuje pending potvrdu, revalidira konflikte i ne mijenja provider subject |
| `DELETE /api/profil/racun` | Tijelo `{ potvrdi: true }` + isti sigurnosni dokaz; atomski uklanja auth zapise/sesije i soft-briše račun |
| `POST /api/racuni/sesija/opozovi-zastarjelu` | Idempotentni opoziv samo točnog Bearer session tokena; nikad ne postavlja ni briše HttpOnly cookie |

Za new linking lokalnog računa handoff može vratiti `401 LOZINKA_POTREBNA`, nakon čega isti browser-bound handoff smije pokušati završetak s trenutnom lozinkom. Ponovna provjera već povezanog istog Google subjecta koristi recent `auth_time` bez nove lokalne lozinke. Pogrešan token, zastarjeli session, provider conflict, izmijenjeni reset snapshot i soft-delete račun završavaju kontroliranom 401/409 greškom bez provider upisa ili mutacije identiteta.

Uspješan reset lozinke i self-delete brišu sve sesije. Promjena emaila tek nakon potvrde povećava reset verziju. Google-only reset se generira samo za aktivan, neobrisan čovjekov račun s potvrđenim emailom; legacy password račun zadržava postojeći recovery tok.

## Računi — nadimak

- `GET /api/racuni/nadimak-dostupnost?nadimak=...`: validacija formata (3–12, dopušteni znakovi), rate limit (auth prozor kad je uključen), `Cache-Control: no-store`. Odgovor `200 { ok, dostupno: true }` ili `400/409` s `kod: NEVALJAN_NADIMAK | NADIMAK_ZAUZET` (bez ID-a/emaila/vrste vlasnika). Autenticirani registrirani/admin isključuje vlastiti ID. Dostupnost nije rezervacija.
- `POST /api/racuni/registracija` zahtijeva eksplicitan valjan `nadimak` (bez email local-part fallbacka); transakcijski claim + partial UNIQUE. Konflikt nadimka → `409` s `kod: NADIMAK_ZAUZET` (odvojeno od konflikta emaila).
- `PUT /api/profil/nadimak`: gosti i dalje smiju slobodno preimenovati; registrirani/admin prolaze isti claim. Vlastita case-only promjena dopuštena. `409 NADIMAK_ZAUZET` na koliziju.
- Pravilo jedinstvenosti: aktivni `upravljac=covjek` + `vrsta in (registriran, admin)` + `obrisan_at is null`, kanonizacija `translate` (ASCII + ČĆĐŠŽ), bez locale ovisnosti. Gosti, soft-delete i legacy gost-bot „Gost” ne rezerviraju. Odobreni bot katalog i imenovani botovi rezervirani su za ljude. Postojeći ljudski duplikati pri migraciji `0080` se ne blokiraju preflightom — saniraju se sufiksima (`_N`) uz zapis u `migracija_nadimak_sanacija_0080`.

Centralni frontend helper `apiUrl()` dodaje `/api` samo poslovnim pozivima. Socket.IO zadržava postojeću adresu poslužitelja i path.

## Admin botovi

- `GET /api/admin/botovi/postavke`: trenutačni zapis (`revizija`, `konfiguracija`, `azurirano`, `azuriraoId`), zadane vrijednosti i dopuštenje brzog razvoja. Revizija 0 znači da trajni zapis još ne postoji.
- `PUT /api/admin/botovi/postavke`: tijelo `{ revizija, konfiguracija }`, potpuna strogo validirana konfiguracija. Nevaljane vrijednosti vraćaju 400, sukob očekivane revizije 409; ograničeno na 10 zahtjeva u minuti. Audit i postavke spremaju se atomarno. Novu konfiguraciju preuzimaju nove partije i epizode reda.
- `GET /api/admin/botovi/pregled`: vrijeme snapshotova, revizija postavki, sažetak fonda i botovi s rezervacijom/generacijom, stanjem motora, aktualnošću profila i planiranom akcijom. Nema upisa niti izvršavanja naredbi. Vremenski početak stanja koje izvor ne zna prikazuje se kao `null`, ne procjenjuje se iz statistike.
- `POST /api/admin/botovi`: `{ broj: 1..30, tip: 'imenovani' | 'gost' }`; stvaranje je transakcijski zaključano, provjerava konfigurirani aktivni limit/nadimak i zapisuje audit. Rate limit 3/min.
- `PUT /api/admin/botovi/:igracId/aktivacija`: `{ aktivan: boolean }`; deaktivacija sprječava nove rezervacije, oslobađa čekajuće botove i ostavlja aktivnu partiju da se dovrši. Rate limit 20/min; limit aktivnog fonda vraća 409.

Sve rute zahtijevaju admin sesiju (401 bez nje, 403 za običnog igrača) i koriste `Cache-Control: no-store`. Pregled čita memoriju procesa; ponovno pokretanje briše runtime podatke, ne trajnu konfiguraciju. Završena igra zadržana za prikaz spremljenih rezultata nije aktivno zauzeće bota.

Jednokratna zamjena fonda V5: `pnpm --filter posluzitelj zamijeni-fond-botova` ispisuje read-only preview; `-- --primijeni=DA --posluzitelj-zaustavljen=DA` primjenjuje transakciju (cilj 46 `bot-v5-imenovani-*`). U produkciji treba i `--odrzavanje-produkcije=DA`. Apply odbija uključene javne popune i trening. Uz `--ocisti-zaostale-partije=DA` (samo kad je poslužitelj zaustavljen) poništava zaostale `u_tijeku` retke nakon hard stopa. Oznaka `operativne_primjene.kljuc=fond-botova-v5` čini ponovni apply no-op. Staging/produkcijski `objava-*.sh` pokreću CLI iz release imagea nakon `stop`/`rm` aplikacije, prije recreate.

**PR09 univerzalni rang:** nakon migracije `0065_univerzalni_rang` pokreni `pnpm --filter posluzitelj backfill-univerzalni-rang` (`--usporedi`, zatim `--primijeni=DA`; u produkciji i `--odrzavanje-produkcije=DA`). Detalji: [odrzavanje.md § PR09](../07-operacije/odrzavanje.md#pr09-univerzalni-rang-backfill).

**PR11 ljestvice:** nakon deploya pokreni `pnpm --filter posluzitelj prijelaz-ljestvice-pr11` (`--usporedi`, zatim `--primijeni=DA`; u produkciji i `--odrzavanje-produkcije=DA`) za Top10 dokaze otvorenih tablica. Detalji: [odrzavanje.md § PR11](../07-operacije/odrzavanje.md#pr11-prijelaz-ljestvica-otvorene-tablice--top10).

## Vremenske ljestvice

`GET /api/ljestvice?mod=dva_igraca|tri_igraca&metrika=prosjek_bodova|niz_pobjeda&razdoblje=mjesecno|svih_vremena&prikaz=top|oko_mene` (svi parametri opcionalni; neispravna vrijednost vraća `400`). Zadani `mod` je `dva_igraca`. Stari `dnevno`/`tjedno`/`godisnje` i `cetiri_igraca` kanonski padaju na mjesečnu ljestvicu odnosno Dvoboj. Dvije zasebne ljestvice po veličini stola; pravilnici se spajaju unutar formata. Ulaz: **10** igara. Identifikacija je opcionalna; „moja” pozicija dolazi isključivo iz sesije. Odgovor (tip `OdgovorLjestvice` u `zajednicko`) sadrži najviše 10 redaka s globalnim mjestima, vlastitu poziciju i statuse za mjesečno i svih vremena, `razdoblje.do` za odbrojavanje do resetiranja i `izracunatoU` (serverski sat). Svih vremena je otključana odmah. Odgovor ima `Cache-Control: private, no-store`; poslužitelj poredak drži u memoriji najviše 30 s i nikad preko kraja razdoblja.

Stari `GET /api/ljestvica` ostaje privremeno radi kompatibilnosti (`mod=dva_igraca|1v1|tri_igraca` ili zadano Četveroboj; ulazni prag **5**; `limit` i dalje 10|100).

`GET /api/rijeci/najopasnije?limit=10|100` je javan. Svaka stavka ima `mjesto`, `rijec`, `brojEliminacija` i `objasnjenje` (`string | null`). Odgovor: `Cache-Control: public, max-age=0, must-revalidate`. Rang ostaje u procesnom cacheu do 30 s; objašnjenja se čitaju iz `objasnjenja_rijeci` nakon cachea. Admin izmjena odmah invalidira cache.

Admin (sesija `vrsta=admin`): `GET /api/admin/najopasnije-objasnjenja?filter=sve|bez|llm_nacrt|admin&q=` vraća trenutnih top 100 i sve spremljene retke izvan top 100 (`mjesto: null`, `brojEliminacija: null`). Pretraga i filteri pokrivaju cijelu tablicu, pa admin može pronaći, urediti ili obrisati objašnjenje i za riječ koja je naknadno dodana ili ispala iz top 100. `PUT /api/admin/najopasnije-objasnjenja/:rijec` `{ objasnjenje }` i `DELETE` iste putanje; prazan ili HTML tekst vraća `400`.

## Prijava riječi i igrača

`POST /api/prijave` zahtijeva identificiranog sudionika partije (`u_tijeku` ili `zavrsena`) i tijelo `{ partijaId, tip: 'za_brisanje'|'za_dodavanje', potezId?, rijec? }`. Za `za_brisanje` treba `potezId` ili `rijec` (lookup u potezima partije); za `za_dodavanje` obavezna je `rijec`. Limit je **3 + 3** po tipu i partiji. Duplikat vraća `409`, limit `429`. Bez email obavijesti.

`POST /api/prijave-igraca` — tijelo `{ partijaId, prijavljeniIgracId, razlog }` (UI šalje `pogrdan_nadimak`). Partija `u_tijeku` ili `zavrsena`; admin lista ne vraća `prijaviteljId`.

Admin (sesija `vrsta=admin`): `GET /api/admin/prijave?status=nova&tip=…`, `POST …/obrisi-rijec|dodaj-rijec|dismiss`; `GET /api/admin/prijave-igraca`, `POST …/obrisi-racun|dismiss`. Izmjene rječnika zovu `ponovoUcitaj()`. Objašnjenja najopasnijih riječi: vidi odjeljak Vremenske ljestvice.

## Naslovnica (BFF sažetak)

`GET /api/naslovnica/sazetak` zahtijeva identifikaciju (`gost` ili registrirani). Jedan odgovor za prikaz naslovnice i Headera: tanki profil (nadimak, avatar, XP/level, rang, `odigraneJavne` = N2+N3+N4 završenih javnih partija), sažetak izazova, `dnevniIzazov` (featured izazov dana), broj aktivnih misija + novosti (ili `misije: null` za gosta), broj otključanih riječi, zvjezdice dostignuća, status ljestvice te sandučić (broj nepročitanih, `zaNajavu`, prva stranica nepročitanih). `odigraneJavne` ne uključuje tutorial, trening, privatne sobe ni izazove. `Cache-Control: private, no-store`. Detaljne stranice i dalje koriste postojeće endpointe (`/profil`, `/izazovi`, `/misije`, `/profil/kolekcija`, `/profil/kolekcija/stavke`, `/dostignuca`, `/ljestvice/sazetak`, `/sanducic…`).

## Trening

`GET /api/trening/dnevni-cilj` zahtijeva identifikaciju. Vraća današnji status cilja „Odigraj 1 trening danas” (`Europe/Zagreb`). Dodjela +50 XP ide na prirodnom kraju treninga, ne na ovom GET-u.

## Misije

`GET /api/misije` zahtijeva identifikaciju. Gost dobiva stvarne dodjele bez XP-a; serverski napredak dodjele ostaje 0, a klijent prikazuje lokalni napredak iz `kaladont_misije_gost_v1`. `POST /api/misije/pregled`, zamjena i ishod ostaju 403 za gosta. `POST /api/misije/migriraj-gosta` samo za registrirani/admin račun: idempotentni replay serverskih `misije_gost_metrici`, dodjela XP-a, brisanje iskorištenih metrika; receipt ostaje. Klijentski `localStorage` nije autoritet migracije. `Cache-Control: private, no-store`.

## Kolekcija riječi

`GET /api/profil/kolekcija`, `…/rijeci` i `…/nedavno` ostaju za Zbirku (gost ili registrirani; javni profil samo registrirani/admin). Nova stranica `/kolekcija` čita sažetak i `GET /api/profil/kolekcija/stavke`.

`GET /api/profil/kolekcija/stavke` zahtijeva identifikaciju. Query: `kategorija` (postojeće kategorije kolekcije ili izostavljeno = sve leme), `rijetkost` (`sve` \| `rijetka` \| `srednje_rijetka` \| `jako_rijetka` \| `nije_rijetka`), `duljina` (`sve` \| `duga` \| `srednje_duga` \| `jako_duga`), `q` (max 40), `sort` (`najnovije` \| `abecedno` \| `najrjedje`, zadano `najnovije`), `limit` (1–50, zadano 40), `cursor`. Odgovor: `stavke[]` (`kljuc`, `rijec`, `vrsta`, `otkljucano`, `rijetkost`, `brojGrafema`, `novo`), `imaJos`, `sljedeciCursor`, `ukupnoFiltrirano`. Stupnjevi pridjeva/priloga spajaju se; `otkljucano` je najnoviji, rijetkost najrjeđi tier. Neispravan cursor, kategorija, filter ili sort vraća `400`. Ako je `DOPUSTI_VLASTITA_IMENA` isključen, `kategorija=vlastita_imena` vraća `200` s praznim popisom. `Cache-Control: private, no-store`.

## Sandučic (mailbox)

Autorizirani gost ili registrirani (`zahtijevajIdentifikaciju`). Primatelj je uvijek iz sesije; klijent ne bira tuđi pretinac. Odgovori imaju `Cache-Control: private, no-store`. Po igraču ostaje najviše 20 najnovijih poruka; starije od 3 dana i višak iznad limita brišu se pri upisu i periodički.

| Operacija | Ruta | Opis |
|---|---|---|
| Sažetak | `GET /api/sanducic/sazetak` | `brojNeprocitanih` + paket `zaNajavu` (nenajavljene i nepročitane) |
| Lista | `GET /api/sanducic?cursor=…&limit=…` | Najnovije prve; default/cap `limit=20`; feed prikazuje `naslov` + `tekst` |
| Detalj | `GET /api/sanducic/:id` | Jedna vlastita poruka (deep-link) |
| Pročitaj | `POST /api/sanducic/procitano` | Tijelo `{ ids: string[] }` — idempotentno |
| Pročitaj sve | `POST /api/sanducic/procitano-sve` | Označava nepročitane do `doAt` (uključivo). Sam ulazak u `/obavijesti` ovu rutu **ne** šalje; šalje je izlazak s `doAt` = trenutak ulaska (#183) ili gumb **Označi sve pročitano** s `doAt` = sada. Granica ne proguta kasnije poruke |
| Potvrdi najavu | `POST /api/sanducic/najavi` | Tijelo `{ ids: string[] }` — samo stvarno prikazani paket |
| Obriši sve | `POST /api/sanducic/obrisi-sve` | Hard-delete svih vlastitih poruka |
| Seed (samo development/test) | `POST /api/sanducic/test` | Ručni/E2E umetak poruke; nije dostupno u staging/production |

UI viewer: `/obavijesti` (feed, filteri `Sve`/`Nagrade`/`Sistem`/`Igra` na klijentu, gumb **Označi sve pročitano**; oznake nepročitanih ostaju do izlaska ili ručnog označavanja). Socket signal `sanducic:promjena` (bez privatnog sadržaja) potiče klijent na ponovni dohvat sažetka.

Periodični tipovi: `forma_10` (javni Dvoboj/Četveroboj, svakih 10 igara toga moda, snapshot forme) i `gost_sazetak_5` (gost, svakih 5 dovršenih igara svih načina). Baseline postojećih igrača troši već dosegnute pragove bez poplave pošte; trening porazi u povijesti nisu pouzdano rekonstruibilni.