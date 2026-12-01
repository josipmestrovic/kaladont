<script lang="ts">
  import { onMount } from 'svelte';
  import { api } from '$lib/api.js';
  import { goto } from '$app/navigation';
  import { jeRegistriranKorisnik } from '$lib/identitet.js';
  import {
    animacijeSuceljaUkljucene,
    animiranaPozadinaUkljucena,
    inicijalizirajAnimacijuPozadine,
    postaviAnimacijeSucelja,
    postaviAnimiranuPozadinu,
    smanjenoKretanje,
  } from '$lib/postavke-animacije.js';
  import AudioKontrola from './AudioKontrola.svelte';
  import KontrolePristupacnosti from './KontrolePristupacnosti.svelte';
  import PrekidacPostavke from './PrekidacPostavke.svelte';
  import PrekidacTeme from './PrekidacTeme.svelte';
  import UnosLozinke from './UnosLozinke.svelte';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  interface Profil {
    email: string | null;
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

  async function promijeniEmail(event: SubmitEvent) {
    event.preventDefault();
    porukaEmail = null;
    try {
      await api('/profil/email', { method: 'PUT', body: JSON.stringify({ noviEmail, lozinka: lozinkaZaEmail }) });
      void goto('/potvrdi-email');
      noviEmail = '';
      lozinkaZaEmail = '';
    } catch (e) {
      porukaEmail = e instanceof Error ? e.message : 'Neuspjela promjena emaila.';
    }
  }

  async function promijeniLozinku(event: SubmitEvent) {
    event.preventDefault();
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

<section id="postavke" class="postavke-prikaz" aria-labelledby="postavke-naslov">
  <h2 id="postavke-naslov">Postavke</h2>
  <div class="red-postavki">
    <section class="sekcija">
      <h3>Zvuk i glasnoća</h3>
      <div class="zvuk-okvir"><AudioKontrola /></div>
    </section>

    <section class="sekcija">
      <h3>Izgled</h3>
      <PrekidacTeme />
    </section>
  </div>

  <section class="sekcija">
    <h3>Animacije</h3>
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
    <div class="red-postavki">
      <section class="sekcija">
        <h3>Pristupačnost</h3>
        <KontrolePristupacnosti ugradeno />
      </section>

      <section class="sekcija gost-napomena">
        <h3>Dodatne postavke računa</h3>
        <p>Igraš kao gost. Za promjenu email adrese ili lozinke registriraj svoj račun.</p>
        <a
          href="/registracija"
          class="cta-gumb"
          onclick={() => zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'profil' })}
        >Registriraj se</a>
      </section>
    </div>
  {:else if greska}
    <section class="sekcija">
      <h3>Pristupačnost</h3>
      <KontrolePristupacnosti ugradeno />
    </section>
    <p role="alert" class="greska">{greska}</p>
  {:else if profil}
    <div class="red-postavki">
      <section class="sekcija">
        <h3>Pristupačnost</h3>
        <KontrolePristupacnosti ugradeno />
      </section>

      <section class="sekcija" id="avatar">
        <h3>Prilagodi avatar</h3>
        <p class="podtekst">Sastavi svoj personalizirani avatar u zasebnom editoru.</p>
        <a
          href="/profil/avatar"
          class="spremnik-gumb"
          onclick={() =>
            zabiljeziUmamiDogadjaj('avatar-uredjivanje-otvoreno', { izvor: 'profil' })}
        >Uredi avatar</a>
      </section>
    </div>

    <div class="red-postavki">
      <section class="sekcija">
        <h3>Promjena email adrese</h3>
        <p class="podtekst">Trenutni email: <strong>{profil.email}</strong></p>
        <form onsubmit={promijeniEmail} class="forma">
          <label class="labela">Novi email<input type="email" bind:value={noviEmail} required placeholder="novi@email.com" /></label>
          <UnosLozinke bind:vrijednost={lozinkaZaEmail} oznaka="Lozinka (za potvrdu)" placeholder="Lozinka" />
          <button type="submit" class="spremnik-gumb">Promijeni email</button>
        </form>
        {#if porukaEmail}<p class="obavijest">{porukaEmail}</p>{/if}
      </section>

      <section class="sekcija">
        <h3>Promjena lozinke</h3>
        <form onsubmit={promijeniLozinku} class="forma">
          <UnosLozinke bind:vrijednost={trenutnaLozinka} oznaka="Trenutna lozinka" placeholder="Trenutna lozinka" />
          <UnosLozinke bind:vrijednost={novaLozinka} oznaka="Nova lozinka (min. 8 znakova)" placeholder="Nova lozinka" najmanjaDuljina={8} />
          <button type="submit" class="spremnik-gumb">Promijeni lozinku</button>
        </form>
        {#if porukaLozinka}<p class="obavijest">{porukaLozinka}</p>{/if}
      </section>
    </div>
  {:else}
    <section class="sekcija">
      <h3>Pristupačnost</h3>
      <KontrolePristupacnosti ugradeno />
    </section>
  {/if}
</section>

<style>
  .postavke-prikaz { max-width: 560px; padding: 8px 0 48px; display: flex; flex-direction: column; gap: 18px; }
  h2 { margin: 0 0 4px; font-family: var(--font-naslov); font-size: var(--naslov-2); }
  h3 { margin: 0; font-family: var(--font-naslov); font-size: var(--naslov-3); }
  .red-postavki { display: flex; flex-direction: column; gap: 18px; }
  .sekcija { display: flex; flex-direction: column; gap: 12px; padding: 20px; border: 1px solid var(--boja-obrub); border-radius: var(--radijus-kartica); background: var(--boja-povrsina); box-shadow: var(--sjena-suptilna); }
  .zvuk-okvir { padding: 4px 0; }
  .gost-napomena { border-color: var(--boja-zlato-obrub); background: var(--boja-zlato-pozadina); }
  .gost-napomena p, .podtekst { margin: 0; color: var(--boja-tekst-sekundarni); }
  .prekidac-opis {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .prekidac-opis .podtekst { font-weight: 400; }
  .cta-gumb, .spremnik-gumb { align-self: flex-start; padding: 10px 20px; border: 0; border-radius: var(--radijus-kontrola); background: var(--boja-cta-pozadina); color: var(--boja-cta-tekst); font: inherit; font-size: var(--tekst-sitni); font-weight: 700; text-decoration: none; cursor: pointer; }
  .forma { display: flex; flex-direction: column; gap: 12px; }
  .labela { display: flex; flex-direction: column; gap: 6px; font-size: var(--tekst-sitni); font-weight: 600; }
  input { width: 100%; padding: 10px 14px; border: 2px solid var(--boja-obrub); border-radius: var(--radijus-kartica); background: var(--boja-povrsina-3); color: var(--boja-tekst-osnovni); font-size: 16px; }
  .obavijest, .greska { margin: 0; color: var(--boja-isticanje-tekst); font-weight: 700; }

  @media (min-width: 1000px) {
    .postavke-prikaz { max-width: 920px; }
    .red-postavki {
      flex-direction: row;
      align-items: stretch;
      gap: 28px;
    }
    .red-postavki > .sekcija {
      flex: 1 1 0;
      min-width: 0;
    }
  }
</style>
