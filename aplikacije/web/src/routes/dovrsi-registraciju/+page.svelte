<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { ApiGreska } from '$lib/api.js';
  import {
    dohvatiStatusRegistracije,
    dovrsiRegistraciju,
  } from '$lib/auth-klijent.js';
  import { primijeniAutentificiranuSesiju } from '$lib/auth-sesija.js';
  import {
    dohvatiAuthToken,
    zapocniAuthPrijelaz,
  } from '$lib/identitet.js';
  import UnosLozinke from '$lib/komponente/UnosLozinke.svelte';
  import UnosNadimka from '$lib/komponente/UnosNadimka.svelte';
  import type { StatusNadimka } from '$lib/nadimak-dostupnost.js';
  import { zabiljeziUspjesnuRegistraciju } from '$lib/umami-registracija.js';

  let ucitavanje = $state(true);
  let pendingSpreman = $state(false);
  let trebaLozinku = $state(false);
  let trebaUvjete = $state(false);
  let nadimak = $state('');
  let lozinka = $state('');
  let statusNadimka = $state<StatusNadimka>('prazno');
  let potvrdaDob16 = $state(false);
  let prihvacamUvjete = $state(false);
  let slanjeUTijeku = $state(false);
  let greska = $state<string | null>(null);
  let kodGreske = $state<string | null>(null);

  async function ucitajPending(): Promise<void> {
    ucitavanje = true;
    greska = null;
    kodGreske = null;
    try {
      if (!dohvatiAuthToken()) {
        kodGreske = 'IDENTITET_NEODGOVARA';
        greska =
          'Otvorena kartica više nema izvorni identitet registracije. Pokreni postupak u istom pregledniku.';
        pendingSpreman = false;
        return;
      }
      const status = await dohvatiStatusRegistracije();
      if (!status.aktivan) {
        greska = 'Registracija na čekanju više nije aktivna. Pokreni postupak ponovno.';
        pendingSpreman = false;
        return;
      }
      if (!status.emailPotvrdjen) {
        greska = 'Najprije potvrdi email adresu u istom pregledniku.';
        pendingSpreman = false;
        return;
      }
      trebaLozinku = status.trebaLozinku;
      trebaUvjete = status.trebaUvjete;
      if (status.predlozeniNadimak) nadimak = status.predlozeniNadimak;
      pendingSpreman = true;
    } catch (razlog) {
      greska = razlog instanceof Error
        ? razlog.message
        : 'Stanje registracije nije dostupno.';
      pendingSpreman = false;
    } finally {
      ucitavanje = false;
    }
  }

  onMount(() => {
    void ucitajPending();
  });

  async function zavrsi(e: SubmitEvent): Promise<void> {
    e.preventDefault();
    if (
      slanjeUTijeku
      || !pendingSpreman
      || statusNadimka !== 'dostupan'
      || (trebaLozinku && lozinka.length < 8)
      || (trebaUvjete && (!potvrdaDob16 || !prihvacamUvjete))
    ) {
      return;
    }
    slanjeUTijeku = true;
    greska = null;
    kodGreske = null;
    const zavrsiPrijelaz = zapocniAuthPrijelaz();
    try {
      const odgovor = await dovrsiRegistraciju({
        nadimak: nadimak.trim(),
        ...(trebaLozinku ? { lozinka } : {}),
        ...(trebaUvjete
          ? { potvrdaDob16: true as const, prihvacamUvjete: true as const }
          : {}),
      });
      zabiljeziUspjesnuRegistraciju();
      const primijenjeno = await primijeniAutentificiranuSesiju(
        odgovor.tijelo.sesijskiToken,
        odgovor.authToken,
      );
      if (!primijenjeno) {
        kodGreske = 'IDENTITET_NEODGOVARA';
        greska =
          'Registracija je uspješna na poslužitelju, ali je druga kartica u međuvremenu promijenila identitet. Osvježi stranicu prije nastavka.';
        pendingSpreman = false;
        return;
      }
      void goto('/', { replaceState: true });
    } catch (razlog) {
      if (razlog instanceof ApiGreska) {
        kodGreske = razlog.kod ?? null;
        if (
          kodGreske === 'IDENTITET_NEODGOVARA'
          || kodGreske === 'SESIJA_NEVALJANA'
          || kodGreske === 'PENDING_NEVALJAN'
          || kodGreske === 'PENDING_NIJE_POTVRDJEN'
          || kodGreske === 'EMAIL_ZAUZET'
        ) {
          pendingSpreman = false;
        }
      }
      greska = razlog instanceof Error
        ? razlog.message
        : 'Dovršavanje registracije nije uspjelo.';
    } finally {
      zavrsiPrijelaz();
      slanjeUTijeku = false;
    }
  }
