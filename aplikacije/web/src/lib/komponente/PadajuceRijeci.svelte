<script lang="ts">
  import { onMount } from 'svelte';
  import PadajucaPartija from './PadajucaPartija.svelte';
  import { BRZINA_BOCNIH_RIJECI_PX_S, INTERVAL_BOCNIH_RIJECI_MS } from './padajuce-rijeci-tempo.js';

  /** Širina središnjeg sadržaja naslovnice — usklađena s --sirina-grida. */
  const SIRINA_SREDISTA = 980;
  /** Minimalna širina bočne zone da animacija ima smisla (uz 28px sigurnosni umetak). */
  const MIN_ZONA = 140;
  const ODGO_DESNE_KOLONE_MS = 2000;

  let pauzirano = $state(false);
  let uskaZona = $state(false);
  let dovoljnoProstora = $state(true);
  let korijenEl = $state<HTMLDivElement | null>(null);

  function osvjeziProstor() {
    const sirina = window.innerWidth;
    const zona = (sirina - SIRINA_SREDISTA) / 2;
    dovoljnoProstora = zona >= MIN_ZONA;
    uskaZona = zona < 200;
  }

  function primijeniPauzu(skriveno: boolean) {
    pauzirano = skriveno;
    korijenEl?.classList.toggle('pozadina-rijeci--pauza', skriveno);
    korijenEl?.querySelectorAll('.zona').forEach((zona) => {
      zona.classList.toggle('zona--pauza', skriveno);
    });
  }

  onMount(() => {
    osvjeziProstor();
    const naVidljivost = () => {
      primijeniPauzu(document.hidden);
    };
    const naPageHide = () => primijeniPauzu(true);
    const naPageShow = () => primijeniPauzu(document.hidden);
    naVidljivost();
    document.addEventListener('visibilitychange', naVidljivost);
    window.addEventListener('pagehide', naPageHide);
    window.addEventListener('pageshow', naPageShow);
    window.addEventListener('resize', osvjeziProstor);
    return () => {
      document.removeEventListener('visibilitychange', naVidljivost);
      window.removeEventListener('pagehide', naPageHide);
      window.removeEventListener('pageshow', naPageShow);
      window.removeEventListener('resize', osvjeziProstor);
    };
  });
</script>

{#if dovoljnoProstora}
  <div
    class="pozadina-rijeci"
    class:pozadina-rijeci--pauza={pauzirano}
    aria-hidden="true"
    data-testid="pozadina-rijeci"
    bind:this={korijenEl}
  >
    <PadajucaPartija
      strana="lijevo"
      brzinaPxPoSekundi={BRZINA_BOCNIH_RIJECI_PX_S}
      intervalMs={INTERVAL_BOCNIH_RIJECI_MS}
      {pauzirano}
      {uskaZona}
    />
    <PadajucaPartija
      strana="desno"
      brzinaPxPoSekundi={BRZINA_BOCNIH_RIJECI_PX_S}
      intervalMs={INTERVAL_BOCNIH_RIJECI_MS}
      {pauzirano}
      {uskaZona}
      pocetnaOdgodaMs={ODGO_DESNE_KOLONE_MS}
    />
  </div>
{/if}

<style>
  .pozadina-rijeci {
    position: absolute;
    z-index: 0;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    --sirina-grida: 980px;
  }

  .pozadina-rijeci--pauza :global(.rijec),
  .pozadina-rijeci--pauza :global(.rijec-njihanje) {
    animation-play-state: paused;
  }
</style>
