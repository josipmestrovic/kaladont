<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '$lib/api.js';
  import {
    grupirajRangiraneLjestvice,
    imaPrikazStanjaLjestvica,
    type PrikazStanjaLjestvica,
  } from '$lib/naslovnica-ljestvice.js';
  import type { OdgovorSazetkaLjestvice } from 'zajednicko';

  let prikaz = $state<PrikazStanjaLjestvica>({ vremenske: [], napredak: null });

  onMount(() => {
    let otkazano = false;
    void api<OdgovorSazetkaLjestvice>('/ljestvice/sazetak')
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
    <h2 id="naslov-mjesta-ljestvica">Tvoja mjesta na ljestvicama</h2>
    {#if prikaz.vremenske.length > 0}
      <div class="vremenske-grupe">
        {#each prikaz.vremenske as kontejner (kontejner.id)}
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
    {/if}
    {#if prikaz.napredak}
      <section class="kontejner-ljestvice" aria-labelledby="ljestvica-napredak">
        <h3 id="ljestvica-napredak">{prikaz.napredak.naslov}</h3>
        <ul>
          {#each prikaz.napredak.stavke as stavka (stavka.href)}
            <li>
              <a class="redak-ljestvice" href={stavka.href} aria-label={stavka.aria}>
                <span>{stavka.natpis}</span>
                <span class="ljestvica-rang">{stavka.rang}</span>
              </a>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  </section>
{/if}

<style>
  .mjesta-ljestvica {
    display: grid;
    gap: 12px;
  }

  .vremenske-grupe {
    display: grid;
    gap: 10px;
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
