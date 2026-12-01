# Animacije sučelja

Temeljni motion sustav Kaladonta (C02 / #217). Dekorativne animacije su eksplicitni opt-in; gameplay, navigacija i učitavanje podataka nikad ne ovise o njima.

## Korisničke postavke

| Postavka | LocalStorage | Zadano | Napomena |
|---|---|---|---|
| Animacije sučelja | `kaladont_animacije_sucelja_v1` | uključeno | HTML atribut `data-animacije-sucelja="iskljucene"` kad je isključeno |
| Animirana pozadina | `kaladont_animirana_pozadina_v1` | uključeno | Neovisna; padajuće riječi na naslovnici |

Efektivna dozvola UI animacija:

```ts
animacijeSuceljaDopustene = animacijeSuceljaUkljucene && !smanjenoKretanje
```

`prefers-reduced-motion: reduce` ima prednost, ali ne mijenja spremljenu preferenciju. Prekidači su na `/postavke` (sekcija Animacije).

Javni API: `aplikacije/web/src/lib/postavke-animacije.ts`

- `animacijeSuceljaUkljucene`, `smanjenoKretanje`, `animacijeSuceljaDopustene`
- `inicijalizirajAnimacijeSucelja()`, `postaviAnimacijeSucelja(boolean)`, `postaviSmanjenoKretanje(boolean)`
- postojeći API animirane pozadine ostaje nepromijenjen

Inicijalizacija UI postavke ide samo iz root `+layout.svelte` (plus pre-paint u `app.html`). Ne čitati storage ponovno na svakoj navigaciji.

## Centralni tokeni

Definirani u `aplikacije/web/src/lib/animacije/animacije.css`:

| Token | Vrijednost |
|---|---|
| `--anim-trajanje-brzo` | 100ms |
| `--anim-trajanje-standard` | 200ms |
| `--anim-trajanje-slide` | 180ms |
| `--anim-trajanje-pop` | 300ms |
| `--anim-stagger-korak` | 40ms |
| `--anim-stagger-max` | 160ms |
| `--anim-pomak` | 8px |
| `--anim-skala-pritisak` | 0.97 |
| `--anim-ease-ulaz` | cubic-bezier(0.2, 0.8, 0.2, 1) |
| `--anim-ease-standard` | ease-out |

Isti tokeni na desktopu i mobitelu. Ne duplicirati trajanja u komponentama.

## Opt-in obrasci

| Klasa | Namjena |
|---|---|
| `.animacija-ulaz` | Jednokratni fade-up (opacity ~0.85→1, translateY 8px→0, 200ms) |
| `.animacija-stagger` | Isti ulaz + odgoda preko `--anim-indeks` (korak 40ms, max 160ms) |
| `.animacija-pop` | Nagrade / zvjezdice (scale 0.96 → 1.035 → 1, 300ms) |
| `.animacija-pritisak` | Feedback na `:active` (scale 0.97, 100ms); ne na disabled |
| `.animacija-slide` | Pomoćni elementi (180ms); ne globalno na toastove |

Primjer:

```html
<article class="animacija-ulaz">…</article>
<li class="animacija-stagger" style="--anim-indeks: 2">…</li>
<button type="button" class="animacija-pritisak">…</button>
```

## One-shot ugovor

Ulazne klase (`.animacija-ulaz`, `.animacija-stagger`, `.animacija-pop`, `.animacija-slide`) su **privremeni** opt-in, ne trajni markeri.

1. Dodaj klasu kad element treba ući.
2. Na `animationend` skini klasu.
3. Ne ostavljaj klasu trajno na DOM-u — ponovno uključivanje animacija inače može replayati sve.

Nema globalnog lifecycle enginea; potrošač osigurava one-shot ponašanje.

## Reduced motion i gašenje

Dvije neovisne zaštite gase samo `.animacija-*` klase (ne `* { animation: none }`):

1. `html[data-animacije-sucelja='iskljucene']`
2. `@media (prefers-reduced-motion: reduce)`

CSS zaštita radi i prije hidratacije (pre-paint u `app.html`).

## Zabrane

- Ne animirati root layout, gameplay (red, timer, kraj), mobilni fokus, socket/navigaciju.
- Ne koristiti Svelte `transition:` / outro za prolazne ekrane igre.
- Ne koristiti `transition: all`, animacije width/height/margin/top/left, blur/filter, trajni `will-change`.
- Ne stavljati `transform` na root ili roditelje fixed/sticky elemenata (novi containing block).
- Animacija nikad ne odgađa interakciju, omogućavanje gumba, prikaz rezultata ni učitavanje podataka.
- Ne uvoditi paralelne motion sustave — koristiti ove tokene i klase.
