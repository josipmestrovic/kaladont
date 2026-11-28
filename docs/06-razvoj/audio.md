# Razvoj zvukova

> **Status:** implementirano. UX ugovor je u [zvukovi.md](../05-ux-ui/zvukovi.md).

## Vlasništvo nad reprodukcijom

Jedan browser-only ulaz:

```text
aplikacije/web/src/lib/audio-manager.ts
aplikacije/web/src/lib/audio-web-kontekst.ts  (#177 Commit 6)
```

Komponente ne stvaraju vlastite `Audio` / `AudioContext` objekte. Audio manager je jedini vlasnik:

- učitavanja i cacheiranja asseta (HTML Audio za većinu SFX; Web Audio bufferi za 4 vremenski osjetljiva);
- mute i volume postavke (jedan store → HTML volume + Web Audio master Gain);
- `localStorage` ključa `kaladont_audio_postavke_v1`;
- aktivacije nakon korisničke akcije + `AudioContext.resume()`;
- HTML `play()` retry i Web Audio fallback bez dvostrukog zvuka;
- zakazivanja odbrojavanja (`zakaziZvukoveOdbrojavanja`) prema klijentskom satu;
- SSR-safe ponašanja.

**Web Audio (samo):** `odbrojavanje-single-count-sound`, `pocetak-partije`, `pred-istek-vremena`, `partija-kraj`. Asseti ostaju MP3 u `static/zvukovi/`.

### Web Audio vs HTML fallback (#177)

- Tickovi odbrojavanja zakazuju se unaprijed (`AudioContext.currentTime`) prema klijentskom satu; tolerancija kašnjenja **150 ms** samo za aktualnu sekundu.
- HTML fallback za tick ponovno provjerava vremensku valjanost i nakon asinkronog `canplay` / retry / `play` — propušteni tick se ne svira.
- `suspended` / `interrupted` ne radi auto-resume; po povratku u `running` (i vidljiv tab) raspored se revalidira. Soft timeout resumea: 2 s. Napuštanje partije tijekom awaita poništava re-zakazivanje.
- Mute/volumen: master Gain = korisnički volumen; per-event Gain = relativno pojačanje. Obični HTML SFX (chat, klik…) koriste per-element generaciju i **ne** dijele invalidaciju s WA zahtjevima.

Predloženi javni API:

```text
inicijaliziraj()
aktiviraj()
pusti(zvuk)
postaviVolumen(vrijednost)
postaviGlasnocu(vrijednost) — kao postaviVolumen, ali dodatno skida mute (npr. pomak slidera dok je utišano)
postaviUtišano(utišano)
dohvatiVolumen()
jeUtišano()
```

Audio manager ne smije rušiti UI ako browser nema dostupan audio uređaj ili odbije reprodukciju.

## Asseti

Planirana lokacija je:

```text
aplikacije/web/static/zvukovi/
```

Imena trebaju biti semantička i bez vezanja uz osobu ili biblioteku, primjerice:

```text
ulazak-u-sobu.mp3
izlazak-iz-sobe.mp3
odbrojavanje-single-count-sound.mp3
pocetak-partije.mp3
pred-istek-vremena.mp3
potez-prihvacen.mp3
potez-odbijen-1.mp3
potez-odbijen-2.mp3
potez-odbijen-3.mp3
tvoj-red.mp3
eliminacija.mp3
partija-kraj.mp3
klik-misa.mp3
hover-efekt.mp3
chat-poruka.mp3
applause-cheering.mp3
```

Svaki asset mora imati poznatu licencu ili biti izrađen za Kaladont. Ne kopirati prepoznatljive zvukove iz drugih igara, filmova ili aplikacija. Za svaki vanjski asset zapisati izvor, licencu i datum provjere izvan koda ili u kratkoj audio licenci uz assete.

Asseti trebaju biti kratki, normalizirane glasnoće i dovoljno mali za web. Ne dodavati pozadinsku glazbu bez nove UX odluke.

## Mjesta integracije

- `Header.svelte`: mute i volume kontrola.
- `AudioKontrola.svelte`: inicijalizira postavke i globalne UI klik/hover listenere (jednom, idempotentno) za sve gumbe i linkove u aplikaciji (`app.css` dodaje prateći hover opacity).
- `red/+page.svelte`: ulazak/izlazak, odbrojavanje po sekundi i početak partije.
- `partija/[id]/+page.svelte`: Socket.IO događaji za potez, eliminaciju, novu rundu; kraj partije pušta se tek na prikazu konačnih rezultata.
- `TimerPrsten.svelte`: upozorenje pred istek poteza kad prsten uđe u zadnjih 5s.
- `stanje-igre.svelte.ts`: semantičko stanje i zaštita od ponovnog okidanja.
- `socket.ts`: lifecycle veze; ne stavljati rasute audio pozive ovdje.
- `paketi/zajednicko/src/protokol.ts`: izvor tipiziranih događaja, bez promjene protokola ako postojeći događaji nose dovoljno podataka.

## Testiranje

Unit testovi audio managera trebaju pokriti:

- zadanu glasnoću i učitavanje iz `localStoragea`;
- spremanje promjene volumea i mutea;
- volume 0;
- odbijeni `play()` bez rušenja aplikacije;
- cooldown;
- deduplikaciju istog semantičkog događaja;
- SSR okruženje bez `window`, `document` i `localStorage`.

Integracijski testovi trebaju potvrditi:

- dva ista `red:stanje` događaja daju jedan ulazni/izlazni signal;
- reconnect ne proizvodi lažni ulazak;
- odbijena riječ svira samo autoru poteza;
- prihvaćena riječ svira samo autoru poteza;
- `tvoj-red` svira samo jednom pri prijelazu;
- eliminacija i nova runda sviraju svima jednom;
- kraj partije ne svira više puta.

Ručno na desktopu i mobitelu provjeriti prvi klik, mute, refresh postavke, ulazak/izlazak, countdown, prihvaćenu i odbijenu riječ, red, eliminaciju, novu rundu i kraj partije u više sesija.

Ne testirati samo postoji li zvuk; testirati i kome se zvuk reproducira.
