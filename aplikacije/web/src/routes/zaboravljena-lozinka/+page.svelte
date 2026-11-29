<script lang="ts">
  import { api } from '$lib/api.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  let email = $state('');
  let poslano = $state(false);
  let poruka = $state<string | null>(null);

  async function posalji(event: SubmitEvent) {
    event.preventDefault();
    poruka = null;
    try {
      await api('/racuni/zaboravljena-lozinka', { method: 'POST', body: JSON.stringify({ email }) });
      poslano = true;
    } catch (greska) {
      poruka = greska instanceof Error ? greska.message : 'Zahtjev nije uspio.';
    }
  }
</script>

<svelte:head>
  <title>Zaboravljena lozinka | Kaladont</title>
</svelte:head>

<main class="auth-stranica">
  <h1 class="page-title">Reset lozinke</h1>
  {#if poslano}
    <p class="auth-opis">Ako račun postoji, poslali smo upute na unesenu email adresu.</p>
    <p class="auth-link">
      Nemaš račun?
      <a
        href="/registracija"
        onclick={() => zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'zaboravljena_lozinka' })}
      >Registriraj se</a>.
    </p>
    <p class="auth-link">
      <a
        href="/prijava"
        onclick={() => zabiljeziUmamiDogadjaj('prijava-klik', { izvor: 'zaboravljena_lozinka' })}
      >Natrag na prijavu</a>
    </p>
  {:else}
    <form onsubmit={posalji}>
      <label class="labela">
        Email
        <input type="email" bind:value={email} required placeholder="tvoj@email.com" />
      </label>
      <button type="submit">Pošalji upute</button>
    </form>
    <p class="auth-link"><a href="/prijava">Natrag na prijavu</a></p>
  {/if}
  {#if poruka}<p role="alert" class="auth-greska">{poruka}</p>{/if}
</main>
