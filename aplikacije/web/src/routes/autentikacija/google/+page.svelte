<script lang="ts">
  import { goto } from '$app/navigation';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { ApiGreska } from '$lib/api.js';
  import {
    dohvatiStatusRegistracije,
    dovrsiGoogleAutentikaciju,
    siguranPovratniPut,
  } from '$lib/auth-klijent.js';
  import { primijeniAutentificiranuSesiju } from '$lib/auth-sesija.js';
  import {
    dohvatiAuthToken,
    zapocniAuthPrijelaz,
  } from '$lib/identitet.js';
  import UnosLozinke from '$lib/komponente/UnosLozinke.svelte';

  let naslov = $state('Dovršavam Google prijavu…');
  let opis = $state('Provjeravam siguran povratak u Kaladont. Ne zatvaraj ovu karticu.');
  let greska = $state<string | null>(null);
  let mozePonovno = $state(false);
  let potrebnoPovezivanje = $state(false);
  let potrebnaLozinka = $state(false);
  let lozinka = $state('');
  let slanjeLozinke = $state(false);
  let putanjaPrijave = $state('/prijava');
  let povratniPut = '/';
  let aktivno = false;
  let obradaUTijeku = false;
  let slanjeEmailaNepotvrdeno = false;

  function ocistiCallbackParametre(): void {
    if (window.location.pathname === '/autentikacija/google') {
      window.history.replaceState(window.history.state, '', '/autentikacija/google');
    }
  }

  async function obradiGoogleHandoff(lozinkaZaDokaz?: string): Promise<void> {
    if (obradaUTijeku) return;
    obradaUTijeku = true;
    const zavrsiPrijelaz = zapocniAuthPrijelaz();
    try {
      const odgovor = await dovrsiGoogleAutentikaciju(lozinkaZaDokaz);
      const izdanaSesija = odgovor.tijelo.sesijskiToken;
      const primijenjeno =
        izdanaSesija
          ? await primijeniAutentificiranuSesiju(
              izdanaSesija,
              odgovor.authToken,
              { postojeciRacun: odgovor.tijelo.tip === 'prijavljen' },
            )
          : null;
      if (!aktivno) return;
      ocistiCallbackParametre();
      potrebnaLozinka = false;
      if (
        primijenjeno === false
        || (
          primijenjeno === null
          && dohvatiAuthToken() !== odgovor.authToken
        )
      ) {
        naslov = 'Prijava je dovršena u drugoj kartici';
        opis =
          'Noviji identitet nije promijenjen. Osvježi ovu karticu prije nastavka.';
        mozePonovno = true;
        return;
      }
      switch (odgovor.tijelo.tip) {
        case 'prijavljen': {
          if (!odgovor.tijelo.sesijskiToken) {
            throw new Error('Google prijava nije vratila valjanu sesiju.');
          }
          if (primijenjeno !== true) {
            naslov = 'Prijava je dovršena u drugoj kartici';
            opis =
              'Noviji identitet nije promijenjen. Osvježi ovu karticu prije nastavka.';
            mozePonovno = true;
            return;
          }
          void goto(povratniPut, { replaceState: true });
          return;
        }
        case 'potrebno_dovrsavanje_registracije':
          void goto('/dovrsi-registraciju', { replaceState: true });
          return;
        case 'potrebna_potvrda_emaila':
          void goto(
            slanjeEmailaNepotvrdeno
              ? '/potvrdi-email?slanje=nepotvrdeno'
              : '/potvrdi-email',
            { replaceState: true },
          );
          return;
        case 'potrebno_povezivanje':
          if (primijenjeno === true) {
            void goto(povratniPut, { replaceState: true });
            return;
          }
          naslov = 'Ovaj email već ima Kaladont račun';
          opis =
            'Račune ne povezujemo samo zato što dijele email adresu. Prijavi se na postojeći račun emailom i lozinkom.';
          potrebnoPovezivanje = true;
          return;
        case 'istekao_ili_neuspjesan':
          naslov = 'Google prijava nije dovršena';
          opis =
            'Postupak je otkazan, istekao ili nije uspješno potvrđen. Tvoj postojeći identitet nije promijenjen.';
          greska = 'Pokreni Google prijavu ponovno kada budeš spreman/na.';
          mozePonovno = true;
          return;
      }
    } catch (razlog) {
      if (!aktivno) {
        console.error('Završetak Google prijave nije uspio nakon odlaska s callbacka.', razlog);
        return;
      }
      if (
        razlog instanceof ApiGreska
        && (razlog.kod === 'LOZINKA_POTREBNA'
          || razlog.kod === 'LOZINKA_NEISPRAVNA')
      ) {
        naslov = 'Potvrdi povezivanje Google računa';
        opis =
          'Upiši trenutnu Kaladont lozinku za ovaj račun. Google identitet neće se povezati bez te potvrde.';
        potrebnaLozinka = true;
        greska = razlog.kod === 'LOZINKA_NEISPRAVNA'
          ? 'Trenutna lozinka nije ispravna.'
          : null;
        mozePonovno = false;
        return;
      }
      ocistiCallbackParametre();
      if (razlog instanceof ApiGreska && razlog.status === 404) {
        const status = await dohvatiStatusRegistracije().catch(() => null);
        if (status?.aktivan) {
          void goto(
            status.emailPotvrdjen
              ? '/dovrsi-registraciju'
              : slanjeEmailaNepotvrdeno
                ? '/potvrdi-email?slanje=nepotvrdeno'
                : '/potvrdi-email',
            { replaceState: true },
          );
          return;
        }
      }
      naslov = 'Povratak iz Google prijave nije valjan';
      opis = 'Postupak više nije moguće sigurno dovršiti u ovoj kartici.';
      greska = razlog instanceof ApiGreska && razlog.status === 404
        ? 'Google prijava trenutačno nije dostupna.'
        : razlog instanceof Error
          ? razlog.message
          : 'Google prijava nije uspješna.';
      mozePonovno = true;
    } finally {
      obradaUTijeku = false;
      zavrsiPrijelaz();
    }
  }

  onMount(() => {
    aktivno = true;
    povratniPut = siguranPovratniPut(
      $page.url.searchParams.get('nastavak'),
    );
    slanjeEmailaNepotvrdeno =
      $page.url.searchParams.get('slanje') === 'nepotvrdeno';
    putanjaPrijave = povratniPut === '/'
      ? '/prijava'
      : `/prijava?nastavak=${encodeURIComponent(povratniPut)}`;
    void obradiGoogleHandoff();
    return () => {
      aktivno = false;
    };
  });

  async function potvrdiLozinku(event: SubmitEvent) {
    event.preventDefault();
    if (!lozinka || slanjeLozinke) return;
    slanjeLozinke = true;
    greska = null;
    try {
      await obradiGoogleHandoff(lozinka);
    } finally {
      lozinka = '';
      slanjeLozinke = false;
    }
  }
