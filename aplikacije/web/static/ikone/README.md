# Kaladont — ilustracije događaja

12 PNG datoteka, svaka 320 × 320 px, RGBA, transparentna pozadina.

Izrađeno ugrađenim Imagegenom uz prethodne Kaladont ikonice kao stilske reference. Paleta: #1d6f5c, #fdfaf2, #f4c95d, #e4572e, #1a1815, s tonovima za sjene i odsjaje.

Ilustracije nemaju natpise, imena igrača ili broj plasmana. Sve dinamičke informacije dodaju se kroz kod.

| Datoteka | Namjena |
|---|---|
| `49-ispadanje.png` | Ispadanje |
| `50-istek-vremena.png` | Istek vremena |
| `51-ne-znam.png` | Predaja poteza |
| `52-cekanje-igraca.png` | Čekanje igrača |
| `53-nova-runda.png` | Nova runda |
| `54-ponovno-povezivanje.png` | Ponovno povezivanje |
| `55-igra-nedostupna.png` | Igra nije dostupna |
| `56-nova-razina.png` | Nova razina |
| `57-novo-dostignuce.png` | Novo dostignuće |
| `58-promatranje-igre.png` | Promatranje igre |
| `59-postolje-2-igraca.png` | Postolje za 2 igrača |
| `60-postolje-4-igraca.png` | Postolje za 4 igrača |
| `predaja-x.webp` | Predaja poteza (X) — desktop i mobilni |
| `enter-desktop.webp` | Pošalji (Enter) — desktop |
| `enter-mobile.webp` | Pošalji (Enter) — mobilni |
| `enter-desktop-streak-3.webp` | Pošalji — desktop, niz 3 |
| `enter-desktop-streak-6.webp` | Pošalji — desktop, niz 6 |
| `enter-desktop-streak-9.webp` | Pošalji — desktop, niz 9 |
| `enter-desktop-streak-12.webp` | Pošalji — desktop, niz 12 |
| `enter-mobile-streak-3.webp` | Pošalji — mobilni, niz 3 |
| `enter-mobile-streak-6.webp` | Pošalji — mobilni, niz 6 |
| `enter-mobile-streak-9.webp` | Pošalji — mobilni, niz 9 |
| `enter-mobile-streak-12.webp` | Pošalji — mobilni, niz 12 |

`asset-map.json` povezuje semantičke ID-eve i datoteke. `postolja.json` sadrži položaje i veličine avatara na postoljima. `UGRADNJA.md` opisuje konkretna stanja i komponente u pregledanom repozitoriju.

Streak varijante se ne učitavaju na početnoj stranici. Tijekom gameplaya sljedeći prag učitava se u `requestIdleCallback`, a izmjena se prikazuje crossfade prijelazom između dva sloja.

Postolja namjerno imaju velik proziran prostor iznad platformi. Nemoj ih automatski obrezivati ili centrirati prema neprozirnom sadržaju: taj je prostor namijenjen avatarima.
