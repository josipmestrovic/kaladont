<script lang="ts">
  import { tick } from 'svelte';
  import { pomakniTabProfila, type PogledProfila } from './tipovi.js';

  let {
    aktivniPogled,
    prikaziAktivnost = false,
    onPromjena,
  }: {
    aktivniPogled: PogledProfila;
    prikaziAktivnost?: boolean;
    onPromjena: (pogled: PogledProfila) => void;
  } = $props();

  const tabovi = $derived<PogledProfila[]>(
    prikaziAktivnost ? ['pregled', 'zbirka', 'povijest'] : ['pregled', 'zbirka'],
  );

  function idTaba(pogled: PogledProfila): string {
    return `tab-profil-${pogled}`;
  }

  function idPanela(pogled: PogledProfila): string {
    return `panel-profil-${pogled}`;
  }

  function naziv(pogled: PogledProfila): string {
    if (pogled === 'pregled') return 'Pregled';
    if (pogled === 'zbirka') return 'Zbirka';
    return 'Aktivnost';
  }

  async function naTipku(dogadaj: KeyboardEvent, pogled: PogledProfila) {
    const sljedeci = pomakniTabProfila(pogled, dogadaj.key, tabovi);
    if (sljedeci === null) return;
    dogadaj.preventDefault();
    if (sljedeci !== pogled) onPromjena(sljedeci);
    await tick();
    document.getElementById(idTaba(sljedeci))?.focus({ preventScroll: true });
  }
</script>

<div class="pogled-tabovi" role="tablist" aria-label="Sadržaj profila">
  {#each tabovi as pogled (pogled)}
    <button
      type="button"
      role="tab"
      id={idTaba(pogled)}
      class:aktivan={aktivniPogled === pogled}
      aria-selected={aktivniPogled === pogled}
      aria-controls={idPanela(pogled)}
      tabindex={aktivniPogled === pogled ? 0 : -1}
      onclick={() => onPromjena(pogled)}
      onkeydown={(dogadaj) => void naTipku(dogadaj, pogled)}
    >
      {naziv(pogled)}
    </button>
  {/each}
</div>

<style>
  .pogled-tabovi {
    display: flex;
    flex-wrap: wrap;
    gap: 0;
    border-bottom: 1px solid var(--boja-obrub);
  }
  button {
    margin: 0 0 -1px;
    padding: 10px 16px;
    border: 1px solid transparent;
    border-bottom: none;
    border-radius: var(--radijus-kontrola) var(--radijus-kontrola) 0 0;
    background: transparent;
    color: var(--boja-tekst-osnovni);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }
  button.aktivan {
    background: var(--boja-povrsina);
    color: var(--boja-tekst-naslov);
    border-color: var(--boja-obrub);
  }
  button:focus-visible {
    outline: 2px solid var(--boja-fokus);
    outline-offset: 2px;
  }
</style>
