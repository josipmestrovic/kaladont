<script lang="ts">
  import { tekstNapretkaTitule } from '$lib/napredak-titule.js';

  let { odigraneJavne }: { odigraneJavne: number | undefined } = $props();

  const tekst = $derived(tekstNapretkaTitule(odigraneJavne));
</script>

{#if tekst}
  <section class="napredak-titule-zavrsetak" aria-labelledby="napredak-titule-zavrsetak-naslov" data-testid="napredak-titule-zavrsetak">
    <p class="napredak-titule-natpis">Titula</p>
    <h3 id="napredak-titule-zavrsetak-naslov">Piskaralo</h3>
    <p class="napredak-titule-poruka">{tekst}</p>
  </section>
{/if}

<style>
  .napredak-titule-zavrsetak {
    width: 100%;
    max-width: none;
    margin: 24px auto 0;
    padding: 18px;
    border: 1px solid var(--boja-obrub);
    border-radius: 8px;
    background: var(--boja-povrsina);
    text-align: left;
  }

  .napredak-titule-natpis {
    margin: 0 0 2px;
    color: var(--boja-akcent-tekst);
    font-size: var(--tekst-mikro);
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  h3 {
    margin: 0;
    color: var(--boja-tekst-naslov);
    font-family: var(--font-naslov);
    font-size: 1.35rem;
  }

  .napredak-titule-poruka {
    margin: 10px 0 0;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-mikro);
  }

  @media (max-width: 999px) {
    .napredak-titule-zavrsetak { padding: 14px; }
  }
</style>
