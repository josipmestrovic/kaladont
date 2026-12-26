# Pozadinski Kaladont na naslovnici

Dekorativne partije na desktop naslovnici koriste statički fond u web bundleu. Nema HTTP ni Socket.IO poziva.

## Generator

```bash
pnpm --filter posluzitelj exec tsx ../../skripte/pozadinski-kaladont/generiraj-fond.ts --baza-url postgresql://kaladont:kaladont@127.0.0.1:5432/kaladont_dev --pisi
```

Generator čita samo loopback `kaladont_dev`. Ne smije ići na staging, produkciju ni `kaladont_ci_local`. Ne ulazi u web runtime.

## Pravila prune-a

1. Kandidati su aktivne, učestale, svakodnevne leme (imenica, pridjev, glagol, prilog), bez vlastitih imena i funkcijskih riječi.
2. Iz običnog fonda ispadaju riječi čiji je završetak mrtav u stvarnom rječniku.
3. Iterativno se izbacuju slijepe ulice: svaka obična riječ mora imati barem jedan običan nastavak.
4. Izvorno ručno sjeme i mostovi do mrtvih prefiksa dopunjuju se samo ako se lanac može zatvoriti.
5. Mrtvi pool uzima samo istinske mrtve završetke iz bot Poola 1, bez Poola 2, i samo ako ih finalni obični fond može dosegnuti.
6. Nakon reza na najviše 1 500 riječi i nakon gzip stezanja prune i dostižnost mrtvih riječi ponovno se provjeravaju.
7. Gzip `rjecnik.ts` + `mrtve-rijeci.ts` mora ostati oko 6 KB ili manje.

Ako fond padne ispod 1 000, generator spušta prag frekvencije i to eksplicitno logira.

## Provjera

```bash
pnpm --filter web test -- src/lib/pozadinski-kaladont/rjecnik.test.ts src/lib/pozadinski-kaladont/simulator.test.ts src/lib/komponente/padajuce-rijeci-raspored.test.ts
```
