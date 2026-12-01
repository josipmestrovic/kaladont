# Dijagnostika mobilnog fokusa (C03 / #212)

Opt-in logger za prvi/kasniji ulazak u mobilni fokus. **Nije aktivan u produkciji.** Ne bilježi unesene riječi ni PII.

## Aktivacija na fizičkom mobitelu (staging / lokalni `pnpm dev`)

1. Otvori app s queryjem: `?dijagnostika=mobilni-fokus`  
   (sprema se u `localStorage` ključ `kaladont_dijagnostika_mobilni_fokus_v1`).
2. Ili u remote konzoli: `__kaladontMobilniFokus.ukljuci()`.

## Isključivanje

- `?dijagnostika=0`, ili
- `__kaladontMobilniFokus.iskljuci()`

## Dohvat logova

Na Android Chromeu: `chrome://inspect` → Inspect → konzola.

Na iPhoneu: Safari → Develop → uređaj → stranica.

```js
__kaladontMobilniFokus.status()
copy(__kaladontMobilniFokus.izvezi())  // JSON ring buffer
```

Zapisuje relativno vrijeme, partijaId, turnToken, redni ulazak, disabled/ref, focus zahtjev vs `activeElement`, focusin/out, `visualViewport` + `innerHeight` + scrollY + scroll lock, te bounding rect forme, inputa, Pošalji, Ne znam i timera.

## Napomena o blur pozadine

Mobilni fokus koristi jedan `body::before` sloj (`backdrop-filter` ≈ 28px + zatamnjenje), bez animacije i bez `filter`/`backdrop-filter` na ancestoru forme, da fixed pozicioniranje i tipkovnica ostanu stabilni na slabijim Android uređajima.
