<script lang="ts">
  import type { NapredakIzazovaProfil } from './tipovi.js';

  let { napredak }: { napredak: NapredakIzazovaProfil } = $props();
</script>

<section class="napredak-izazova" aria-labelledby="napredak-izazova-naslov">
  <h3 id="napredak-izazova-naslov">
    <img src="/ikone/06-trofej.webp" alt="" width="22" height="22" />
    Napredak u izazovima
  </h3>
  <div class="metrike">
    <div>
      <strong class="lvl">LVL {napredak.trenutniLevel}</strong>
      <span>Trenutni LVL</span>
    </div>
    <div>
      <strong>{napredak.zavrseniIzazovi}</strong>
      <span>Završeni izazovi</span>
    </div>
  </div>
  {#if napredak.milestoneNagrade && napredak.milestoneNagrade.length > 0}
    <ul class="milestone-lista" aria-label="Milestone nagrade izazova">
      {#each napredak.milestoneNagrade as m (m.prag)}
        <li class:osvojeno={m.osvojeno}>{m.naziv}</li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .napredak-izazova {
    display: grid;
    gap: 12px;
    padding: 16px;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kartica, 8px);
    background: var(--boja-povrsina-2);
  }
  h3 {
    margin: 0;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-family: var(--font-naslov);
    font-size: 1.25rem;
  }
  h3 img {
    width: 22px;
    height: 22px;
    object-fit: contain;
    flex: none;
  }
  .metrike {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  .metrike div { display: grid; gap: 4px; }
  .metrike strong {
    font-family: var(--font-naslov);
    font-size: 1.45rem;
    line-height: 1.1;
  }
  .lvl { color: var(--boja-isticanje-tekst); }
  .metrike span { color: var(--boja-tekst-sekundarni); font-size: var(--tekst-sitni); }
  .milestone-lista {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .milestone-lista li {
    padding: 4px 8px;
    border: 1px solid var(--boja-obrub);
    border-radius: 999px;
    font-size: var(--tekst-sitni);
    color: var(--boja-tekst-sekundarni);
  }
  .milestone-lista li.osvojeno {
    border-color: var(--boja-zlato-obrub, var(--boja-obrub-jaci));
    color: var(--boja-tekst-osnovni);
    font-weight: 700;
  }
</style>
