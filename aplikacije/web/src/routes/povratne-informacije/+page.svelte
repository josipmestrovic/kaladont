<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { ApiGreska, api } from '$lib/api.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  let poruka = $state('');
  let anketaIspunjena = $state(false);
  let ocjena = $state<number | null>(null);
  let greska = $state<string | null>(null);
  let saljeSe = $state(false);

  onMount(async () => {
    try {
      const stanje = await api<{ anketaIspunjena: boolean }>('/povratne-informacije/stanje');
      anketaIspunjena = stanje.anketaIspunjena;
    } catch (razlog) {
      const porukaGreske = razlog instanceof Error ? razlog.message : 'Povratne informacije nisu dostupne.';
      const nijePrijavljen =
        (razlog instanceof ApiGreska && razlog.status === 401) ||
        porukaGreske.includes('Potrebna je prijava');
      if (nijePrijavljen) {
        await goto('/prijava');
        return;
      }
      greska = porukaGreske;
    }
  });

  async function posalji(dogadaj: SubmitEvent) {
    dogadaj.preventDefault();
    greska = null;
    const tekst = poruka.trim();
    if (anketaIspunjena || ocjena === null) {
      if (tekst.length < 20) {
        greska = 'Prekratka poruka.';
        return;
      }
    }
    saljeSe = true;
    try {
      await api('/povratne-informacije', {
        method: 'POST',
        body: JSON.stringify({
          poruka: tekst,
          ...(!anketaIspunjena && ocjena !== null ? { ocjena } : {}),
        }),
      });
      zabiljeziUmamiDogadjaj('povratne-informacije-poslane');
      await goto('/zahvala-za-informacije');
    } catch (razlog) {
      if (razlog instanceof ApiGreska && razlog.status === 401) {
        await goto('/prijava');
        return;
      }
      greska = razlog instanceof Error ? razlog.message : 'Slanje nije uspjelo.';
    } finally {
      saljeSe = false;
    }
  }
</script>

<svelte:head>
  <title>Povratne informacije | Kaladont</title>
  <meta name="description" content="Ocijeni Kaladont i po želji pošalji poruku." />
</svelte:head>

<main class="povratne-informacije">
  <header>
    <p class="nadnaslov">Pomozi poboljšati igru</p>
    <h1 class="page-title">Povratne informacije</h1>
    <p>{anketaIspunjena ? 'Ocjenu si već dao. Ako želiš još nešto reći, napiši poruku.' : 'Ocijeni igru. Poruka je opcionalna.'}</p>
  </header>

  <form onsubmit={posalji}>
    {#if !anketaIspunjena}
      <fieldset>
        <legend>Ocijeni igru</legend>
        <div class="zvjezdice" role="radiogroup" aria-label="Ocjena igre">
          {#each [1, 2, 3, 4, 5] as vrijednost (vrijednost)}
            <button
              type="button"
              class:odabrana={(ocjena ?? 0) >= vrijednost}
              aria-label={`${vrijednost} od 5`}
              aria-pressed={ocjena === vrijednost}
              onclick={() => (ocjena = vrijednost)}
            ><img
              src={(ocjena ?? 0) >= vrijednost ? '/ikone/27-zvjezdica-puna.webp' : '/ikone/26-zvjezdica-prazna.webp'}
              alt=""
              aria-hidden="true"
            /></button>
          {/each}
        </div>
      </fieldset>
    {/if}

    <label for="poruka">Tvoja poruka</label>
    <textarea
      id="poruka"
      bind:value={poruka}
      minlength={anketaIspunjena || ocjena === null ? 20 : undefined}
      maxlength="2000"
      required={anketaIspunjena || ocjena === null}
      placeholder={anketaIspunjena ? 'Napiši nam svoje mišljenje...' : 'Po želji dopiši mišljenje...'}
    ></textarea>
    <p class="pomocni-tekst">
      {anketaIspunjena || ocjena === null ? 'Najmanje 20 znakova.' : 'Poruka nije obavezna kad ocijeniš igru.'}
    </p>

    {#if greska}<p class="greska" role="alert">{greska}</p>{/if}
    <button type="submit" disabled={saljeSe}>{saljeSe ? 'Šaljem...' : 'Pošalji'}</button>
  </form>
</main>

<style>
  .povratne-informacije { width: min(680px, 100%); margin: 0 auto; padding: 36px 0 64px; }
  header { margin-bottom: 28px; }
  header p:last-child { color: var(--boja-tekst-sekundarni); }
  .nadnaslov { margin: 0 0 5px; color: var(--boja-akcent); font-size: var(--tekst-sitni); font-weight: 800; text-transform: uppercase; }
  form { display: grid; gap: 12px; }
  label, legend { font-weight: 700; }
  fieldset { display: grid; gap: 8px; margin: 0; padding: 0; border: 0; }
  textarea { min-height: 180px; padding: 12px; border: 1px solid #d8cfb8; border-radius: 6px; font: inherit; resize: vertical; }
  .pomocni-tekst { margin: -7px 0 8px; color: var(--boja-tekst-sekundarni); font-size: var(--tekst-sitni); }
  .zvjezdice { display: flex; gap: 4px; }
  .zvjezdice button { display: grid; width: 36px; height: 36px; place-items: center; padding: 0; border: 0; background: transparent; cursor: pointer; }
  .zvjezdice button img { width: 28px; height: 28px; object-fit: contain; }
  .greska { color: #b3261e; font-weight: 700; }
  form > button { justify-self: start; padding: 11px 20px; border: 0; border-radius: 6px; background: var(--boja-mint); color: white; font: inherit; font-weight: 800; cursor: pointer; }
  form > button:disabled { opacity: .65; cursor: wait; }
</style>
