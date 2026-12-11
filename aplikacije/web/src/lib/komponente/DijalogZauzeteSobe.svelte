<script lang="ts">
  import { onMount } from 'svelte';
  import { dohvatiSocket } from '$lib/socket.js';
  import {
    jeDijalogZauzeteSobeOtvoren,
    potvrdiIzlazakIzZauzeteSobe,
    pretplatiDijalogZauzeteSobe,
    zatvoriDijalogZauzeteSobe,
  } from '$lib/zauzeta-privatna-soba.js';

  let otvoren = $state(false);
  let el = $state<HTMLDialogElement | null>(null);

  onMount(() => pretplatiDijalogZauzeteSobe(() => {
    otvoren = jeDijalogZauzeteSobeOtvoren();
  }));

  $effect(() => {
    if (!el) return;
    if (otvoren && !el.open) el.showModal();
    if (!otvoren && el.open) el.close();
  });

  function potvrdi(): void {
    potvrdiIzlazakIzZauzeteSobe(() => {
      try {
        dohvatiSocket().emit('soba:izadji');
      } catch {
        /* socket još nije spreman */
      }
    });
  }
</script>

<dialog
  bind:this={el}
  class="dijalog-zauzete-sobe"
  aria-labelledby="naslov-zauzete-sobe"
  onclose={() => {
    if (otvoren) zatvoriDijalogZauzeteSobe();
  }}
>
  <h2 id="naslov-zauzete-sobe">Još si u privatnoj sobi</h2>
  <p>Da bi krenuo dalje, prvo izađi iz privatne sobe. Nastavit ćemo ono što si upravo htio pokrenuti.</p>
  <p>Ako si vlasnik i soba još čeka, izlazak je zatvara za sve. Ako partija već traje, vlasništvo prelazi na drugog člana.</p>
  <div class="dijalog-zauzete-sobe-akcije">
    <button type="button" class="dijalog-zauzete-sobe-ostani" onclick={() => zatvoriDijalogZauzeteSobe()}>
      Ostani
    </button>
    <button type="button" class="dijalog-zauzete-sobe-izadji" onclick={potvrdi}>
      Izađi iz privatne sobe
    </button>
  </div>
</dialog>

<style>
  .dijalog-zauzete-sobe {
    width: min(420px, calc(100vw - 32px));
    padding: 20px;
    border: 0;
    border-radius: 16px;
    background: var(--boja-povrsina, #fff);
    color: var(--boja-tekst-osnovni, #1c1917);
  }

  .dijalog-zauzete-sobe::backdrop {
    background: rgb(0 0 0 / 45%);
  }

  .dijalog-zauzete-sobe h2 {
    margin: 0 0 8px;
    font-size: 1.25rem;
  }

  .dijalog-zauzete-sobe p {
    margin: 0 0 16px;
    line-height: 1.5;
  }

  .dijalog-zauzete-sobe-akcije {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }

  .dijalog-zauzete-sobe button {
    min-height: 44px;
    padding: 0 14px;
    border-radius: 10px;
    font: inherit;
    cursor: pointer;
  }

  .dijalog-zauzete-sobe-ostani {
    border: 1px solid color-mix(in srgb, currentColor 25%, transparent);
    background: transparent;
    color: inherit;
  }

  .dijalog-zauzete-sobe-izadji {
    border: 0;
    background: var(--boja-mint, #2f6f4e);
    color: #fff;
  }
</style>