</script>

<svelte:head>
  <title>Dovrši registraciju | Kaladont</title>
</svelte:head>

<main class="auth-stranica dovrsi-registraciju">
  <p class="nadnaslov">Zadnji korak</p>
  <h1 class="page-title">Kako da te zovemo?</h1>

  {#if ucitavanje}
    <p class="auth-opis" role="status">Provjeravam potvrdu registracije…</p>
  {:else if pendingSpreman}
    <p class="auth-opis">
      Nadimak je javan u igri. Google ime ili email ne koriste se kao nadimak.
    </p>

    <form onsubmit={zavrsi}>
      <UnosNadimka
        bind:vrijednost={nadimak}
        oznaka="Tvoj nadimak"
        onStatusPromjena={(status) => { statusNadimka = status; }}
      />

      {#if trebaLozinku}
        <UnosLozinke
          bind:vrijednost={lozinka}
          oznaka="Lozinka (min. 8 znakova)"
          najmanjaDuljina={8}
          autocomplete="new-password"
        />
      {/if}

      {#if trebaUvjete}
        <label class="checkbox-redak">
          <input type="checkbox" bind:checked={potvrdaDob16} />
          <span>Potvrđujem da imam najmanje 16 godina.</span>
        </label>
        <label class="checkbox-redak">
          <input type="checkbox" bind:checked={prihvacamUvjete} />
          <span>
            Pročitao/la sam i prihvaćam
            <a href="/uvjeti" target="_blank" rel="noopener noreferrer">Uvjete korištenja</a>.
          </span>
        </label>
        <p class="napomena-privatnost">
          Pročitaj i <a href="/privatnost" target="_blank" rel="noopener noreferrer">Pravila privatnosti</a>.
        </p>
      {/if}

      <button
        type="submit"
        disabled={
          statusNadimka !== 'dostupan'
          || (trebaLozinku && lozinka.length < 8)
          || (trebaUvjete && (!potvrdaDob16 || !prihvacamUvjete))
          || slanjeUTijeku
        }
      >
        {slanjeUTijeku ? 'Završavam registraciju…' : 'Završi registraciju'}
      </button>
    </form>
  {:else}
    <p class="auth-greska" role="alert">{greska}</p>
    <div class="akcije">
      <a href="/registracija?ponovi=1">Pokreni registraciju ponovno</a>
      {#if kodGreske === 'IDENTITET_NEODGOVARA'
        || kodGreske === 'SESIJA_NEVALJANA'
        || kodGreske === 'EMAIL_ZAUZET'}
        <a href="/prijava">Prijavi se drugim računom</a>
      {/if}
    </div>
  {/if}

  {#if greska && pendingSpreman}
    <p class="auth-greska" role="alert">{greska}</p>
  {/if}
</main>

<style>
  .nadnaslov {
    margin: 0;
    color: var(--boja-akcent);
    font-size: var(--tekst-sitni);
    font-weight: 800;
    text-transform: uppercase;
  }

  .checkbox-redak {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    width: 100%;
    color: var(--boja-tekst-sekundarni);
    line-height: 1.4;
    font-weight: 500;
  }

  .checkbox-redak input[type='checkbox'] {
    box-sizing: border-box;
    flex: 0 0 auto;
    width: 1.125rem;
    height: 1.125rem;
    margin: 0.2em 0 0;
    accent-color: var(--boja-cta-pozadina);
  }

  .checkbox-redak > span {
    flex: 1 1 auto;
    min-width: 0;
  }

  .checkbox-redak a,
  .napomena-privatnost a {
    color: var(--boja-tekst-naslov);
    font-weight: 700;
  }

  .napomena-privatnost {
    margin: -4px 0 0;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
  }

  .akcije {
    display: grid;
    gap: 12px;
    width: 100%;
  }

  .akcije a {
    color: var(--boja-tekst-naslov);
    font-weight: 700;
  }
</style>
