# Animacije sučelja

Temeljni motion sustav Kaladonta (C02–C04 / KT1 / #217). Dekorativne animacije su eksplicitni opt-in; gameplay, navigacija i učitavanje podataka nikad ne ovise o njima.

## Korisničke postavke

| Postavka | LocalStorage | Zadano | Napomena |
|---|---|---|---|
| Animacije sučelja | `kaladont_animacije_sucelja_v1` | uključeno | HTML atribut `data-animacije-sucelja="iskljucene"` kad je isključeno |
| Animirana pozadina | `kaladont_animirana_pozadina_v1` | uključeno | Neovisna; padajuće riječi na naslovnici |

Efektivna dozvola UI animacija:

```ts
animacijeSuceljaDopustene =
  animacijeSuceljaSpremne && animacijeSuceljaUkljucene && !smanjenoKretanje
```

`animacijeSuceljaSpremne` ostaje `false` dok root layout ne završi inicijalizaciju postavke i prvi sync `prefers-reduced-motion`. JS potrošači **ne** smiju pokrenuti dekorativni efekt dok je `animacijeSuceljaDopustene` false — CSS pre-paint ionako gasi klase, ali store signal sprječava rane one-shot mountove.

`prefers-reduced-motion: reduce` ima prednost, ali ne mijenja spremljenu preferenciju. Prekidači su na `/postavke` (sekcija Animacije).

Javni API: `aplikacije/web/src/lib/postavke-animacije.ts`

- `animacijeSuceljaUkljucene`, `smanjenoKretanje`, `animacijeSuceljaSpremne`, `animacijeSuceljaDopustene`
- `inicijalizirajAnimacijeSucelja()`, `postaviAnimacijeSucelja(boolean)`, `postaviSmanjenoKretanje(boolean)`, `oznaciAnimacijeSuceljaSpremnima()`
- postojeći API animirane pozadine ostaje nepromijenjen
- Setteri sučelja i reduced motiona ne mutiraju store na SSR-u (browser guard prije mutacije)

Inicijalizacija UI postavke ide samo iz root `+layout.svelte` (plus pre-paint u `app.html`). Ne čitati storage ponovno na svakoj navigaciji.

## Centralni tokeni

Definirani u `aplikacije/web/src/lib/animacije/animacije.css`:

| Token | Vrijednost |
|---|---|
| `--anim-trajanje-brzo` | 100ms |
| `--anim-trajanje-hover` | 150ms |
| `--anim-trajanje-standard` | 300ms |
| `--anim-trajanje-slide` | 180ms |
| `--anim-trajanje-pop` | 300ms |
| `--anim-stagger-korak` | 60ms |
| `--anim-stagger-max` | 240ms |
| `--anim-pomak` | 10px |
| `--anim-skala-pritisak` | 0.97 |
| `--anim-ease-ulaz` | cubic-bezier(0.2, 0.8, 0.2, 1) |
| `--anim-ease-standard` | ease-out |

Isti tokeni na desktopu i mobitelu. Ne duplicirati trajanja u komponentama.

## Opt-in obrasci

| Klasa | Namjena |
|---|---|
| `.animacija-ulaz` | Jednokratni fade-up (opacity 0.5→1, translateY 10px→0, 300ms) |
| `.animacija-stagger` | Isti ulaz + odgoda preko `--anim-indeks` (korak 60ms, max 240ms) |
| `.animacija-fade` | Opacity-only ulaz (0.5→1, bez transforma) — kad hover/press/tooltip/radio već koriste transform |
| `.animacija-fade-stagger` | Opacity-only + stagger cap |
| `.animacija-pop` | Nagrade / zvjezdice (scale 0.96 → 1.035 → 1, 300ms) |
| `.animacija-pritisak` | Feedback na `:active` (scale 0.97); transition `opacity` (150ms) + `transform` (100ms) |
| `.animacija-pritisak--unutarnji` | Scale na child (`.header-ikona` / `.header-avatar` / `.ikona`); hitbox ostaje stabilan |
| `.animacija-slide` | Pomoćni paneli (180ms); npr. profilni izbornik |

**Fade-up vs fade:** fade-up za statične uvodne blokove bez transform konflikta; fade kad element ima hover lift, press scale, radio geometriju ili tooltip pretka.

Press klasu stavljati samo na `a`/`button` koji već imaju globalni opacity hover. Ne nametati opacity transition drugim elementima.

## One-shot helper

`aplikacije/web/src/lib/animacije/jednokratni-ulaz.ts` → `pokreniJednokratniUlaz(el, { klasa, imeAnimacije, onOcisceno? })`.

- Gate na `animacijeSuceljaDopustene`; skip = potrošeno (jedan ciklus po elementu+klasi, WeakMap).
- Cleanup: `animationend` / `animationcancel` (target + animationName), permission→false, eksplicitni cancel/unmount, zamjena novim ciklusom.
- `onOcisceno` se zove točno jednom nakon stvarnog cleanupa.
- Stari cleanup handle ne dira novi ciklus na istom elementu+klasi.
- Dječji animation event ne završava roditelja.
- Nema globalnog registra ni upravljanja vidljivošću/navigacijom.

Kolekcije: `stvoriPraceneUlaze()` u `praceni-ulazi.ts` — automatski skida zapis na kraj (ne ovisi o omotaču oko helper cleanup-a).

Klase se **ne** stavljaju u statični SSR markup. Ulaz se pokreće iz `onMount` (prvi dolazak / refresh) i SPA `afterNavigate` — bez `backwards`/`both` fill, bez skrivanja sadržaja, bez odgađanja interakcija.

## Reduced motion i gašenje

1. `html[data-animacije-sucelja='iskljucene']` → `animation: none` na ulaznim klasama; `transition: none` na `.animacija-pritisak` i unutarnjem press childu — hover opacity/boje ostaju kao trenutačna stanja
2. `@media (prefers-reduced-motion: reduce)` → isto

Kill switch **ne** forsira `transform: none` ni `opacity: 1`.

## C03 — migrirane zajedničke komponente

| Migrirano | Napomena |
|---|---|
| PrekidacPostavke / PrekidacTeme / KontrolePristupacnosti | Dekorativni transition 180ms; checked `translateX` ostaje |
| Podizbornik, ProfileTabs | Press na tab gumbe |
| Header / Sanducic | Press na unutarnji vizualni sloj (`--unutarnji`) |
| Profilni izbornik | Helper + generation token; `afterNavigate` zatvara |
| KarticaMisije `.gumb-akcija` | Press samo na zamjenu |

## C04 / KT1 — rute odabira igre

| Ruta | Ulaz | Napomena |
|---|---|---|
| `/` | Hard load + SPA: profil fade-up + fade-stagger kartica | Bez press na nav kartice (hover lift); Brza igra odmah |
| `/trening` | Hard load + SPA: uvod fade-up + grupe fade | `kontroler.zapocni` netaknut |
| `/soba/kreiraj` | Hard load + SPA: uvod fade-up; grupe fade | Sažetak bez animacije brojki |
| `/izazovi` | Hard load + SPA naslov; prvi katalog; level fade; popup slide | Opacity-only kartice; max 5 stagger |
| `/soba/[kod]` | Prvi snapshot shell; join via `igracId` diff; cancel na `u_tijeku` | Reconnect ne replaya shell; leave/recovery netaknuti |

| Namjerno preskočeno | Razlog |
|---|---|
| Press scale na `.navigacijska-stavka` | Konflikt s hover `translateY` |
| Transform ulaz na karticama izazova | PojamPomoc / stacking |
| `/zagrijavanje`, `/red`, `/partija/*` | Gameplay / C06 |
| Scroll reveal / IntersectionObserver | Izvan opsega |

## Zabrane

- Ne animirati root layout, gameplay (red, timer, kraj), mobilni fokus, socket/navigaciju.
- Ne koristiti Svelte `transition:` / outro za prolazne ekrane igre.
- Ne koristiti `transition: all`, animacije width/height/margin/top/left, blur/filter, trajni `will-change`.
- Ne stavljati `transform` na root ili roditelje fixed/sticky elemenata (novi containing block).
- Animacija nikad ne odgađa interakciju, omogućavanje gumba, prikaz rezultata ni učitavanje podataka.
- Ne uvoditi paralelne motion sustave — koristiti ove tokene i klase.
