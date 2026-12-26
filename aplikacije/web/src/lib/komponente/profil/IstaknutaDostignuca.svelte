<script lang="ts">
  import { ikonaDostignuca } from '$lib/ikone-dostignuca.js';
  import type { Dostignuce } from './tipovi.js';

  let {
    dostignuca,
    onOtvori,
  }: {
    dostignuca: Dostignuce[];
    onOtvori: () => void;
  } = $props();
</script>

{#if dostignuca.length > 0}
  <section
    class="istaknuta"
    aria-label="Istaknuta dostignuća"
    data-testid="profil-istaknuta-dostignuca"
  >
    <h2>Istaknuta dostignuća</h2>
    <ul>
      {#each dostignuca as dostignuce (dostignuce.id)}
        <li>
          <button type="button" onclick={onOtvori}>
            <img src={ikonaDostignuca(dostignuce.id)} alt="" width="28" height="28" />
            <span class="naziv">{dostignuce.naziv}</span>
            <span class="razina">{dostignuce.razina}/{dostignuce.pragovi.length}</span>
          </button>
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .istaknuta { display: grid; gap: 8px; min-width: 0; }
  h2 {
    margin: 0;
    font-family: var(--font-naslov);
    font-size: 1.05rem;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    max-width: 100%;
    min-height: 40px;
    padding: 6px 10px;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina-2);
    color: var(--boja-tekst-osnovni);
    font: inherit;
    cursor: pointer;
  }
  button:focus-visible {
    outline: 2px solid var(--boja-fokus);
    outline-offset: 2px;
  }
  img { width: 28px; height: 28px; object-fit: contain; flex: 0 0 auto; }
  .naziv {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 700;
    font-size: var(--tekst-sitni);
  }
  .razina {
    flex: 0 0 auto;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-mikro, var(--tekst-sitni));
    font-weight: 700;
  }
</style>
