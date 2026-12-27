# Tijek korisnika

## Glavni tok: od dolaska do partije (gost)

```mermaid
flowchart TD
    A[Landing kaladont.hr] --> Z{Tutorial odrađen?}
    Z -->|ne, prvi put| W[Tutorial gate → /tutorial]
    W --> A
    Z -->|da| B{Ima li gost ID?}
    B -->|ne| C[Stvori gosta: UUID + generirano ime]
    B -->|da| D[Učitaj identitet]
    C --> P[Popup: Dvoboj ili Troboj]
    D -->|klik Brza igra| P
    P --> E[Red čekanja]
    E -->|2 ili 3 igrača ili popuna botovima| F[Stol — partija]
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

- Prvi posjet bez odrađenog tutoriala na `/` prikazuje tutorial gate; **Nauči igrati** vodi na `/tutorial`. Nakon tutoriala igrač vidi punu naslovnicu.
- **Brza igra:** klik otvara popup s dva jednaka gumba (Dvoboj / Troboj), bez predodabira i bez biranja pravilnika. Čekaonica javlja da botovi popunjavaju slobodna mjesta.
- **Trening:** `/trening` za novog igrača predodabire Početnika i pokazuje hint da nema timera do prvog starta. Nakon kraja treninga primarni korak je još jedan trening; mekani CTA vodi u Brzu igru (Troboj).
- Nakon 1. i 2. stvarne igre završni ekran nudi **Što dalje**: dnevni hook (Izazov dana / dnevna misija) i poziv prijatelja u privatnu sobu. Pozivnica je `${origin}/soba/{kod}` i dijeli se tek na klik.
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

- Registracija nije prepreka prije igre. Glavni registracijski CTA na naslovnici i završnom ekranu javne partije pojavljuje se tek od **4.** završene javne partije (4–5 blagi, 6+ jaki). Za 0–3 javne partije i nakon tutoriala gost nema taj poziv. Diskretna prijava i registracija u headeru i na tutorial gateu ostaju. Tutorial, trening, privatne sobe i izazovi ne ulaze u broj javnih partija.
- Dok igrač ima manje od 10 javnih partija, vlastiti profil i završni ekran javne partije pokazuju preostali broj igara do izlaska iz titule Piskaralo. Rani mikro-toastovi su jednokratni i ostaju samo u pregledniku. Katalog svih igračkih obavijesti: [inventar-obavijesti.md](inventar-obavijesti.md).
- Registracija je `UPDATE` gostova zapisa — statistika, kalibracija i povijest ostaju (RS-20).
- Prijava na drugom uređaju: email + lozinka ili poznati Google `sub`. Ista email adresa nije dokaz za automatsko povezivanje računa.
- Nakon uspješne registracije otvara se naslovnica sa zajedničkim prijelazom lokalne sesije i Socket.IO identiteta. Google ime i profilna fotografija ne prenose se. Umami bilježi `registracija-uspjesna` tek kad je novi račun stvarno kreiran, zajednički za Google i e-mail.
- U prve 3 javne partije igrač koji ispadne zbog mrtvih slova tijekom partije vidi blaži tekst i odmah dostupan gumb **Prijavi riječ**. Završni panel prijave ostaje isti.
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
