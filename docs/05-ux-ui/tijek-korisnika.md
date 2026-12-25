# Tijek korisnika

## Glavni tok: od dolaska do partije (gost)

```mermaid
flowchart TD
    A[Landing kaladont.hr] -->|klik IGRAJ| B{Ima li gost ID?}
    B -->|ne| C[Stvori gosta: UUID + generirano ime]
    B -->|da| D[Učitaj identitet]
    C --> Z{Prošao onboarding?}
    D --> Z
    Z -->|ne, gost prvi put| W[Dobrodošlica: ime → avatar]
    W --> E[Red čekanja]
    Z -->|da / registriran| E
    E -->|3 igrača ili popuna botovima| F[Stol — partija]
    E -->|odustani| A
    F -->|eliminacija| G[Promatranje stola]
    F -->|pobjeda ili kraj| H[Ekran kraja partije]
    G -->|kraj partije| H
    G -->|izlaz| A
    H -->|Igraj opet| E
    H -->|Povijest partije| I[Povijest poteza]
    I -->|Prijavi grešku na potezu| J[Obrazac prijave]
```

Ključna svojstva:

- **Jedan klik do reda:** bez lobbyja, bez odabira sobe, bez postavki i bez izbora „ljudi vs botovi”. Čekaonica javlja da botovi popunjavaju slobodna mjesta.
- Gost ID stvara se tiho — igrač ne ispunjava ništa za to. Avatar nije uvjet za ulazak u red; gost ga može urediti kad god želi u `/profil/avatar`, istom editoru koji koriste i registrirani igrači.
- „Igraj opet" vraća u red čekanja s istim identitetom.

## Registracija (u bilo kojem trenutku)

```mermaid
flowchart LR
    A[Gost sa statistikom] --> B{Način?}
    B -->|Email| C[Email + lozinka]
    B -->|Google| D[Google OIDC + HttpOnly handoff]
    C --> E[Potvrdna stranica]
    D -->|Gmail ili potvrđeni Workspace| F
    D -->|Vanjski email| E
    E -->|eksplicitni POST| F[Nadimak + 16+ + uvjeti]
    F --> G[Račun — ista statistika, isti ID]
    G --> H[Naslovnica s novom sesijom]
```

- Poziv na registraciju prikazuje se **nakon partije** (najjača motivacija: „Sačuvaj svojih X bodova — registriraj se"), nikad kao prepreka prije igre.
- Registracija je `UPDATE` gostova zapisa — statistika, kalibracija i povijest ostaju (RS-20).
- Prijava na drugom uređaju: email + lozinka ili poznati Google `sub`. Ista email adresa nije dokaz za automatsko povezivanje računa.
- Nakon uspješne registracije otvara se naslovnica sa zajedničkim prijelazom lokalne sesije i Socket.IO identiteta. Google ime i profilna fotografija ne prenose se.
- Već započeti pending može završiti potvrdu i finish i nakon gašenja zastavice za novi tok; Google provider se tada više ne poziva.
- Ocjena završene partije zahtijeva najmanje tri prihvaćena poteza; partija s manje podataka ne ulazi u prosjek ocjena.

## Prijava greške

```mermaid
flowchart LR
    A[Potez u povijesti] -->|Prijavi| B[Obrazac: poruka igrača]
    B --> C[Spremljeno + email nama]
    C --> D[Zahvala igraču]
```

Dostupno svima (i gostima) — prijave su dar, ne privilegija računa.

## Rukovanje prekidima

- Pad veze u **redu čekanja**: mjesto se oslobađa, ostali vide promjenu u real-timeu (RS-16).
- Pad veze u **partiji**: poslužitelj čeka povratak istog identiteta 10 sekundi, bez zaustavljanja timera poteza (RS-09/RS-10); nakon isteka tolerancije igrač ispada i po povratku vidi stol kao promatrač.
- Povratak na otvorenu karticu nakon spavanja mobitela: klijent traži `partija:stanje` i obnavlja prikaz iz jedne poruke.
