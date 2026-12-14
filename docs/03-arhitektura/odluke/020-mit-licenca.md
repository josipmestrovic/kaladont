# ADR-020: Izvorni kod pod MIT licencom

- **Status:** prihvaćen
- **Datum:** 2026-12-14
- **Zamjenjuje:** ADR-010

## Kontekst

Vlasnik želi da GitHub prepozna repozitorij kao open source. ADR-010 je držao kod bez licence, uz „sva prava pridržana”.

## Odluka

U korijenu stoji `LICENSE.md` sa standardnim tekstom MIT licence, nositelj „Autori projekta Kaladont”, godina 2026. `package.json` ima `"license": "MIT"`. `LICENCA.md` i README upućuju na tu datoteku.

MIT pokriva izvorni kod i vlastite ilustracije. Ne pokriva tuđe dijelove: izvedeni rječnik hrLex (CC BY-SA 4.0, nije u repozitoriju), avatar predložak (CC BY 4.0), fontove (SIL OFL) ni ikone Lucide (ISC).

## Razmotrene alternative

- Ostaviti samo `LICENCA.md` — GitHub je ne prepoznaje kao SPDX licencu.
- U `LICENSE.md` dopisati iznimke za tuđe assete — dodatni tekst može pokvariti automatsko prepoznavanje MIT-a.

## Posljedice

- Kod se smije koristiti, mijenjati i distribuirati uz zadržanu MIT obavijest.
- Tuđe licence ostaju kako su zapisane u `LICENCA.md`.
