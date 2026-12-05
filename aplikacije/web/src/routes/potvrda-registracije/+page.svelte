<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { ApiGreska } from '$lib/api.js';
  import { potvrdiEmailRegistracije } from '$lib/auth-klijent.js';

  const token = $derived($page.url.searchParams.get('token') ?? '');
  let saljeSe = $state(false);
  let greska = $state<string | null>(
    token ? null : 'Poveznica za potvrdu nije ispravna.',
  );

  async function potvrdi(): Promise<void> {
    if (saljeSe || !token) return;
    saljeSe = true;
    greska = null;
    try {
      await potvrdiEmailRegistracije(token);
      void goto('/dovrsi-registraciju', { replaceState: true });
    } catch (razlog) {
      if (razlog instanceof ApiGreska && razlog.kod === 'DRUGI_PREGLEDNIK') {
        greska =
          'Otvori poveznicu u istom pregledniku u kojem si započeo/la registraciju ili pokreni postupak ponovno.';
      } else {
        greska = razlog instanceof Error
          ? razlog.message
          : 'Potvrda emaila nije uspjela.';
      }
    } finally {
      saljeSe = false;
    }
  }
</script>

<svelte:head>
  <title>Potvrda registracije | Kaladont</title>
  <meta name="referrer" content="no-referrer" />
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="auth-stranica potvrda-registracije">
  <p class="nadnaslov">Zadnji korak potvrde</p>
  <h1 class="page-title">Potvrdi email adresu</h1>
  <p class="auth-opis">
    Samo otvaranje ove stranice ništa ne mijenja. Potvrdi poveznicu klikom na gumb kako
    bi nastavio/la registraciju.
  </p>

  <button
    type="button"
    class="auth-gumb"
    onclick={() => void potvrdi()}
    disabled={!token || saljeSe}
  >
    {saljeSe ? 'Potvrđujem…' : 'Potvrdi email i nastavi'}
  </button>

  {#if greska}
    <p class="auth-greska" role="alert">{greska}</p>
    <p class="auth-link">
      <a href="/registracija?ponovi=1">Pokreni registraciju ponovno</a>
    </p>
  {/if}
</main>

<style>
  .potvrda-registracije {
    margin: 0 auto;
  }

  .nadnaslov {
    margin: 0;
    color: var(--boja-akcent);
    font-size: var(--tekst-sitni);
    font-weight: 800;
    text-transform: uppercase;
  }
</style>
