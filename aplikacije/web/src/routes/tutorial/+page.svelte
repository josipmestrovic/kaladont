<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { beforeNavigate } from '$app/navigation';
  import { PORUKE } from 'zajednicko';
  import { aktivirajAudio, zagrijGameplayZvukove } from '$lib/audio-manager.js';
  import { preloadKodaRutePartije } from '$lib/navigacija-partija.js';
  import { dohvatiSocket } from '$lib/socket.js';
  import { pokreniSlusateljeIgre } from '$lib/stanje-igre.svelte.js';
  import { zapocniTutorialPartiju } from '$lib/tutorial-pokretanje.js';
  import { zabiljeziPocetakTutorialaUmami } from '$lib/tutorial-analitika.js';

  let poruka = $state<string | null>(null);
  let otkaziPokretanje: ((opcije?: { zadrziNavigaciju?: boolean }) => void) | null = null;
  let odlazakNaPartiju = false;

  beforeNavigate(({ to }) => {
    odlazakNaPartiju = Boolean(to?.url.pathname.startsWith('/partija/'));
  });

  onMount(() => {
    zabiljeziPocetakTutorialaUmami();
    preloadKodaRutePartije();
    zagrijGameplayZvukove();
    pokreniSlusateljeIgre();
    aktivirajAudio();
    otkaziPokretanje = zapocniTutorialPartiju(dohvatiSocket(), (nova) => {
      poruka = nova;
    });
  });

  onDestroy(() => {
    otkaziPokretanje?.({ zadrziNavigaciju: odlazakNaPartiju });
    otkaziPokretanje = null;
  });
</script>

<svelte:head>
  <title>Tutorial | Kaladont</title>
</svelte:head>

<main class="tutorial-priprema">
  <p>{poruka ?? 'Pripremamo tutorial…'}</p>
  {#if poruka}
    <a href="/">{PORUKE.tutorialNauci}</a>
  {/if}
</main>

<style>
  .tutorial-priprema {
    min-height: 60vh;
    display: grid;
    place-items: center;
    padding: 24px;
    text-align: center;
  }
</style>
