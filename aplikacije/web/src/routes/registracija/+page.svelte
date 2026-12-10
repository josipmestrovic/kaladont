<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { ApiGreska, apiSAuthTokenom } from '$lib/api.js';
  import {
    dohvatiAuthKonfiguraciju,
    dohvatiStatusRegistracije,
    siguranPovratniPut,
    zapocniGoogleAutentikaciju,
    zapocniEmailRegistraciju,
    type AuthKonfiguracija,
  } from '$lib/auth-klijent.js';
  import { primijeniAutentificiranuSesiju } from '$lib/auth-sesija.js';
  import { zapocniAuthPrijelaz } from '$lib/identitet.js';
  import AuthRazdjelnik from '$lib/komponente/AuthRazdjelnik.svelte';
  import GoogleAuthGumb from '$lib/komponente/GoogleAuthGumb.svelte';
  import UnosLozinke from '$lib/komponente/UnosLozinke.svelte';
  import UnosNadimka from '$lib/komponente/UnosNadimka.svelte';
  import type { StatusNadimka } from '$lib/nadimak-dostupnost.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  let authKonfiguracija = $state<AuthKonfiguracija | null>(null);
  let ucitavanje = $state(true);
  let korakLegacy = $state<1 | 2>(1);
  let nadimak = $state('');
  let statusNadimka = $state<StatusNadimka>('prazno');
  let email = $state('');
  let lozinka = $state('');
  let prihvatUvjeta = $state(false);
  let potvrdaDob16 = $state(false);
  let prihvacamUvjete = $state(false);

  function emailJeValjan(vrijednost: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(vrijednost.trim());
  }
  let slanjeUTijeku = $state(false);
  let googleUTijeku = $state(false);
  let poruka = $state<string | null>(null);

  async function ucitajPocetnoStanje(): Promise<void> {
    ucitavanje = true;
    poruka = null;
    try {
      const konfiguracija = await dohvatiAuthKonfiguraciju();
      const pending = await dohvatiStatusRegistracije();
      const dopusteniRestart =
        konfiguracija.emailOnboardingOmogucen
        && $page.url.searchParams.get('ponovi') === '1';
      if (pending.aktivan && !dopusteniRestart) {
        void goto(
          pending.emailPotvrdjen
            ? '/dovrsi-registraciju'
            : '/potvrdi-email',
          { replaceState: true },
        );
        return;
      }
      authKonfiguracija = konfiguracija;
    } catch (greska) {
      poruka = greska instanceof Error
        ? greska.message
        : 'Načini registracije trenutačno nisu dostupni.';
    } finally {
      ucitavanje = false;
    }
  }

  onMount(() => {
    void ucitajPocetnoStanje();
  });

  function daljeLegacy(e: SubmitEvent): void {
    e.preventDefault();
    if (statusNadimka === 'dostupan') {
      poruka = null;
      korakLegacy = 2;
    }
  }

  async function zapocniNoviTok(e: SubmitEvent): Promise<void> {
    e.preventDefault();
    if (
      slanjeUTijeku
      || googleUTijeku
      || !emailJeValjan(email)
      || !prihvatUvjeta
    ) return;
    slanjeUTijeku = true;
    poruka = null;
    try {
      const pokrenuta = await zapocniEmailRegistraciju({
        email: email.trim(),
        potvrdaDob16: true,
        prihvacamUvjete: true,
      });
      const putanja = pokrenuta.slanjeEmaila === 'nepotvrdeno'
        ? '/potvrdi-email?slanje=nepotvrdeno'
        : '/potvrdi-email';
      void goto(putanja, { replaceState: true });
    } catch (greska) {
      poruka = greska instanceof Error
        ? greska.message
        : 'Pokretanje registracije nije uspjelo.';
    } finally {
      slanjeUTijeku = false;
    }
  }

  async function dovrsiLegacyRegistraciju(e: SubmitEvent): Promise<void> {
    e.preventDefault();
    if (slanjeUTijeku || !email || lozinka.length < 8 || !potvrdaDob16 || !prihvacamUvjete) return;
    slanjeUTijeku = true;
    poruka = null;
    const zavrsiPrijelaz = zapocniAuthPrijelaz();
    try {
      const odgovor = await apiSAuthTokenom<{
        sesijskiToken: string;
        slanjeEmaila: 'poslano' | 'odbijeno' | 'nepotvrdeno';
      }>('/racuni/registracija', {
        method: 'POST',
        body: JSON.stringify({
          email,
          lozinka,
          nadimak: nadimak.trim(),
          potvrdaDob16: true,
          prihvacamUvjete: true,
        }),
      });
      const primijenjeno = await primijeniAutentificiranuSesiju(
        odgovor.tijelo.sesijskiToken,
        odgovor.authToken,
      );
      if (!primijenjeno) {
        poruka =
          'Registracija je završila, ali je druga kartica u međuvremenu promijenila identitet. Osvježi stranicu prije nastavka.';
        return;
      }
      const putanja = odgovor.tijelo.slanjeEmaila !== 'poslano'
        ? `/potvrdi-email?dobrodosao=1&slanje=${odgovor.tijelo.slanjeEmaila}`
        : '/potvrdi-email?dobrodosao=1';
      void goto(putanja, { replaceState: true });
    } catch (greska) {
      if (greska instanceof ApiGreska && greska.kod === 'NADIMAK_ZAUZET') {
        poruka = greska.message;
        korakLegacy = 1;
      } else {
        poruka = greska instanceof Error ? greska.message : 'Registracija nije uspjela.';
      }
    } finally {
      zavrsiPrijelaz();
      slanjeUTijeku = false;
    }
  }

  async function pokreniGoogle(): Promise<void> {
    const noviTok = authKonfiguracija?.emailOnboardingOmogucen === true;
    if (googleUTijeku || slanjeUTijeku) return;
    if (noviTok && !prihvatUvjeta) return;
    googleUTijeku = true;
    poruka = null;
    try {
      const adresa = await zapocniGoogleAutentikaciju({
        namjera: 'registracija',
        povratniPut: siguranPovratniPut(
          $page.url.searchParams.get('nastavak'),
        ),
        ...(noviTok
          ? { potvrdaDob16: true as const, prihvacamUvjete: true as const }
          : {}),
      });
      window.location.assign(adresa);
    } catch (greska) {
      poruka = greska instanceof Error
        ? greska.message
        : 'Google registracija nije uspjela.';
      googleUTijeku = false;
    }
  }
