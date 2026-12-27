# Kaladont

Hrvatska online višeigračka igra riječi: reci riječ koja počinje na posljednja dva grafema prethodne. Igraj na [kaladont.hr](https://kaladont.hr). Staging je na [staging.kaladont.hr](https://staging.kaladont.hr).

## Kako se igra

<!-- HINT PR15: prvo pravilnik, zatim format; Troboj + tri pravilnika. -->

- **Pravilnici** — Klasični Kaladont, Dokaži nastavak, KA-zna. Javna Brza igra nudi samo Klasični Dvoboj i Klasični Troboj; pravilnik se bira u privatnoj sobi.
- **Dvoboj** — 2 igrača, 30 s po potezu.
- **Troboj** — 3 igrača, 30 s po potezu.
- **Četveroboj** — 4 igrača, 30 s po potezu, ispadanje do posljednjeg.
- **Privatna soba** — 2 do 8 igrača; domaćin bira pravilnik, tajmer i vrste riječi.
- **Trening** (`/trening`) — Klasični pravilnik protiv Računala (1–3 bota, odabrana težina), bez natjecateljske statistike. `/zagrijavanje` je stariji ulaz na isti način.
- U javnom redu prazna mjesta nakon pragova mogu popuniti **botovi**; ljudima vrijedi isti obračun. Čekaonica to jasno kaže, prikazuje countdown do ulaska bota i broj online igrača. Igrač koji je sam u redu može odmah popuniti stol botovima.
- Jedan zajednički **rang** i jedan **Kaladont DNK** po ponderiranom postotku pobjeda; ljestvice Brze igre su po formatu (Dvoboj / Troboj), mjesečne i svih vremena.

Službena pravila: [docs/02-pravila-igre/pravila-igre.md](docs/02-pravila-igre/pravila-igre.md).

## Značajke

- Računi (gost, registracija, potvrda emaila, profil), rangovi, javne ljestvice, XP, dostignuća (`/dostignuca`), dnevne i tjedne misije (`/misije`; gost vidi misije, napredak se prenosi registracijom, XP nakon registracije)
- Kolekcija riječi (`/kolekcija`), Kaladont DNK, editor avatara, sandučić/obavijesti
- Povijest partije, prijave grešaka u rječniku, admin alatke
- Izazovi (`/izazovi`): mapa po razini, pregled prije starta, milestone nagrade 15/30/45/60, Izazov dana (+200 XP)
- Trening: dnevni cilj „Odigraj 1 trening danas” (+50 XP)
- Dijeljenje rezultata partije, mjesta na ljestvici, izazova, profila i pozivnice privatne sobe (native share ili kopiranje teksta)
- Nakon 1.–2. igre završni blok **Što dalje**: Izazov dana / dnevna misija i poziv prijatelja
- Rječnik izveden iz [hrLex 1.3](http://hdl.handle.net/11356/1232) (CLARIN.SI, CC BY-SA 4.0)

## Tehnologije

TypeScript + pnpm monorepo: SvelteKit (web), Fastify + Socket.IO (poslužitelj), PostgreSQL + Drizzle, Docker/Caddy, GitHub Actions CI/CD.

## Struktura repozitorija

```text
aplikacije/web          SvelteKit klijent
aplikacije/posluzitelj  Fastify + Socket.IO + Drizzle
paketi/zajednicko       zajednička pravila i tipovi
skripte/                uvoz rječnika, backup, avatar alati
docs/                   dokumentacija projekta
```

## Lokalno pokretanje

Minimalni koraci (Node, pnpm, lokalni PostgreSQL):

1. Kopiraj [`.env.primjer`](.env.primjer) u `.env` i prilagodi vrijednosti.
2. `pnpm install`
3. Migracije i uvoz hrLexa — vidi [docs/06-razvoj/postavljanje-okoline.md](docs/06-razvoj/postavljanje-okoline.md).
4. `pnpm dev`

Lokalni razvoj nije isto što i produkcijski deploy. Operativni postupci: [docs/07-operacije/](docs/07-operacije/).

Cursor Cloud Agent koristi [`.cursor/environment.json`](.cursor/environment.json): na bootu su spremni Node 22, pnpm 9.15.9, PostgreSQL 16, dummy `.env` i hrLex u `kaladont_dev`. `pnpm dev` se i dalje pokreće ručno na aktivnoj grani.

## Testiranje

```bash
pnpm lint
pnpm --filter web check
pnpm test
pnpm build
```

Lokalni CI (izolirana testna baza, bez Dockera; ne dira `pnpm dev` ni `kaladont_dev`):

```powershell
# jednokratno: kopiraj .env.ci-local.primjer → .env.ci-local i stvori ulogu kaladont_ci_local
pnpm ci:brzi
pnpm ci:test -- test/motor-partije.test.ts
pnpm ci:e2e -- e2e/izazovi.spec.ts --project=desktop-chrome
pnpm ci:lokalni
pnpm ci:puni
```

Detalji: [docs/06-razvoj/testiranje.md](docs/06-razvoj/testiranje.md), [AGENTS.md](AGENTS.md).

## Dokumentacija

Kazalo i ulazna točka: [docs/README.md](docs/README.md).

## Licence i autorstvo

Izvorni kod je pod [MIT](LICENSE.md) licencom. Tuđi dijelovi (hrLex, avatar sustav, fontovi, Lucide) zadržavaju svoje licence, opisane u [LICENCA.md](LICENCA.md).

## Kontakt

[info@kaladont.hr](mailto:info@kaladont.hr)
