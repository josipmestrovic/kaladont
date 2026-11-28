# Inventura odbrojavanja (#177)

Statička inventura prijelaznih odbrojavanja i upute za staging dijagnostiku (Commit 1). Funkcionalni rokovi (potez 30/15 s, dokaz, matchmaking, reconnect, bot tempo…) **nisu** predmet skraćivanja.

**Commit 3:** prijelazni prikazi koriste zajednički klijentski sat (`klijentski-sat` + `odbrojavanje-prikaz`) nad apsolutnim ISO rokovima i RTT/pasivnim `serverVrijemeIso`.

**Commit 4:** trajanja ujednačena u `zajednicko` (`odgodaPrikazaRezultataMs`).

**Commit 5:** Trening/Izazov — Client Ready: `partija:pocetak` s `fazaPocetka: 'priprema'` (bez `pocetakIso`), klijent šalje `partija:spreman`, zatim server objavljuje `pocetakIso` (+ 3000 ms). Maksimalno čekanje `MAX_CEKANJE_SPREMNOSTI_POCETKA_MS` (5000 ms); timeout prekida pripremu (Izazov → `tehnicki_prekinuto`). Brza igra i privatne sobe bez Client Ready.

**Commit 6:** vremenski osjetljivi SFX (`odbrojavanje-single-count-sound`, `pocetak-partije`, `pred-istek-vremena`, `partija-kraj`) preko Web Audio API-ja (`audio-web-kontekst` + `audio-manager`). Tickovi se unaprijed zakazuju prema zajedničkom satu (`AudioContext.currentTime`), s tolerancijom kašnjenja 150 ms samo za aktualnu sekundu; stanja `zakazan` / `nastupio` / `otkazan`. Ostali SFX ostaju na HTML Audio. Client Ready i dalje ne čeka audio preload. Staging dijagnostika: `audio_schedule`, `audio_source_start` (nije fizički audible), `audio_cancel`, `audio_fallback`, `audio_stale_skip`.

**Završna stabilizacija:** HTML fallback ponovno provjerava valjanost ticka i nakon `canplay`/retry; `AudioContext` suspend/interrupted → revalidacija tek kad je `running` i tab vidljiv; napuštanje partije tijekom `resume` awaita ne re-zakazuje staru fazu; soft timeout `RESUME_TIMEOUT_MS` (2 s); obični HTML SFX ne dijele generaciju s WA fallbackom. Client Ready: `prekinutiAttempti` se čisti nakon uspješnog starta / uspješnog tehnicki upisa; DB retry se otkazuje pri `voditelj.zaustavi()` (gašenje servera); post-CAS status sprečava dupliciranje sesije.

## Prijelazna odbrojavanja (aktualni kod)

| Prijelaz | Trajanje u kodu | Server izvor | Klijentski prikaz | Zvuk |
| --- | ---: | --- | --- | --- |
| Početak partije (svi konteksti) | 3000 ms | `ODGODA_POCETKA_PARTIJE_MS` → `pocetakIso` (+ `serverVrijemeIso`); Trening/Izazov tek nakon `partija:spreman` | Lobby `/red` ili `PocetnoOdbrojavanje` na stolu (prije toga „Igra počinje…”) | `odbrojavanje-single-count-sound` zakazan preko Web Audio (vizual i dalje poll) |
| Nova runda / izbor sistemske riječi | 5000 ms | `TRAJANJE_IZBORA_SUSTAVA_MS` → `istekIzboraIso` (+ `serverVrijemeIso`) | „Nova runda za…” na `/partija` | isto |
| Rezultati javna / privatna | 5000 ms | `ODGODA_PRIKAZA_REZULTATA_MS` → `prikazRezultataOdIso` | „Rezultati za…” | isto |
| Rezultati Treninga | 3000 ms | `ODGODA_PRIKAZA_REZULTATA_TRENING_MS` | isto | isto |
| Rezultati Izazova | 3000 ms | `ODGODA_PRIKAZA_REZULTATA_IZAZOV_MS` → `resultsVisibleAtIso` / `prikazRezultataOdIso` | isto | isto |

**Napomene o usklađenosti dokumenata:** `docs/05-ux-ui/ekrani.md` još spominje 6 s za privatni start; staging/prod Compose koristi 3000 ms. `protokol-poruka.md` ponegdje spominje 8 s za sustav-bira; motor koristi 5 s.

## Funkcionalni rokovi (ne dirati u #177 zbog limata 5 s)

- Potez: `TRAJANJE_POTEZA_MS` (staging/prod 30 s; izazov 15/30)
- Dokazivanje nastavka, tolerancija prekida, neaktivnost treninga, hold sobe 15 s, retry spremanja rezultata

## Dijagnostika — aktivacija

