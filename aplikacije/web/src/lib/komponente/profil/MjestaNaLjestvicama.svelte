<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '$lib/api.js';
  import {
    grupirajRangiraneLjestvice,
    imaPrikazStanjaLjestvica,
    type PrikazStanjaLjestvica,
  } from '$lib/naslovnica-ljestvice.js';
  import type { OdgovorSazetkaLjestvice } from 'zajednicko';

  let { igracId }: { igracId: string } = $props();
  let prikaz = $state<PrikazStanjaLjestvica>({ vremenske: [], napredak: null });
  const kontejneri = $derived([
    ...prikaz.vremenske,
    ...(prikaz.napredak ? [prikaz.napredak] : []),
  ]);

  onMount(() => {
    let otkazano = false;
    void api<OdgovorSazetkaLjestvice>(`/ljestvice/sazetak?igracId=${encodeURIComponent(igracId)}`)
      .then((odgovor) => {
        if (!otkazano) prikaz = grupirajRangiraneLjestvice(odgovor.rangirani ?? []);
      })
      .catch(() => {
        if (!otkazano) prikaz = { vremenske: [], napredak: null };
      });
    return () => {
      otkazano = true;
    };
  });
</script>

{#if imaPrikazStanjaLjestvica(prikaz)}
  <section class="mjesta-ljestvica" aria-labelledby="naslov-mjesta-ljestvica">
    <h2 id="naslov-mjesta-ljestvica">Mjesta na ljestvicama</h2>
    <div class="tablice">
      {#each kontejneri as kontejner (kontejner.id)}
        <section class="kontejner-ljestvice" aria-labelledby="ljestvica-{kontejner.id}">
          <h3 id="ljestvica-{kontejner.id}">{kontejner.naslov}</h3>
          <ul>
            {#each kontejner.stavke as stavka (stavka.href)}
              <li>
                <a class="redak-ljestvice" href={stavka.href} aria-label={stavka.aria}>
                  <span>{stavka.natpis}</span>
                  <span class="ljestvica-rang">{stavka.rang}</span>
                </a>
              </li>
            {/each}
          </ul>
        </section>
      {/each}
    </div>
  </section>
{/if}

<style>
  .mjesta-ljestvica {
    display: grid;
    gap: 12px;
  }

  .tablice {
    display: grid;
    gap: 10px;
    grid-template-columns: minmax(0, 1fr);
  }

  /* Na širini profila (~980px) stanu tri tablice; uži prozor spušta na dvije ili jednu. */
  @media (min-width: 1000px) {
    .tablice {
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
    }
  }

  h2 {
    margin: 0;
    font-family: var(--font-naslov);
    font-size: 1.35rem;
  }

  .kontejner-ljestvice {
    display: grid;
    gap: 4px;
    padding: 12px 14px 8px;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kartica, 8px);
    background: var(--boja-povrsina-2);
  }

  .kontejner-ljestvice h3 {
    margin: 0 0 4px;
    font-family: var(--font-naslov);
    font-size: 1.15rem;
    color: var(--boja-tekst-naslov);
  }

  .kontejner-ljestvice ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .redak-ljestvice {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 0;
    border-top: 1px solid color-mix(in srgb, var(--boja-tekst-osnovni) 12%, transparent);
    color: inherit;
    text-decoration: none;
  }

  .redak-ljestvice:hover,
  .redak-ljestvice:focus-visible {
    color: var(--boja-akcent);
  }

  .ljestvica-rang {
    color: var(--boja-crvena);
    font-weight: 700;
    white-space: nowrap;
  }
</style>
