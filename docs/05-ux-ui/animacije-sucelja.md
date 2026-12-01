# Animacije sučelja

Temeljni motion sustav Kaladonta (C02 / #217). Dekorativne animacije su eksplicitni opt-in; gameplay, navigacija i učitavanje podataka nikad ne ovise o njima.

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
| `.animacija-pritisak` | Feedback na `:active` (scale 0.97); transition `opacity` (150ms) + `transform` (100ms) da ne pregazi globalni hover |
| `.animacija-slide` | Pomoćni paneli (180ms); npr. profilni izbornik |

Press klasu stavljati samo na `a`/`button` koji već imaju globalni opacity hover. Ne nametati opacity transition drugim elementima.

Primjer:

```html
<article class="animacija-ulaz">…</article>
<li class="animacija-stagger" style="--anim-indeks: 2">…</li>
<button type="button" class="animacija-pritisak">…</button>
```

## One-shot ugovor

Ulazne klase (`.animacija-ulaz`, `.animacija-stagger`, `.animacija-pop`, `.animacija-slide`) su **privremeni** opt-in, ne trajni markeri. Nema globalnog lifecycle enginea — potrošač osigurava one-shot.

### Obavezni cleanup

Skini klasu (ili označi „potrošeno”) u svim ovim slučajevima:

| Događaj | Ponašanje |
|---|---|
| `animationend` | Klasa se skida; animacija je potrošena. |
| `animationcancel` | Klasa se skida; animacija je potrošena (npr. kill switch usred izvođenja). |
| Isključivanje animacija tijekom izvođenja | CSS gasi `animation`; potrošač i dalje skida klasu / bilježi potrošeno. |
| Mount dok su animacije isključene | Ne dodavaj ulaznu klasu **ili** odmah označi potrošeno bez pokretanja. Jednokratna prilika je potrošena. |
| Promjena `prefers-reduced-motion` usred animacije | Isto kao cancel: skini klasu, potrošeno. |
| Ponovno uključivanje animacija | Ne replayaj stare elemente. Samo **novi** opt-in nakon uključivanja smije animirati. |

Jednokratna animacija smatra se **potrošenom i ako je preskočena** zbog korisničke ili OS postavke. Ne čuvaj „na čekanju” klasu da bi se kasnije sama pokrenula.

Preporučeni obrazac:

```ts
function pokreniUlaz(el: HTMLElement) {
  if (!get(animacijeSuceljaDopustene)) {
    // Preskočeno = potrošeno; nema odgode za kasniji replay.
    return;
  }
  const zavrsi = () => {
    el.classList.remove('animacija-ulaz');
    el.removeEventListener('animationend', zavrsi);
    el.removeEventListener('animationcancel', zavrsi);
  };
  el.addEventListener('animationend', zavrsi);
  el.addEventListener('animationcancel', zavrsi);
  el.classList.add('animacija-ulaz');
}
```

## Reduced motion i gašenje

Dvije neovisne zaštite gase samo naše motion efekte (ne `* { animation: none }`):

1. `html[data-animacije-sucelja='iskljucene']` → `animation: none` na ulaznim klasama; press se ne primjenjuje
2. `@media (prefers-reduced-motion: reduce)` → isto

Kill switch **ne** forsira `transform: none` ni `opacity: 1`. Elementi zadržavaju vlastiti transform i opacity.

Press se aktivira samo uz `prefers-reduced-motion: no-preference` i bez atributa isključenih animacija; transition je na baznom selektoru radi glatkog povratka.

CSS zaštita radi i prije hidratacije (pre-paint u `app.html`).

## C03 — migrirane zajedničke komponente

| Migrirano | Napomena |
|---|---|
| PrekidacPostavke / PrekidacTeme / KontrolePristupacnosti | Dekorativni transition 180ms (`--anim-trajanje-slide`); checked `translateX` ostaje funkcionalan |
| Podizbornik, ProfileTabs | Press na tab gumbe |
| Header akcije, profil-gumb, SanducicIkona | Press |
| Profilni izbornik | One-shot `.animacija-slide` pri otvaranju; zatvaranje trenutno |
| KarticaMisije `.gumb-akcija` | Press samo na zamjenu |

| Namjerno preskočeno | Razlog |
|---|---|
| DostignuceKartica | Informativna; ulaz u C05 |
| AudioKontrola | Slider/mute; bez pressa |
| ModalIgraj | Legacy, 0 importa |
| Naslovnica navigacijske kartice | C04 |
| Gameplay kontrole | Stabilnost #215 |

Prekidači: `html[data-animacije-sucelja='iskljucene']` i reduced motion gase samo transition; ručica i dalje skače u checked položaj.

## Zabrane

- Ne animirati root layout, gameplay (red, timer, kraj), mobilni fokus, socket/navigaciju.
- Ne koristiti Svelte `transition:` / outro za prolazne ekrane igre.
- Ne koristiti `transition: all`, animacije width/height/margin/top/left, blur/filter, trajni `will-change`.
- Ne stavljati `transform` na root ili roditelje fixed/sticky elemenata (novi containing block).
- Animacija nikad ne odgađa interakciju, omogućavanje gumba, prikaz rezultata ni učitavanje podataka.
- Ne uvoditi paralelne motion sustave — koristiti ove tokene i klase.
