<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { api } from '$lib/api.js';
  import { jeRegistriranKorisnik } from '$lib/identitet.js';
  import {
    animacijeSuceljaUkljucene,
    animiranaPozadinaUkljucena,
    inicijalizirajAnimacijuPozadine,
    postaviAnimacijeSucelja,
    postaviAnimiranuPozadinu,
    smanjenoKretanje,
  } from '$lib/postavke-animacije.js';
  import { osvjeziSocketIdentitet } from '$lib/socket.js';
  import AudioKontrola from '$lib/komponente/AudioKontrola.svelte';
  import PrekidacPostavke from '$lib/komponente/PrekidacPostavke.svelte';
  import UnosLozinke from '$lib/komponente/UnosLozinke.svelte';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  interface Profil {
    igracId: string;
    avatarId: number;
    rang: string | null;
    nadimak: string;
    email: string | null;
    odigrane: number;
    pobjede: number;
    eliminacijeUkupno: number;
    bodoviUkupno: number;
    prosjekBodova: number;
  }

  let profil = $state<Profil | null>(null);
  let greska = $state<string | null>(null);

  let noviEmail = $state('');
  let lozinkaZaEmail = $state('');
  let porukaEmail = $state<string | null>(null);

  let trenutnaLozinka = $state('');
  let novaLozinka = $state('');
  let porukaLozinka = $state<string | null>(null);
  let animacijaUkljucena = $state(true);
  let animacijeSucelja = $state(true);
  let reducedMotionAktivan = $state(false);

  const registriran = jeRegistriranKorisnik();

  onMount(() => {
    inicijalizirajAnimacijuPozadine();
    const odjavaPozadine = animiranaPozadinaUkljucena.subscribe((v) => {
      animacijaUkljucena = v;
    });
    const odjavaSucelja = animacijeSuceljaUkljucene.subscribe((v) => {
      animacijeSucelja = v;
    });
    const odjavaReduced = smanjenoKretanje.subscribe((v) => {
      reducedMotionAktivan = v;
    });
    void (async () => {
      try {
        profil = await api<Profil>('/profil');
      } catch (e) {
        greska = e instanceof Error ? e.message : 'Neuspjelo dohvaćanje profilnih podataka.';
      }
    })();
    return () => {
      odjavaPozadine();
      odjavaSucelja();
      odjavaReduced();
    };
  });

  async function promijeniEmail(e: SubmitEvent) {
    e.preventDefault();
    porukaEmail = null;
    try {
      await api('/profil/email', { method: 'PUT', body: JSON.stringify({ noviEmail, lozinka: lozinkaZaEmail }) });
      void goto('/potvrdi-email');
      lozinkaZaEmail = '';
    } catch (e) {
      porukaEmail = e instanceof Error ? e.message : 'Neuspjela promjena emaila.';
    }
  }

  async function promijeniLozinku(e: SubmitEvent) {
    e.preventDefault();
    porukaLozinka = null;
    try {
      await api('/profil/lozinka', { method: 'PUT', body: JSON.stringify({ trenutnaLozinka, novaLozinka }) });
      porukaLozinka = 'Lozinka uspješno promijenjena.';
      trenutnaLozinka = '';
      novaLozinka = '';
    } catch (e) {
      porukaLozinka = e instanceof Error ? e.message : 'Neuspjela promjena lozinke.';
    }
  }
</script>

<svelte:head>
  <title>Postavke | Kaladont</title>
</svelte:head>

