<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { apiSAuthTokenom } from '$lib/api.js';
  import {
    dohvatiAuthKonfiguraciju,
    siguranPovratniPut,
    zapocniGoogleAutentikaciju,
    type AuthKonfiguracija,
  } from '$lib/auth-klijent.js';
  import { primijeniAutentificiranuSesiju } from '$lib/auth-sesija.js';
  import { zapocniAuthPrijelaz } from '$lib/identitet.js';
  import AuthRazdjelnik from '$lib/komponente/AuthRazdjelnik.svelte';
  import GoogleAuthGumb from '$lib/komponente/GoogleAuthGumb.svelte';
  import UnosLozinke from '$lib/komponente/UnosLozinke.svelte';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  let email = $state('');
  let lozinka = $state('');
  let authKonfiguracija = $state<AuthKonfiguracija | null>(null);
  let ucitavanjeKonfiguracije = $state(true);
  let slanjeUTijeku = $state(false);
  let googleUTijeku = $state(false);
  let poruka = $state<string | null>(null);

  async function ucitajKonfiguraciju(): Promise<void> {
    ucitavanjeKonfiguracije = true;
    poruka = null;
    try {
      authKonfiguracija = await dohvatiAuthKonfiguraciju();
    } catch (greska) {
      authKonfiguracija = null;
      poruka = greska instanceof Error
        ? greska.message
        : 'Načini prijave trenutačno nisu dostupni.';
    } finally {
      ucitavanjeKonfiguracije = false;
    }
  }

  onMount(() => {
    void ucitajKonfiguraciju();
  });

  async function posalji(e: SubmitEvent) {
    e.preventDefault();
    if (slanjeUTijeku || googleUTijeku) return;
    slanjeUTijeku = true;
    poruka = null;
    const zavrsiPrijelaz = zapocniAuthPrijelaz();
    try {
      const odgovor = await apiSAuthTokenom<{
        sesijskiToken: string;
        emailPotvrdjen: boolean;
      }>('/racuni/prijava', {
        method: 'POST',
        body: JSON.stringify({ email, lozinka }),
      });
      const primijenjeno = await primijeniAutentificiranuSesiju(
        odgovor.tijelo.sesijskiToken,
        odgovor.authToken,
        { postojeciRacun: true },
      );
      if (!primijenjeno) {
        poruka =
          'Prijava je završila, ali je u drugoj kartici u međuvremenu promijenjen identitet. Osvježi ovu stranicu prije nastavka.';
        return;
      }
      void goto(
        odgovor.tijelo.emailPotvrdjen
          ? siguranPovratniPut($page.url.searchParams.get('nastavak'))
          : '/potvrdi-email',
      );
    } catch (greska) {
      poruka = greska instanceof Error ? greska.message : 'Prijava nije uspjela.';
    } finally {
      zavrsiPrijelaz();
      slanjeUTijeku = false;
    }
  }

  async function pokreniGoogle(): Promise<void> {
    if (googleUTijeku || slanjeUTijeku) return;
    googleUTijeku = true;
    poruka = null;
    try {
      const adresa = await zapocniGoogleAutentikaciju({
        namjera: 'prijava',
        povratniPut: siguranPovratniPut(
          $page.url.searchParams.get('nastavak'),
        ),
      });
      window.location.assign(adresa);
    } catch (greska) {
      poruka = greska instanceof Error
        ? greska.message
        : 'Google prijava nije uspjela.';
      googleUTijeku = false;
    }
  }
</script>

<svelte:head>
  <title>Prijava | Kaladont</title>
</svelte:head>

<main class="auth-stranica">
  <h1 class="page-title">Prijava</h1>

  {#if ucitavanjeKonfiguracije}
    <p class="auth-opis" role="status">Učitavanje načina prijave…</p>
  {:else if !authKonfiguracija}
    <p role="alert" class="auth-greska">
      {poruka ?? 'Načini prijave trenutačno nisu dostupni.'}
    </p>
    <button
      type="button"
      class="auth-gumb"
      onclick={() => void ucitajKonfiguraciju()}
    >
      Pokušaj ponovno
    </button>
  {:else}
    {#if authKonfiguracija.googleAuthOmogucen}
      <GoogleAuthGumb
        ucitavanje={googleUTijeku}
        disabled={slanjeUTijeku}
        onKlik={() => void pokreniGoogle()}
      />
      <AuthRazdjelnik />
    {/if}

    <form onsubmit={posalji}>
      <label class="labela">
        Email
        <input
          type="email"
          bind:value={email}
          required
          autocomplete="email"
          placeholder="tvoj@email.com"
        />
      </label>

      <UnosLozinke
        bind:vrijednost={lozinka}
        autocomplete="current-password"
      />

      <button
        type="submit"
        disabled={!email || !lozinka || slanjeUTijeku || googleUTijeku}
      >
        {slanjeUTijeku ? 'Prijava...' : 'Prijavi se'}
      </button>
    </form>

    {#if poruka}
      <p role="alert" class="auth-greska">{poruka}</p>
    {/if}

    <p class="auth-link">
      Nemaš račun?
      <a
        href="/registracija"
        onclick={() => zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'prijava' })}
      >Registriraj se</a>
    </p>
    <p class="auth-link"><a href="/zaboravljena-lozinka">Zaboravio/la si lozinku?</a></p>
  {/if}
</main>
