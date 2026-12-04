<script lang="ts">
  import { goto } from '$app/navigation';
  import { api } from '$lib/api.js';
  import { spremiSesijskiToken, zapocniAuthPrijelaz } from '$lib/identitet.js';
  import { osvjeziSocketIdentitet } from '$lib/socket.js';
  import UnosLozinke from '$lib/komponente/UnosLozinke.svelte';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  let email = $state('');
  let lozinka = $state('');
  let slanjeUTijeku = $state(false);
  let poruka = $state<string | null>(null);

  async function posalji(e: SubmitEvent) {
    e.preventDefault();
    if (slanjeUTijeku) return;
    slanjeUTijeku = true;
    poruka = null;
    const zavrsiAuthPrijelaz = zapocniAuthPrijelaz();
    try {
      const odgovor = await api<{ sesijskiToken: string; emailPotvrdjen: boolean }>('/racuni/prijava', {
        method: 'POST',
        body: JSON.stringify({ email, lozinka }),
      });
      spremiSesijskiToken(odgovor.sesijskiToken);
      await osvjeziSocketIdentitet();
      window.dispatchEvent(new CustomEvent('kaladont:identitet-promijenjen'));
      void goto(odgovor.emailPotvrdjen ? '/' : '/potvrdi-email');
    } catch (greska) {
      poruka = greska instanceof Error ? greska.message : 'Prijava nije uspjela.';
    } finally {
      slanjeUTijeku = false;
      zavrsiAuthPrijelaz();
    }
  }
</script>

<svelte:head>
  <title>Prijava | Kaladont</title>
</svelte:head>

<main class="auth-stranica">
  <h1 class="page-title">Prijava</h1>

  <form onsubmit={posalji}>
    <label class="labela">
      Email
      <input type="email" bind:value={email} required placeholder="tvoj@email.com" />
    </label>

    <UnosLozinke bind:vrijednost={lozinka} />

    <button type="submit" disabled={!email || !lozinka || slanjeUTijeku}>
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
</main>
