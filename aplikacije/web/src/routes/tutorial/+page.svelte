<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { PORUKE } from 'zajednicko';
  import { aktivirajAudio, zagrijGameplayZvukove } from '$lib/audio-manager.js';
  import { preloadKodaRutePartije } from '$lib/navigacija-partija.js';
  import { dohvatiSocket } from '$lib/socket.js';
  import { pokreniSlusateljeIgre } from '$lib/stanje-igre.svelte.js';
  import { zapocniTutorialPartiju } from '$lib/tutorial-pokretanje.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  let poruka = $state<string | null>(null);
  let otkaziPokretanje: (() => void) | null = null;

  onMount(() => {
    zabiljeziUmamiDogadjaj('tutorial-pokrenut');
    preloadKodaRutePartije();
    zagrijGameplayZvukove();
    pokreniSlusateljeIgre();
    aktivirajAudio();
    otkaziPokretanje = zapocniTutorialPartiju(dohvatiSocket() as never, (nova) => {
      poruka = nova;
    });
  });

  onDestroy(() => {
    otkaziPokretanje?.();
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
