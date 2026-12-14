---
title: Kako radimo rječnik na kaladont.hr
description: Zašto rječnik još nije savršen, odakle dolaze riječi i kako možete pomoći da bude bolji.
date: 2026-12-14
featured: false
---

Jedan od najvećih izazova u izradi online Kaladonta je rječnik. Hrvatski jezik je bogat, fleksibilan i pun iznimaka, a pravila igre zahtijevaju da prihvaćamo samo „prave“ riječi — u pravilu imenice u nominativu jednine, glagole u infinitivu i slično, bez vlastitih imena, kratica i izmišljenih oblika.

### Što trenutno koristimo

Rječnik se temelji na otvorenom flektivnom leksikonu hrLex 1.3 (Nikola Ljubešić, CLARIN.SI, 2019).

- Sadrži oko 164.206 lema i više od 6,4 milijuna oblika.
- Svaki zapis uključuje oblik, lemu, morfološke oznake (MULTEXT-East V6), UD oznake i frekvenciju iz korpusa hrWaC.
- Preuzimanje i citat: [hdl.handle.net/11356/1232](https://hdl.handle.net/11356/1232)

Iz tog izvora filtriramo i prilagođavamo popis za igru: uklanjamo kratice, interpunkciju i strane znakove, vlastita imena (PROPN) tretiramo posebno, a riječi obogaćujemo podacima o grafemskim parovima i leksemskim grupama kako bi igra znala što se smije ponoviti, a što ne.

### Licence i atribucija

hrLex je objavljen pod licencom Creative Commons Imenovanje-Dijeli pod istim uvjetima 4.0 (CC BY-SA 4.0): [creativecommons.org/licenses/by-sa/4.0/deed.hr](https://creativecommons.org/licenses/by-sa/4.0/deed.hr)

To znači:

- Moramo navesti izvor.
- Izvedeni popis riječi ostaje pod istom licencom.
- Kod same igre nije pod tom licencom. Izvorni kod i vlastite ilustracije objavljeni su pod MIT licencom.

Atribucija koju koristimo:

Popis riječi izveden je iz leksikona hrLex 1.3 (Nikola Ljubešić, CLARIN.SI, [hdl.handle.net/11356/1232](https://hdl.handle.net/11356/1232)), dostupan pod licencom CC BY-SA 4.0. Igrivi popis je za potrebe igre filtriran (bez kratica, interpunkcije i stranih znakova), a vlastita imena uključena su kao zasebna vrsta i obogaćena podacima za tijek igre. Izvedeni popis dostupan je pod istom licencom na zahtjev.

Više detalja o licencama projekta (uključujući avatare i ikone) nalazi se u [LICENSE.md na GitHubu](https://github.com/josipmestrovic/kaladont/blob/main/LICENSE.md) i na stranici [O igri](/o-igri).

### Kako riječi ulaze u igru

Ne prihvaćamo sve što postoji u hrLexu. Primjeri kategorija koje prolaze ili ne:

**Prolaze (tipično):** imenice u nominativu jednine (kuća, student, dokument, konj), glagoli u infinitivu (pisati, čitati), neki pridjevi koji se koriste kao imenice.

**Ne prolaze ili se filtriraju:** kratice (HR, EU), vlastita imena u većini slučajeva, oblici koji su već potrošeni u partiji (nakon „kuća“ ne prolaze „kući“, „kućom“…), riječi s interpunkcijom ili stranim znakovima.

Posebne riječi kaladont i kalodont smiju se ponavljati jer su dio mehanike igre.

### Sustav prijava i održavanje

Na stranici imate mogućnost prijaviti riječ. Svaka prijava se pregledava i, ako je opravdana, riječ se dodaje ili uklanja. To je najbrži način da rječnik postane bolji — i najvažniji način na koji vi kao igrači sudjelujete u razvoju.

Ako naiđete na grešku (riječ koja bi trebala proći ne prođe, ili obrnuto), slobodno je prijavite. Svaka prijava pomaže.

Rječnik se i dalje nadopunjuje. Hrvatski jezik je živ, a igra treba ostati fer i zabavna.

Ako naiđete na grešku, slobodno je prijavite. Svaka prijava pomaže.
