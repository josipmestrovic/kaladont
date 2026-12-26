<script lang="ts">
  import type { KorakStoDalje } from '$lib/profil-prazan.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  let { koraci }: { koraci: KorakStoDalje[] } = $props();
</script>

<section class="sto-dalje" aria-labelledby="sto-dalje-naslov" data-testid="profil-sto-dalje">
  <h2 id="sto-dalje-naslov">Što dalje</h2>
  <ol>
    {#each koraci as korak (korak.id)}
      <li class={['korak', { gotovo: korak.gotovo }]}>
        <a
          href={korak.href}
          data-testid={`profil-sto-dalje-${korak.id}`}
          onclick={() => zabiljeziUmamiDogadjaj('mod-klik', { mod: korak.umamiMod, izvor: 'profil' })}
        >
          <span class="oznaka" aria-hidden="true">{korak.gotovo ? '✓' : '○'}</span>
          <span>{korak.natpis}</span>
          {#if korak.gotovo}
            <span class="status">Gotovo</span>
          {/if}
        </a>
      </li>
    {/each}
  </ol>
</section>

<style>
  .sto-dalje { display: grid; gap: 12px; }
  h2 {
    margin: 0;
    font-family: var(--font-naslov);
    font-size: 1.35rem;
  }
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 8px;
  }
  a {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    padding: 10px 12px;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina);
    color: var(--boja-tekst-osnovni);
    text-decoration: none;
    font-weight: 700;
  }
  a:focus-visible {
    outline: 2px solid var(--boja-fokus);
    outline-offset: 2px;
  }
  .oznaka {
    flex: 0 0 auto;
    width: 1.4rem;
    text-align: center;
    color: var(--boja-tekst-sekundarni);
  }
  li.gotovo a { color: var(--boja-tekst-sekundarni); }
  li.gotovo .oznaka { color: var(--boja-uspjeh-tekst, var(--boja-isticanje-tekst)); }
  li.korak { min-width: 0; }
  .status {
    margin-left: auto;
    font-size: var(--tekst-sitni);
    font-weight: 700;
  }
</style>
