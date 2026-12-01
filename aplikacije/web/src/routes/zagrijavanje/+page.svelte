<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { page } from '$app/stores';
  import { aktivirajAudio, zagrijGameplayZvukove } from '$lib/audio-manager.js';
  import { potrosiBlokaduProlaznePovijesti } from '$lib/blokada-prolazne-povijesti.js';
  import { parsajProfilIzQuery } from '$lib/igraj-rute.js';
  import { preloadKodaRutePartije } from '$lib/navigacija-partija.js';
  import { dohvatiSocket } from '$lib/socket.js';
  import { dohvatiStanjeIgre, pokreniSlusateljeIgre } from '$lib/stanje-igre.svelte.js';
  import {
    stvoriPokretanjeTreninga,
    type TreningSocket,
  } from '$lib/trening-pokretanje.js';
  import { NAZIVI_PROFILA_BOTA } from 'zajednicko';

  const igra = dohvatiStanjeIgre();

  /** Legacy: ?botovi=1|2|3&profil=. Stari ?pravila= se ignorira (ADR-019 → klasicni). */
  const trazeniBotovi = $derived(((): 1 | 2 | 3 | null => {
    const sirovo = $page.url.searchParams.get('botovi');
    if (sirovo === '1' || sirovo === '2' || sirovo === '3') return Number(sirovo) as 1 | 2 | 3;
    return null;
  })());
  const trazeniProfil = $derived(parsajProfilIzQuery($page.url.searchParams.get('profil')));
  const nazivProfila = $derived(NAZIVI_PROFILA_BOTA[trazeniProfil]);

  let poruka = $state<string | null>(null);
  let pokretanjeUTijeku = $state(false);
  let blokiranPovijesniPovratak = false;

  const kontroler = stvoriPokretanjeTreninga({
    dohvatiSocket: () => dohvatiSocket() as unknown as TreningSocket,
    dohvatiPartijaId: () => igra.partijaId,
    dohvatiKontekst: () => igra.kontekst,
    dohvatiPocetakPartijeIso: () => igra.pocetakPartijeIso,
    onPending: (pending) => {
      pokretanjeUTijeku = pending;
    },
    onPoruka: (nova) => {
      poruka = nova;
    },
  });

  function zapocni() {
    if (blokiranPovijesniPovratak) return;
    kontroler.zapocni({
      profileId: trazeniProfil,
      ...(trazeniBotovi ? { brojRacunala: trazeniBotovi } : {}),
      izvor: 'zagrijavanje',
      // Prolazna ruta — zamijeni history zapis (#208).
      replaceState: true,
    });
  }

  onMount(() => {
    // #208: popstate na stari trening ne smije emitirati trening:zapocni.
    if (potrosiBlokaduProlaznePovijesti()) {
      blokiranPovijesniPovratak = true;
      return;
    }
    preloadKodaRutePartije();
    zagrijGameplayZvukove();
    pokreniSlusateljeIgre();
    const ocisti = kontroler.pretplatiSocket();
    const socket = dohvatiSocket();
    aktivirajAudio();
    if (socket.connected) zapocni();
    else socket.once('connect', zapocni);
    return () => {
      ocisti();
      socket.off('connect', zapocni);
    };
  });

  onDestroy(() => {
    kontroler.odustani({ otkaziNavigaciju: !kontroler.jePrijelazPokrenut() });
  });
</script>

<svelte:head>
  <title>Zagrijavanje | Kaladont</title>
</svelte:head>

<main class="zagrijavanje" data-testid="zagrijavanje-pending">
  {#if poruka}
    <h1>Zagrijavanje</h1>
    <p role="alert" data-testid="zagrijavanje-greska">{poruka}</p>
    <div class="akcije">
      <button type="button" class="primarni-gumb" onclick={zapocni}>Pokušaj ponovno</button>
      <a href="/" class="sporedni-gumb">Povratak na odabir igre</a>
    </div>
  {:else}
    <p class="pending-tekst" aria-live="polite">
      Pripremamo trening · {nazivProfila}…
    </p>
    {#if pokretanjeUTijeku}
      <a href="/" class="sporedni-gumb">Odustani</a>
    {/if}
  {/if}
</main>

<style>
  .zagrijavanje {
    max-width: 480px;
    margin: 0 auto;
    padding-top: 24px;
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  h1 {
    margin: 0;
    font-size: var(--naslov-3);
    color: var(--boja-tekst-osnovni);
  }
  .pending-tekst {
    margin: 0;
    min-height: 48px;
    display: flex;
    align-items: center;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-baza);
    font-weight: 700;
  }
  .akcije {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }
  .primarni-gumb,
  .sporedni-gumb {
    display: inline-flex;
    align-items: center;
    border-radius: var(--radijus-kontrola);
    padding: 10px 24px;
    font-size: var(--tekst-baza);
    font-weight: 700;
    cursor: pointer;
    text-decoration: none;
    width: fit-content;
  }
  .primarni-gumb {
    background: var(--boja-akcent);
    border: 1px solid var(--boja-akcent);
    color: #1a1815;
  }
  .sporedni-gumb {
    background: none;
    border: 1px solid var(--boja-akcent);
    color: var(--boja-akcent);
  }
</style>
