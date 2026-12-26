# Izazovi

Katalog ima 60 izazova: 4 razine × 3 formata × 5 varijanti. Detalji uvjeta su u [pravila-igre.md](pravila-igre.md) i javnom sažetku `llms.txt`.

## Otključavanje

- Na otključanoj razini odmah su dostupne varijante 1–4 svih formata.
- Varijanta 5 (finale) otvara se kad su završene ostale četiri varijante istog formata.
- Sljedeća razina otvara se kad je završeno svih 15 izazova prethodne razine.

## Milestone nagrade

Jedinstveni aktivni završeci (`IZ-L…`) donose bonus XP i oznaku:

| Završeno | Bonus XP |
| --- | --- |
| 15 | 250 |
| 30 | 600 |
| 45 | 1200 |
| 60 | 2500 |

Dodjela je idempotentna (`nagrade_milestone_izazova`). Radi se na settlementu izazova, unutar transakcije. `GET /api/izazovi` samo čita stanje. Migracija `0094` jednokratno dodjeljuje pragove igračima koji su već imali dovoljno završetaka.

## Izazov dana

Jedan featured izazov po kalendarskom danu u `Europe/Zagreb`. Bira se deterministički iz 48 izazova s dodatnim uvjetom (bez varijante Obični). Start iz slota Izazova dana smije zaobići sekvencijalno zaključavanje; takav uspjeh **ne** upisuje kampanjski završetak, katalogni XP, otključavanje ni milestone. Ako je izazov već dostupan na mapi, vrijede uobičajena kampanjska pravila plus dnevni bonus.

Registrirani igrač dobiva **200 XP** jednom dnevno pri prvom uspjehu. Dodjela je idempotentna (`zavrseci_dnevnog_izazova`, PK igrač+datum). Gost igra isti izazov i vidi kvačicu, bez 200 XP. Registracija istog `igraci.id` isti dan isplaćuje 200 XP; brojač dostignuća **Dnevni izazivač** (1/5/15/30/50) uvećava se samo na prvom insertu reda, ne na replayu.

## Završetak

Settlement šalje `novoOtkljucaniIds` i eventualne milestone nagrade. Završni XP obračun uračunava milestone XP u ukupni zbroj i prikazuje ga kao zaseban izvor. Ponovljeni uspjeh istog izazova ne dodjeljuje katalogni XP ponovno.