</script>

<svelte:head>
  <title>Registracija | Kaladont</title>
</svelte:head>

<main class="auth-stranica">
  <h1 class="page-title">Registriraj se u Kaladontu</h1>

  {#if ucitavanje}
    <p class="auth-opis" role="status">Učitavanje načina registracije…</p>
  {:else if !authKonfiguracija}
    <p role="alert" class="auth-greska">
      {poruka ?? 'Načini registracije trenutačno nisu dostupni.'}
    </p>
    <button type="button" class="auth-gumb" onclick={() => void ucitajPocetnoStanje()}>
      Pokušaj ponovno
    </button>
  {:else if authKonfiguracija.emailOnboardingOmogucen}
    <div class="auth-opis uvod">
      <p>
        Napravi račun i zadrži svoj napredak. Najprije potvrđujemo email, a nadimak
        i lozinku biraš tek nakon toga.
      </p>
    </div>

    <form onsubmit={zapocniNoviTok}>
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

      <label class="checkbox-redak">
        <input type="checkbox" bind:checked={prihvatUvjeta} />
        <span>
          Potvrđujem da imam najmanje 16 godina i prihvaćam
          <a href="/uvjeti" target="_blank" rel="noopener noreferrer">Uvjete korištenja</a>
          i
          <a href="/privatnost" target="_blank" rel="noopener noreferrer">Pravila privatnosti</a>.
        </span>
      </label>

      <button
        type="submit"
        disabled={!emailJeValjan(email) || !prihvatUvjeta || slanjeUTijeku || googleUTijeku}
      >
        {slanjeUTijeku ? 'Pripremam potvrdu…' : 'Registriraj se'}
      </button>
    </form>

    {#if authKonfiguracija.googleAuthOmogucen
      && authKonfiguracija.googleNovaRegistracijaOmogucena}
      <AuthRazdjelnik tekst="ILI" />
      <div class="ikone-red">
        <GoogleAuthGumb
          samoIkona
          ucitavanje={googleUTijeku}
          disabled={!prihvatUvjeta || slanjeUTijeku}
          onKlik={() => void pokreniGoogle()}
        />
      </div>
    {/if}

    <p class="auth-opis">
      Već imaš račun?
      <a
        href="/prijava"
        onclick={() => zabiljeziUmamiDogadjaj('prijava-klik', { izvor: 'registracija' })}
      >Prijavi se</a>.
    </p>
  {:else if korakLegacy === 1}
    <div class="auth-opis uvod">
      <p>
        Kada se registriraš, statistika će biti trajno pohranjena i moći ćeš pristupiti
        svom računu s bilo kojeg uređaja.
      </p>
      <p>
        Ako već imaš račun,
        <a
          href="/prijava"
          onclick={() => zabiljeziUmamiDogadjaj('prijava-klik', { izvor: 'registracija' })}
        >prijavi se</a>.
      </p>
      <p>Za početak nam reci svoj nadimak koji ćeš koristiti u igri.</p>
    </div>

    {#if authKonfiguracija.googleAuthOmogucen
      && authKonfiguracija.googleNovaRegistracijaOmogucena}
      <GoogleAuthGumb
        ucitavanje={googleUTijeku}
        disabled={slanjeUTijeku}
        onKlik={() => void pokreniGoogle()}
      />
      <AuthRazdjelnik tekst="ili nastavi korak po korak" />
    {/if}

    <form onsubmit={daljeLegacy}>
      <UnosNadimka
        bind:vrijednost={nadimak}
        oznaka="Tvoj nadimak"
        onStatusPromjena={(status) => { statusNadimka = status; }}
      />
      <button type="submit" disabled={statusNadimka !== 'dostupan'}>Dalje</button>
    </form>
  {:else}
    <p class="auth-opis">
      Email koristimo za potvrdu računa i oporavak lozinke. Ne šaljemo marketinške emailove.
    </p>

    <form onsubmit={dovrsiLegacyRegistraciju}>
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
        oznaka="Lozinka (min. 8 znakova)"
        najmanjaDuljina={8}
        autocomplete="new-password"
      />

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
        <a href="/privatnost" target="_blank" rel="noopener noreferrer">Pravila privatnosti</a>
      </p>

      <button
        type="submit"
        disabled={!email || lozinka.length < 8 || !potvrdaDob16 || !prihvacamUvjete || slanjeUTijeku}
      >
        {slanjeUTijeku ? 'Stvaram račun…' : 'Registriraj se'}
      </button>
    </form>
  {/if}

  {#if poruka && authKonfiguracija}
    <p role="alert" class="auth-greska">{poruka}</p>
  {/if}
</main>

<style>
  .uvod {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .uvod p {
    margin: 0;
  }

  .ikone-red {
    display: flex;
    justify-content: center;
    width: 100%;
  }

  .checkbox-redak {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    width: 100%;
    color: var(--boja-tekst-sekundarni);
    line-height: 1.4;
    cursor: pointer;
    font-weight: 500;
  }

  .checkbox-redak input[type='checkbox'] {
    box-sizing: border-box;
    flex: 0 0 auto;
    width: 1.125rem;
    height: 1.125rem;
    margin: 0.2em 0 0;
    padding: 0;
    border: none;
    border-radius: 0;
    background: transparent;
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
    font-size: var(--tekst-sitni);
    color: var(--boja-tekst-sekundarni);
  }
</style>