<main id="postavke" class="postavke-stranica">
  <h1 class="page-title">Postavke</h1>

  <section class="sekcija">
    <h2>Zvuk i glasnoća</h2>
    <div class="zvuk-okvir">
      <AudioKontrola />
    </div>
  </section>

  <section class="sekcija">
    <h2>Animacije</h2>
    <PrekidacPostavke
      checked={animacijeSucelja}
      ariaLabel="Animacije sučelja"
      testId="postavka-animacije-sucelja"
      onchange={(ukljucen) => postaviAnimacijeSucelja(ukljucen)}
    >
      <span class="prekidac-opis">
        <strong>Animacije sučelja</strong>
        <span class="podtekst">Animacije stranica, kartica i elemenata sučelja.</span>
      </span>
    </PrekidacPostavke>
    {#if reducedMotionAktivan}
      <p class="podtekst" data-testid="napomena-reduced-motion">
        Animacije sučelja trenutačno su isključene zbog postavki uređaja.
      </p>
    {/if}
    <PrekidacPostavke
      checked={animacijaUkljucena}
      ariaLabel="Animirana pozadina"
      testId="postavka-animirana-pozadina"
      onchange={(ukljucen) => postaviAnimiranuPozadinu(ukljucen)}
    >
      <span class="prekidac-opis">
        <strong>Animirana pozadina</strong>
        <span class="podtekst">Padajuće riječi na naslovnici.</span>
      </span>
    </PrekidacPostavke>
  </section>

  {#if !registriran}
    <section class="sekcija gost-napomena">
      <h2>Dodatne postavke računa</h2>
      <p>
        Igraš kao gost. Za promjenu email adrese ili lozinke, registriraj svoj račun.
      </p>
      <a
        href="/registracija"
        class="cta-gumb"
        onclick={() => zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'postavke' })}
      >Registriraj se</a>
    </section>
  {:else if greska}
    <p role="alert" class="greska">{greska}</p>
  {:else if profil}
    <section class="sekcija">
      <h2>Prilagodi avatar</h2>
      <a
        href="/profil/avatar"
        class="cta-gumb"
        onclick={() =>
          zabiljeziUmamiDogadjaj('avatar-uredjivanje-otvoreno', { izvor: 'postavke' })}
      >Uredi avatar</a>
    </section>

    <section class="sekcija">
      <h2>Promjena email adrese</h2>
      <p class="podtekst">Trenutni email: <strong>{profil.email}</strong></p>
      <form onsubmit={promijeniEmail} class="forma">
        <label class="labela">
          Novi email
          <input type="email" bind:value={noviEmail} required placeholder="novi@email.com" />
        </label>
        <UnosLozinke bind:vrijednost={lozinkaZaEmail} oznaka="Lozinka (za potvrdu)" placeholder="Lozinka" />
        <button type="submit" class="spremnik-gumb">Promijeni email</button>
      </form>
      {#if porukaEmail}<p class="obavijest">{porukaEmail}</p>{/if}
    </section>

    <section class="sekcija">
      <h2>Promjena lozinke</h2>
      <form onsubmit={promijeniLozinku} class="forma">
        <UnosLozinke bind:vrijednost={trenutnaLozinka} oznaka="Trenutna lozinka" placeholder="Trenutna lozinka" />
        <UnosLozinke bind:vrijednost={novaLozinka} oznaka="Nova lozinka (min. 8 znakova)" placeholder="Nova lozinka" najmanjaDuljina={8} />
        <button type="submit" class="spremnik-gumb">Promijeni lozinku</button>
      </form>
      {#if porukaLozinka}<p class="obavijest">{porukaLozinka}</p>{/if}
    </section>
  {/if}
</main>

<style>
  .postavke-stranica {
    max-width: 520px;
    padding: 24px 0;
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .sekcija {
    background: var(--boja-povrsina);
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kartica);
    padding: 20px;
    box-shadow: var(--sjena-suptilna);
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .sekcija h2 {
    font-size: var(--naslov-3);
    margin: 0;
  }

  .zvuk-okvir {
    padding: 4px 0;
  }

  .gost-napomena {
    background: var(--boja-zlato-pozadina);
    border-color: var(--boja-zlato-obrub);
  }

  .gost-napomena p {
    margin: 0;
    color: var(--boja-zlato-tekst);
  }

  .cta-gumb {
    display: inline-block;
    align-self: flex-start;
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    font-weight: 700;
    text-decoration: none;
    padding: 10px 20px;
    border-radius: var(--radijus-kontrola);
    font-size: var(--tekst-sitni);
  }

  .podtekst {
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
  }

  .prekidac-opis {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .prekidac-opis .podtekst {
    font-weight: 400;
  }

  .forma {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .labela {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-weight: 600;
    font-size: var(--tekst-sitni);
  }

  input {
    font-size: 16px;
    padding: 10px 14px;
    border-radius: var(--radijus-kartica);
    border: 2px solid var(--boja-obrub);
    background: var(--boja-povrsina-3);
    color: var(--boja-tekst-osnovni);
    width: 100%;
  }

  .spremnik-gumb {
    align-self: flex-start;
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    font-family: var(--font-naslov);
    font-weight: 700;
    font-size: 16px;
    border: none;
    border-radius: var(--radijus-kontrola);
    padding: 10px 24px;
    cursor: pointer;
  }

  .obavijest {
    margin: 0;
    font-size: var(--tekst-sitni);
    color: var(--boja-tekst-naslov);
    font-weight: 600;
  }

  .greska {
    color: var(--boja-poraz-tekst);
    font-weight: 600;
  }
</style>