### Server (staging Compose)

- Env: `DIJAGNOSTIKA_ODBROJAVANJA=true` (u `docker-compose.staging.yml`).
- Produkcija: flag **mora** biti `false`; boot baca grešku ako je `true`.
- Logovi: `console.info('[odbrojavanje]', <json>)` — događaji `prep_start`, `client_ready`, `ready_timeout`, `announce`, `schedule`, `fire`, `izbor_rijeci`, `runda_emit`.

### Klijent (staging / lokalni development)

Dvostruki prekidač: runtime `okruzenje` ∈ {`staging`,`development`} **i** opt-in.

**Uključivanje**

1. Otvori staging s queryjem: `?dijagnostika=odbrojavanje` (sprema se u `localStorage`), ili
2. U konzoli: `__kaladontDijagnostika.ukljuci()`

**Isključivanje**

1. `?dijagnostika=0`, ili
2. `__kaladontDijagnostika.iskljuci()`

**Status / izvoz**

```js
__kaladontDijagnostika.status()
__kaladontDijagnostika.izvezi()   // ispis + povrat JSON stringa ring buffera
```

Na produkciji API nije izložen; pozivi s queryjem nemaju učinka.

## Reprodukcija mjerenja

1. Zabilježi deploy SHA, uređaj, browser.
2. Cold start Treninga, zatim warm; isto za Izazov.
3. Usporedi Brzu igru (lobby countdown prije goto) i privatnu sobu.
4. Uskladi server logove i klijentski izvoz po `traceId` = `partijaId|faza|deadlineIso`.
5. Ne tvrdi uzrok dok nema staging tracea na ovom SHA-u.

## Korelacija hipoteza

| Hipoteza | Signatura |
| --- | --- |
| Clock skew | `preostaloMsDateNow` ≠ `preostaloMsPomakSata`; longtask≈0 |
| Navigacija / kasni mount | `receive_pocetak` ranije, `goto_end`/`countdown_mount` tek kad preostaje &lt;2 s |
| Main thread / render | `longtask.startTimeMs`+`durationMs` se poklapaju s `preload`; `paint` kasni iza `tick` |
| Preload | `zavrsni_chunk_idle_scheduled` ≠ `zavrsni_chunk_load_start` (idle zakazan vs stvarni load) |
| Audio | `audio_play_promise` ≠ `audio_playing` (Promise vs HTMLMediaElement `playing`); kontekst nosi partija/faza/deadline/broj |

## Staging QA checklista (#177)

Deploy ovog SHA-a na staging. Za svaki uređaj zabilježi: browser, cold/warm, `traceId`, rezultat.

### Uređaji

- [ ] Desktop Chrome (ili Edge)
- [ ] Android Chrome
- [ ] iOS Safari

### Timers (sva tri pravilnika gdje ima smisla)

| Tok | Brza | Trening | Izazov | Privatna |
| --- | --- | --- | --- | --- |
| Početno odbrojavanje (~3 s) | [ ] | [ ] | [ ] | [ ] |
| Izbor sistemske riječi (~5 s) | [ ] | [ ] | [ ] | [ ] |
| Timer poteza | [ ] | [ ] | [ ] | [ ] |
| Dokazivanje nastavka | [ ] | — | — | [ ] |
| Prikaz rezultata | [ ] | [ ] | [ ] | [ ] |
| Terminalni status Izazova | — | — | [ ] | — |

### Client Ready (Trening / Izazov)

- [ ] Cold start: „Igra počinje…” → spreman → 3→2→1
- [ ] Timeout bez spremanosti → čist retry (Izazov: `tehnicki_prekinuto`, bez kazne)
- [ ] Napuštanje tijekom pripreme → isti čist retry
- [ ] Reconnect / refresh tijekom pripreme i tijekom odbrojavanja
- [ ] Uzastopne partije / novi pokušaj Izazova bez dupliciranja

### Audio

- [ ] Web Audio tickovi sinkronizirani s brojkama (bez kasnog „3” nakon „2”)
- [ ] HTML fallback (npr. nakon background taba) ne svira propuštene tickove
- [ ] Mute / volumen; ostali SFX (chat, klik) ne nestaju zbog countdown fallbacka
- [ ] Izlazak iz čekaonice / partije gasi zakazane zvukove

### Navigacija / preload

- [ ] Goto na stol ne „pojede” countdown
- [ ] Odgođeni konfeti / završni chunkovi ne blokiraju start; stale-guard sprječava primjenu nakon napuštanja

### Dijagnostika

1. `?dijagnostika=odbrojavanje` → cold/warm Trening + Izazov
2. `__kaladontDijagnostika.izvezi()` + server `[odbrojavanje]` po `traceId`
3. Usporedi Brzu (lobby) vs stolni countdown
