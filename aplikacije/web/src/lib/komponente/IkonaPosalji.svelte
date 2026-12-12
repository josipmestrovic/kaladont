<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import {
    putanjaIkonePosalji,
    sljedecaPutanjaIkonePosalji,
    type VarijantaIkonePosalji,
  } from '$lib/ikona-posalji.js';

  let {
    varijanta,
    nizBezGreske,
  }: {
    varijanta: VarijantaIkonePosalji;
    nizBezGreske: number;
  } = $props();

  const osnovnaPutanja = $derived(putanjaIkonePosalji(varijanta, 0));
  let prviIzvor = $state<string | null>(null);
  let drugiIzvor = $state<string | null>(null);
  const prikazPrvog = $derived(prviIzvor ?? osnovnaPutanja);
  const prikazDrugog = $derived(drugiIzvor ?? osnovnaPutanja);
  let aktivniSloj = $state<0 | 1>(0);
  let trenutnaPutanja: string | null = null;
  let generacija = 0;
  let unistena = false;
  const ucitanePutanje = new Set<string>();
  const ucitavanjeUTijeku = new Map<string, Promise<void>>();

  function ucitajPutanju(putanja: string): Promise<void> {
    if (ucitanePutanje.has(putanja)) return Promise.resolve();
    const postojece = ucitavanjeUTijeku.get(putanja);
    if (postojece) return postojece;

    const slika = new Image();
    slika.decoding = 'async';
    const obecanje = new Promise<void>((razrijesi, odbij) => {
      slika.onload = () => {
        slika.decode().then(razrijesi, odbij);
      };
      slika.onerror = () => odbij(new Error(`Ne mogu učitati ikonu: ${putanja}`));
      slika.src = putanja;
    });
    ucitavanjeUTijeku.set(putanja, obecanje);
    void obecanje.then(
      () => {
        ucitanePutanje.add(putanja);
        ucitavanjeUTijeku.delete(putanja);
      },
      () => {
        ucitavanjeUTijeku.delete(putanja);
      },
    );
    return obecanje;
  }

  function prijaviNeuspjeh(putanja: string, greska: unknown): void {
    console.error(`[IkonaPosalji] Ne mogu pripremiti ${putanja}.`, greska);
  }

  function pokreniUIdle(posao: () => void): () => void {
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(() => posao(), { timeout: 2_000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(posao, 400);
    return () => window.clearTimeout(id);
  }

  $effect(() => {
    const zeljenaPutanja = putanjaIkonePosalji(varijanta, nizBezGreske);
    const putanjaSljedece = sljedecaPutanjaIkonePosalji(varijanta, nizBezGreske);

    return untrack(() => {
      if (typeof window === 'undefined') return;
      const trenutnaGeneracija = ++generacija;
      if (trenutnaPutanja === null && zeljenaPutanja === osnovnaPutanja) {
        trenutnaPutanja = zeljenaPutanja;
      }
      const otkaziPredUcitavanje = putanjaSljedece
        ? pokreniUIdle(() => {
            void ucitajPutanju(putanjaSljedece).catch((greska: unknown) => {
              prijaviNeuspjeh(putanjaSljedece, greska);
            });
          })
        : () => {};

      if (zeljenaPutanja !== trenutnaPutanja) {
        void ucitajPutanju(zeljenaPutanja)
          .then(() => {
            if (unistena || trenutnaGeneracija !== generacija) return;
            const sljedeciSloj = aktivniSloj === 0 ? 1 : 0;
            if (sljedeciSloj === 0) prviIzvor = zeljenaPutanja;
            else drugiIzvor = zeljenaPutanja;
            aktivniSloj = sljedeciSloj;
            trenutnaPutanja = zeljenaPutanja;
          })
          .catch((greska: unknown) => {
            if (!unistena && trenutnaGeneracija === generacija) {
              prijaviNeuspjeh(zeljenaPutanja, greska);
            }
          });
      }

      return otkaziPredUcitavanje;
    });
  });

  onDestroy(() => {
    unistena = true;
    generacija += 1;
  });
</script>

<span
  class="ikona-posalji"
  class:ikona-posalji--desktop={varijanta === 'desktop'}
  class:ikona-posalji--mobilni={varijanta === 'mobilni'}
  aria-hidden="true"
>
  <img
    src={prikazPrvog}
    class:aktivna={aktivniSloj === 0}
    class:bez-vatara={varijanta === 'desktop' && prikazPrvog === osnovnaPutanja}
    alt=""
    decoding="async"
    draggable="false"
  />
  <img
    src={prikazDrugog}
    class:aktivna={aktivniSloj === 1}
    class:bez-vatara={varijanta === 'desktop' && prikazDrugog === osnovnaPutanja}
    alt=""
    decoding="async"
    draggable="false"
  />
</span>

<style>
  .ikona-posalji {
    position: relative;
    display: block;
    flex: 0 0 auto;
    pointer-events: none;
    user-select: none;
  }

  .ikona-posalji--desktop {
    width: 8rem;
    max-width: 100%;
    height: 56px;
  }

  .ikona-posalji--desktop img.bez-vatara {
    transform: scale(1.3333);
  }

  .ikona-posalji--mobilni {
    width: 3.5rem;
    height: 3.5rem;
  }

  img {
    position: absolute;
    inset: 0;
    z-index: 0;
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    object-position: center;
    opacity: 0;
    transition: opacity 240ms ease;
  }

  /* Streak varijante desktopa imaju plameni nastavak na desnom rubu; bez
     preklapanja gumba on bi vizualno „stvorio” tihi jaz između X i Pošalji. */
  .ikona-posalji--desktop img:not(.bez-vatara) {
    width: 86%;
  }

  img.aktivna {
    z-index: 1;
    opacity: 1;
  }

  @media (prefers-reduced-motion: reduce) {
    img {
      transition: none;
    }
  }
</style>
