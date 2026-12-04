<script lang="ts">
  import { goto } from '$app/navigation';
  import { ApiGreska, api } from '$lib/api.js';
  import { spremiSesijskiToken, zapocniAuthPrijelaz } from '$lib/identitet.js';
  import { osvjeziSocketIdentitet } from '$lib/socket.js';
  import UnosLozinke from '$lib/komponente/UnosLozinke.svelte';
  import UnosNadimka from '$lib/komponente/UnosNadimka.svelte';
  import type { StatusNadimka } from '$lib/nadimak-dostupnost.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  let korak = $state<1 | 2>(1);
  let nadimak = $state('');
  let statusNadimka = $state<StatusNadimka>('prazno');
  let email = $state('');
  let lozinka = $state('');
  let potvrdaDob16 = $state(false);
  let prihvacamUvjete = $state(false);
  let slanjeUTijeku = $state(false);
  let poruka = $state<string | null>(null);

  function daljeKorak(e: SubmitEvent) {
    e.preventDefault();
    if (statusNadimka === 'dostupan') {
      poruka = null;
      korak = 2;
    }
  }

  // Račun se stvara ovdje; poslužitelj dodjeljuje zadani avatar, uređivanje je naknadno na profilu.
  async function dovrsiregistraciju(e: SubmitEvent): Promise<void> {
    e.preventDefault();
    if (slanjeUTijeku || !email || lozinka.length < 8 || !potvrdaDob16 || !prihvacamUvjete) return;
    slanjeUTijeku = true;
    poruka = null;
    const zavrsiAuthPrijelaz = zapocniAuthPrijelaz();
    try {
      const odgovor = await api<{ sesijskiToken: string }>('/racuni/registracija', {
        method: 'POST',
        body: JSON.stringify({
          email,
          lozinka,
          nadimak: nadimak.trim(),
          potvrdaDob16: true,
          prihvacamUvjete: true,
        }),
      });
      spremiSesijskiToken(odgovor.sesijskiToken);
      await osvjeziSocketIdentitet();
      window.dispatchEvent(new CustomEvent('kaladont:identitet-promijenjen'));
      void goto('/potvrdi-email?dobrodosao=1', { replaceState: true });
    } catch (greska) {
      if (greska instanceof ApiGreska && greska.kod === 'NADIMAK_ZAUZET') {
        poruka = greska.message;
        korak = 1;
      } else {
        poruka = greska instanceof Error ? greska.message : 'Registracija nije uspjela.';
      }
      slanjeUTijeku = false;
    } finally {
      zavrsiAuthPrijelaz();
    }
  }
</script>

<svelte:head>
  <title>Registracija | Kaladont</title>
</svelte:head>

<main class="auth-stranica">
  <h1 class="page-title">Registriraj se u Kaladontu</h1>

  {#if korak === 1}
    <div class="auth-opis uvod">
      <p>
        Kada se registriraš, statistika će biti trajno pohranjena i moći ćeš pristupiti svom računu s bilo kojeg uređaja.
      </p>
      <p>
        Ako već imaš račun,
        <a
          href="/prijava"
          onclick={() => zabiljeziUmamiDogadjaj('prijava-klik', { izvor: 'registracija' })}
        >prijavi se</a>.
      </p>
      <p>
        Za početak nam reci svoj nadimak koji ćeš koristiti u igri (ovo ostali igrači vide).
      </p>
    </div>

    <form onsubmit={daljeKorak}>
      <UnosNadimka
        bind:vrijednost={nadimak}
        oznaka="Tvoj nadimak"
        onStatusPromjena={(s) => { statusNadimka = s; }}
      />
      <button type="submit" disabled={statusNadimka !== 'dostupan'}>
        Dalje
      </button>
    </form>
  {:else}
    <p class="auth-opis">
      Email koristimo za potvrdu računa i oporavak lozinke. Obavijesti u igri (sandučic) ostaju unutar aplikacije — ne šaljemo marketinške emailove.
    </p>

    <form onsubmit={dovrsiregistraciju}>
      <label class="labela">
        Email
        <input type="email" bind:value={email} required placeholder="tvoj@email.com" />
      </label>

      <UnosLozinke bind:vrijednost={lozinka} oznaka="Lozinka (min. 8 znakova)" najmanjaDuljina={8} />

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

  {#if poruka}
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

  /* Ne nasljeđuj width/padding tekstualnih inputa — kvačica ostaje fiksna uz prvi red teksta. */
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