</script>

<svelte:head>
  <title>Google prijava | Kaladont</title>
  <meta name="referrer" content="no-referrer" />
  <meta name="robots" content="noindex, nofollow" />
</svelte:head>

<main class="auth-stranica google-povratak">
  <p class="nadnaslov">Sigurna prijava</p>
  <h1 class="page-title">{naslov}</h1>
  <p class="auth-opis" aria-live="polite">{opis}</p>

  {#if greska}
    <p class="auth-greska" role="alert">{greska}</p>
  {/if}

  {#if potrebnaLozinka}
    <form class="forma-potvrde-lozinke" onsubmit={potvrdiLozinku}>
      <UnosLozinke
        bind:vrijednost={lozinka}
        oznaka="Trenutna lozinka"
        placeholder="Trenutna lozinka"
        autocomplete="current-password"
      />
      <button type="submit" disabled={slanjeLozinke || !lozinka}>
        {slanjeLozinke ? 'Potvrđujem…' : 'Potvrdi i poveži Google račun'}
      </button>
    </form>
  {:else if potrebnoPovezivanje}
    <div class="akcije">
      <a href={putanjaPrijave}>Prijavi se postojećim računom</a>
      <a class="sporedno" href="/">Nastavi kao gost</a>
    </div>
  {:else if mozePonovno}
    <div class="akcije">
      <a href={putanjaPrijave}>Pokušaj prijavu ponovno</a>
      <a class="sporedno" href="/">Povratak na naslovnu</a>
    </div>
  {:else}
    <div class="ucitavanje" role="status" aria-label="Dovršavanje prijave">
      <span></span><span></span><span></span>
    </div>
  {/if}
</main>

<style>
  .google-povratak {
    min-height: 360px;
    justify-content: center;
  }

  .nadnaslov {
    margin: 0;
    color: var(--boja-akcent);
    font-size: var(--tekst-sitni);
    font-weight: 800;
    text-transform: uppercase;
  }

  .forma-potvrde-lozinke {
    display: grid;
    gap: 12px;
    width: 100%;
  }

  .forma-potvrde-lozinke button {
    padding: 12px 16px;
    border: 0;
    border-radius: var(--radijus-kontrola);
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }

  .forma-potvrde-lozinke button:disabled {
    cursor: default;
    opacity: 0.55;
  }

  .akcije {
    display: grid;
    gap: 12px;
    width: 100%;
  }

  .akcije a {
    padding: 12px 16px;
    border-radius: var(--radijus-kontrola);
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    font-weight: 700;
    text-align: center;
    text-decoration: none;
  }

  .akcije .sporedno {
    border: 1px solid var(--boja-obrub);
    background: transparent;
    color: var(--boja-tekst-osnovni);
  }

  .ucitavanje {
    display: flex;
    gap: 8px;
    padding-top: 8px;
  }

  .ucitavanje span {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--boja-akcent);
    animation: puls 1.2s ease-in-out infinite alternate;
  }

  .ucitavanje span:nth-child(2) {
    animation-delay: 0.2s;
  }

  .ucitavanje span:nth-child(3) {
    animation-delay: 0.4s;
  }

  @keyframes puls {
    from { opacity: 0.35; }
    to { opacity: 1; }
  }

  @media (prefers-reduced-motion: reduce) {
    .ucitavanje span {
      animation: none;
    }
  }
</style>
